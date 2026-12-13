import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const SEMANTIC_PREVIEW_RE = /\/image\/(?:intl-)?preview\//i;
const DIRECT_SRC_RE = /^(?:data:|blob:)/i;
const SEMANTIC_MAX_RETRIES = 12;
const DEFAULT_MAX_RETRIES = 3;
const MAX_DOM_ERROR_RECOVERIES = 2;
const MAX_CACHE_SIZE = 200;

type MediaStatus = 'loading' | 'loaded' | 'error';

type PreloadState = {
  forSrc: string;
  status: MediaStatus;
  resolvedSrc: string;
  fromCache: boolean;
  recoveryCount: number;
};

type InFlightEntry = {
  promise: Promise<string | null>;
  subscribers: number;
  cancel: () => void;
};

const READY_SRC_CACHE = new Map<string, string>();
const IN_FLIGHT_PROBES = new Map<string, InFlightEntry>();

function rememberReadySrc(rawSrc: string, resolvedSrc: string) {
  if (READY_SRC_CACHE.size >= MAX_CACHE_SIZE && !READY_SRC_CACHE.has(rawSrc)) {
    const oldest = READY_SRC_CACHE.keys().next().value;
    if (oldest !== undefined) READY_SRC_CACHE.delete(oldest);
  }
  READY_SRC_CACHE.set(rawSrc, resolvedSrc);
}

function withCacheBuster(url: string, attempt: number): string {
  const hashIndex = url.indexOf('#');
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}_t=${Date.now()}_${attempt}${hash}`;
}

function getRetryDelayMs(attempt: number): number {
  const base = 500 * 1.5 ** attempt;
  const jitter = 0.85 + Math.random() * 0.3;
  return Math.min(Math.round(base * jitter), 4500);
}

function getInitialPreloadState(trimmedSrc: string): PreloadState {
  if (!trimmedSrc) {
    return { forSrc: '', status: 'error', resolvedSrc: '', fromCache: false, recoveryCount: 0 };
  }
  if (DIRECT_SRC_RE.test(trimmedSrc)) {
    return { forSrc: trimmedSrc, status: 'loaded', resolvedSrc: trimmedSrc, fromCache: true, recoveryCount: 0 };
  }
  const cached = READY_SRC_CACHE.get(trimmedSrc);
  if (cached) {
    return { forSrc: trimmedSrc, status: 'loaded', resolvedSrc: cached, fromCache: true, recoveryCount: 0 };
  }
  return { forSrc: trimmedSrc, status: 'loading', resolvedSrc: '', fromCache: false, recoveryCount: 0 };
}

function startOrJoinProbe(trimmedSrc: string, priority: boolean, forceCacheBust: boolean): InFlightEntry {
  if (!forceCacheBust) {
    const existing = IN_FLIGHT_PROBES.get(trimmedSrc);
    if (existing) {
      existing.subscribers += 1;
      return existing;
    }
  }

  let cancelled = false;
  let timerId: number | undefined;
  let activeProbe: HTMLImageElement | null = null;
  const maxRetries = SEMANTIC_PREVIEW_RE.test(trimmedSrc) ? SEMANTIC_MAX_RETRIES : DEFAULT_MAX_RETRIES;

  const entry: InFlightEntry = {
    subscribers: 1,
    cancel: () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (activeProbe) {
        activeProbe.onload = null;
        activeProbe.onerror = null;
      }
      if (IN_FLIGHT_PROBES.get(trimmedSrc) === entry) {
        IN_FLIGHT_PROBES.delete(trimmedSrc);
      }
    },
    promise: new Promise<string | null>((resolve) => {
      const cleanup = () => {
        if (IN_FLIGHT_PROBES.get(trimmedSrc) === entry) {
          IN_FLIGHT_PROBES.delete(trimmedSrc);
        }
      };

      const runAttempt = (attempt: number) => {
        if (cancelled) {
          resolve(null);
          return;
        }
        const probe = new Image();
        activeProbe = probe;
        probe.decoding = 'async';
        if (priority && 'fetchPriority' in probe) {
          (probe as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
        }

        const probeUrl = attempt === 0 && !forceCacheBust ? trimmedSrc : withCacheBuster(trimmedSrc, attempt + 1);

        const handleFailure = () => {
          if (cancelled) {
            resolve(null);
            return;
          }
          if (attempt >= maxRetries) {
            cleanup();
            resolve(null);
            return;
          }
          timerId = window.setTimeout(() => runAttempt(attempt + 1), getRetryDelayMs(attempt));
        };

        probe.onload = () => {
          if (cancelled) {
            resolve(null);
            return;
          }
          if (probe.naturalWidth === 0) {
            handleFailure();
            return;
          }
          const finalize = () => {
            cleanup();
            if (cancelled) {
              resolve(null);
              return;
            }
            rememberReadySrc(trimmedSrc, probeUrl);
            resolve(probeUrl);
          };
          if (typeof probe.decode === 'function') {
            probe.decode().then(finalize, finalize);
          } else {
            finalize();
          }
        };

        probe.onerror = handleFailure;
        probe.src = probeUrl;
      };

      runAttempt(0);
    }),
  };

  if (!forceCacheBust) {
    IN_FLIGHT_PROBES.set(trimmedSrc, entry);
  }
  return entry;
}

/**
 * Offscreen image preloader with bounded exponential-backoff retry.
 * Keeps unready URLs off visible DOM image elements so wxz-aes ImageRetry never
 * replaces cold-start semantic preview 404s with its dark Loading SVG.
 */
function usePreloadedImage(src: string, priority: boolean, enabled: boolean) {
  const trimmedSrc = typeof src === 'string' ? src.trim() : '';
  const [state, setState] = useState<PreloadState>(() => getInitialPreloadState(trimmedSrc));
  const current = state.forSrc === trimmedSrc ? state : getInitialPreloadState(trimmedSrc);
  const recoveryCount = current.recoveryCount;
  const shouldRun = enabled || recoveryCount > 0;

  useEffect(() => {
    if (!shouldRun) {
      return;
    }
    if (!trimmedSrc || DIRECT_SRC_RE.test(trimmedSrc)) {
      setState(getInitialPreloadState(trimmedSrc));
      return;
    }
    const cached = READY_SRC_CACHE.get(trimmedSrc);
    if (cached && recoveryCount === 0) {
      setState({ forSrc: trimmedSrc, status: 'loaded', resolvedSrc: cached, fromCache: true, recoveryCount: 0 });
      return;
    }

    let unsubscribed = false;
    setState({
      forSrc: trimmedSrc,
      status: 'loading',
      resolvedSrc: '',
      fromCache: false,
      recoveryCount,
    });

    const entry = startOrJoinProbe(trimmedSrc, priority, recoveryCount > 0);
    entry.promise.then((resolvedUrl) => {
      if (unsubscribed) return;
      if (resolvedUrl) {
        setState({
          forSrc: trimmedSrc,
          status: 'loaded',
          resolvedSrc: resolvedUrl,
          fromCache: false,
          recoveryCount,
        });
      } else {
        setState({
          forSrc: trimmedSrc,
          status: 'error',
          resolvedSrc: '',
          fromCache: false,
          recoveryCount,
        });
      }
    });

    return () => {
      unsubscribed = true;
      entry.subscribers -= 1;
      if (entry.subscribers <= 0) {
        entry.cancel();
      }
    };
  }, [trimmedSrc, priority, recoveryCount, shouldRun]);

  const onDomError = useCallback(() => {
    READY_SRC_CACHE.delete(trimmedSrc);
    setState((prev) => {
      const base = prev.forSrc === trimmedSrc ? prev : getInitialPreloadState(trimmedSrc);
      if (base.recoveryCount >= MAX_DOM_ERROR_RECOVERIES) {
        return {
          forSrc: trimmedSrc,
          status: 'error',
          resolvedSrc: '',
          fromCache: false,
          recoveryCount: base.recoveryCount,
        };
      }
      return {
        forSrc: trimmedSrc,
        status: 'loading',
        resolvedSrc: '',
        fromCache: false,
        recoveryCount: base.recoveryCount + 1,
      };
    });
  }, [trimmedSrc]);

  return {
    status: current.status,
    resolvedSrc: current.resolvedSrc,
    fromCache: current.fromCache,
    onDomError,
  };
}

function detectDarkSurface(el: HTMLElement | null): boolean {
  if (!el || typeof window === 'undefined') return false;
  const style = window.getComputedStyle(el);
  const rawBg = style.getPropertyValue('--background').trim();
  const hslMatch = rawBg.match(/[\d.]+\s+[\d.]+%\s+([\d.]+)%/);
  if (hslMatch) return Number.parseFloat(hslMatch[1]) < 50;
  const rgb = style.backgroundColor.match(/\d+(?:\.\d+)?/g);
  if (rgb && rgb.length >= 3) {
    const [r, g, b] = rgb.map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5;
  }
  return document.documentElement.classList.contains('dark');
}

function MediaSkeleton() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isDark, setIsDark] = useState(false);

  useLayoutEffect(() => {
    setIsDark(detectDarkSurface(hostRef.current));
  }, []);

  const shimmerGradient = isDark
    ? 'linear-gradient(105deg, transparent 22%, hsl(var(--foreground) / 0.065) 50%, transparent 78%)'
    : 'linear-gradient(105deg, transparent 22%, hsl(var(--background) / 0.55) 50%, transparent 78%)';

  return (
    <div
      ref={hostRef}
      aria-hidden
      data-media-skeleton={isDark ? 'shimmer-dark' : 'shimmer-light'}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden bg-muted"
    >
      <div className="h-full w-full bg-foreground/[0.02]" />
      <div className="mwg-shimmer absolute inset-0" style={{ backgroundImage: shimmerGradient }} />
    </div>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1320px] px-5 md:px-10', className)}>{children}</div>;
}

type RevealProps = {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
};

const REVEAL_CHECKS = new Set<() => void>();
let revealRafId: number | null = null;

function flushRevealChecks() {
  revealRafId = null;
  for (const check of Array.from(REVEAL_CHECKS)) {
    check();
  }
}

function scheduleRevealChecks() {
  if (revealRafId !== null || typeof window === 'undefined') return;
  revealRafId = window.requestAnimationFrame(flushRevealChecks);
}

function subscribeRevealCheck(fn: () => void): () => void {
  if (REVEAL_CHECKS.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('scroll', scheduleRevealChecks, { passive: true });
    window.addEventListener('resize', scheduleRevealChecks, { passive: true });
  }
  REVEAL_CHECKS.add(fn);
  return () => {
    REVEAL_CHECKS.delete(fn);
    if (REVEAL_CHECKS.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('scroll', scheduleRevealChecks);
      window.removeEventListener('resize', scheduleRevealChecks);
      if (revealRafId !== null) {
        window.cancelAnimationFrame(revealRafId);
        revealRafId = null;
      }
    }
  };
}

const REVEAL_MAX_DELAY_SECONDS = 0.35;
const REVEAL_FAILSAFE_MIN_MS = 900;
const REVEAL_FAILSAFE_MAX_MS = 1400;

/**
 * Normalizes Reveal/Enter delay props to seconds so accidental ms values
 * like delay={index * 40} never stall cards at opacity: 0 for 40-320s.
 */
export function normalizeMotionDelay(delay = 0): number {
  if (typeof delay !== 'number' || !Number.isFinite(delay) || delay <= 0) {
    return 0;
  }
  const inSeconds = delay >= 2 ? delay / 1000 : delay;
  return Math.min(REVEAL_MAX_DELAY_SECONDS, Math.round(inSeconds * 1000) / 1000);
}

export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const safeDelay = normalizeMotionDelay(delay);
  const [revealed, setRevealed] = useState(() => {
    if (typeof window === 'undefined') return true;
    return (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)
    );
  });

  useEffect(() => {
    if (revealed) return;
    const el = ref.current;
    if (!el) return;

    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !('IntersectionObserver' in window)
    ) {
      setRevealed(true);
      return;
    }

    const isVerticallyReached = (marginFactor: number) => {
      const rect = el.getBoundingClientRect();
      return rect.top <= window.innerHeight * marginFactor || rect.bottom <= window.innerHeight;
    };

    if (isVerticallyReached(1.15)) {
      setRevealed(true);
      return;
    }

    let unsubScroll = () => {};
    let failsafeTimer: number | null = null;
    const revealNow = () => {
      setRevealed(true);
      observer.disconnect();
      unsubScroll();
      if (failsafeTimer !== null) {
        window.clearTimeout(failsafeTimer);
        failsafeTimer = null;
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 1.15) {
            revealNow();
            break;
          }
        }
      },
      { threshold: 0, rootMargin: '120px 0px 120px 0px' },
    );
    observer.observe(el);

    unsubScroll = subscribeRevealCheck(() => {
      if (isVerticallyReached(1.15)) {
        revealNow();
      }
    });

    const failsafeMs = Math.min(
      REVEAL_FAILSAFE_MAX_MS,
      Math.max(REVEAL_FAILSAFE_MIN_MS, Math.round(safeDelay * 1000) + REVEAL_FAILSAFE_MIN_MS),
    );
    failsafeTimer = window.setTimeout(revealNow, failsafeMs);

    return () => {
      observer.disconnect();
      unsubScroll();
      if (failsafeTimer !== null) {
        window.clearTimeout(failsafeTimer);
      }
    };
  }, [revealed, safeDelay]);

  return (
    <div
      ref={ref}
      data-mwg-reveal={revealed ? 'shown' : 'pending'}
      className={cn('mwg-reveal', className)}
      style={safeDelay ? ({ '--mwg-delay': `${safeDelay}s` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

export function Enter({ children, className, delay = 0 }: RevealProps) {
  const safeDelay = normalizeMotionDelay(delay);
  return (
    <div
      className={cn('mwg-enter', className)}
      style={safeDelay ? ({ '--mwg-delay': `${safeDelay}s` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

type MediaProps = {
  src: string;
  alt: string;
  className?: string;
  position?: string;
  priority?: boolean;
};

function DirectMediaView({
  src,
  alt,
  className,
  position,
  priority,
  isHero,
  onFallbackToProbe,
}: {
  src: string;
  alt: string;
  className?: string;
  position: string;
  priority: boolean;
  isHero: boolean;
  onFallbackToProbe: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [readySrc, setReadySrc] = useState<string>(() =>
    DIRECT_SRC_RE.test(src) || READY_SRC_CACHE.has(src) ? src : '',
  );
  const isLoaded = readySrc === src;

  useLayoutEffect(() => {
    if (isLoaded) return;
    const el = imgRef.current;
    if (el?.complete) {
      if (el.naturalWidth > 0) {
        rememberReadySrc(src, src);
        setReadySrc(src);
      } else {
        onFallbackToProbe();
      }
    }
  }, [src, isLoaded, onFallbackToProbe]);

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden bg-muted', className)}
      data-media-state={isLoaded ? 'loaded' : 'loading'}
      aria-busy={!isLoaded || undefined}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={isHero || priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={isHero || priority ? 'high' : undefined}
        onLoad={() => {
          rememberReadySrc(src, src);
          setReadySrc(src);
        }}
        onError={onFallbackToProbe}
        className={cn(isHero && isLoaded && 'mwg-hero-img', 'block h-full w-full object-cover')}
        style={{ objectPosition: position }}
      />
      {!isLoaded && <MediaSkeleton />}
    </div>
  );
}

export function Media({ src, alt, className, position = 'center', priority = false }: MediaProps) {
  const trimmedSrc = typeof src === 'string' ? src.trim() : '';
  const isSemanticPreview = SEMANTIC_PREVIEW_RE.test(trimmedSrc);
  const [probeFallbackSrc, setProbeFallbackSrc] = useState('');
  const fallbackToProbe = trimmedSrc !== '' && probeFallbackSrc === trimmedSrc;
  const useProbe = isSemanticPreview || fallbackToProbe;
  const { status, resolvedSrc, onDomError } = usePreloadedImage(trimmedSrc, priority, useProbe);

  const handleFallbackToProbe = useCallback(() => {
    setProbeFallbackSrc(trimmedSrc);
    onDomError();
  }, [trimmedSrc, onDomError]);

  if (!useProbe && trimmedSrc) {
    return (
      <DirectMediaView
        src={trimmedSrc}
        alt={alt}
        className={className}
        position={position}
        priority={priority}
        isHero={false}
        onFallbackToProbe={handleFallbackToProbe}
      />
    );
  }

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden bg-muted', className)}
      data-media-state={status}
      role={status === 'loaded' ? undefined : 'img'}
      aria-label={status === 'loaded' ? undefined : alt}
      aria-busy={status === 'loading' || undefined}
    >
      {status === 'loading' && <MediaSkeleton />}
      {status === 'loaded' && (
        <div key={resolvedSrc} className="h-full w-full">
          <img
            src={resolvedSrc}
            alt={alt}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={priority ? 'high' : undefined}
            onError={onDomError}
            className="block h-full w-full object-cover"
            style={{ objectPosition: position }}
          />
        </div>
      )}
    </div>
  );
}

export function HeroMedia({ src, alt, className, position = 'center' }: Omit<MediaProps, 'priority'>) {
  const trimmedSrc = typeof src === 'string' ? src.trim() : '';
  const isSemanticPreview = SEMANTIC_PREVIEW_RE.test(trimmedSrc);
  const [probeFallbackSrc, setProbeFallbackSrc] = useState('');
  const fallbackToProbe = trimmedSrc !== '' && probeFallbackSrc === trimmedSrc;
  const useProbe = isSemanticPreview || fallbackToProbe;
  const { status, resolvedSrc, onDomError } = usePreloadedImage(trimmedSrc, true, useProbe);

  const handleFallbackToProbe = useCallback(() => {
    setProbeFallbackSrc(trimmedSrc);
    onDomError();
  }, [trimmedSrc, onDomError]);

  if (!useProbe && trimmedSrc) {
    return (
      <DirectMediaView
        src={trimmedSrc}
        alt={alt}
        className={className}
        position={position}
        priority={true}
        isHero={true}
        onFallbackToProbe={handleFallbackToProbe}
      />
    );
  }

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden bg-muted', className)}
      data-media-state={status}
      role={status === 'loaded' ? undefined : 'img'}
      aria-label={status === 'loaded' ? undefined : alt}
      aria-busy={status === 'loading' || undefined}
    >
      {status === 'loading' && <MediaSkeleton />}
      {status === 'loaded' && (
        <div key={resolvedSrc} className="h-full w-full">
          <img
            src={resolvedSrc}
            alt={alt}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            onError={onDomError}
            className="mwg-hero-img block h-full w-full object-cover"
            style={{ objectPosition: position }}
          />
        </div>
      )}
    </div>
  );
}

export type NavLink = { label: string; href: string };
export type Action = { label: string; href: string };
