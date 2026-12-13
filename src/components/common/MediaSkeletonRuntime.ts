// Universal V3 tonal shimmer skeleton + wxz-aes ImageRetry isolation + offscreen retry for LinkRaft sites.
const WXZ_FALLBACK_TOKEN = "O1CN01n56GxW1E7juc7Yagy";
const SEMANTIC_PREVIEW_RE = /\/image\/(?:intl-)?preview\//i;
const SKIP_SRC_RE = /^(?:data:|blob:|javascript:)/i;
const SVG_SRC_RE = /\.svg(?:[?#]|$)/i;
const LANDMARK_TAGS = new Set(["BODY", "HTML", "MAIN", "SECTION", "HEADER", "FOOTER", "NAV"]);
const REVEAL_MS = 380;

interface ImageRetryManagerLike {
  destroy?: () => void;
  observer?: MutationObserver;
}

interface ManagedImgState {
  gen: number;
  origSrc: string;
  overlay: HTMLDivElement | null;
  ro: ResizeObserver | null;
  retryTimer: number | null;
  fadeTimer: number | null;
  retrying: boolean;
  onLoad: () => void;
  onError: () => void;
}

const STATES = new WeakMap<HTMLImageElement, ManagedImgState>();
const ACTIVE_IMGS = new Set<HTMLImageElement>();

let wxzTrapInstalled = false;
const DESTROYED_RETRY_MANAGERS = new WeakSet<object>();

function destroyRetryManager(mgr: ImageRetryManagerLike | undefined): void {
  if (!mgr || typeof mgr !== "object" || DESTROYED_RETRY_MANAGERS.has(mgr)) return;
  try {
    if (typeof mgr.destroy === "function") {
      mgr.destroy();
      DESTROYED_RETRY_MANAGERS.add(mgr);
    } else if (mgr.observer && typeof mgr.observer.disconnect === "function") {
      mgr.observer.disconnect();
      DESTROYED_RETRY_MANAGERS.add(mgr);
    }
  } catch {
    // Ignore frozen or cross-realm manager handles
  }
}

function disarmWxzImageRetry(): void {
  if (typeof window === "undefined") return;
  const win = window as Window & { __IMAGE_RETRY_MANAGER__?: ImageRetryManagerLike };
  destroyRetryManager(win.__IMAGE_RETRY_MANAGER__);
  if (wxzTrapInstalled) return;
  wxzTrapInstalled = true;
  try {
    let current = win.__IMAGE_RETRY_MANAGER__;
    const desc = Object.getOwnPropertyDescriptor(win, "__IMAGE_RETRY_MANAGER__");
    if (!desc || desc.configurable !== false) {
      Object.defineProperty(win, "__IMAGE_RETRY_MANAGER__", {
        configurable: true,
        enumerable: true,
        get: () => current,
        set: (next: ImageRetryManagerLike | undefined) => {
          current = next;
          if (!next) return;
          if (typeof queueMicrotask === "function") {
            queueMicrotask(() => destroyRetryManager(next));
          }
          window.setTimeout(() => destroyRetryManager(next), 0);
        },
      });
    }
  } catch {
    // Fallback to periodic disarm timers if property cannot be intercepted
  }
}

function detectDarkSurface(el: HTMLElement | null): boolean {
  if (typeof window === "undefined") return false;
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.documentElement) {
    const bg = window.getComputedStyle(cur).backgroundColor;
    const nums = bg.match(/[\d.]+/g);
    if (nums && nums.length >= 3) {
      const alpha = nums.length >= 4 ? Number.parseFloat(nums[3]) : 1;
      if (alpha > 0.08) {
        const r = Number.parseFloat(nums[0]);
        const g = Number.parseFloat(nums[1]);
        const b = Number.parseFloat(nums[2]);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5;
      }
    }
    cur = cur.parentElement;
  }
  const rootStyle = window.getComputedStyle(document.documentElement);
  const rawBg = rootStyle.getPropertyValue("--background").trim();
  const hslMatch = rawBg.match(/[\d.]+\s+[\d.]+%\s+([\d.]+)%/);
  if (hslMatch) return Number.parseFloat(hslMatch[1]) < 50;
  return document.documentElement.classList.contains("dark");
}

function stripRetryParam(url: string): string {
  const hashIdx = url.indexOf("#");
  const base = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : "";
  const cleaned = base
    .replace(/([?&])_lk_r=[^&]*&?/g, "$1")
    .replace(/[?&]$/, "");
  return `${cleaned}${hash}`;
}

function withRetryParam(url: string, attempt: number): string {
  const clean = stripRetryParam(url);
  const hashIdx = clean.indexOf("#");
  const base = hashIdx >= 0 ? clean.slice(0, hashIdx) : clean;
  const hash = hashIdx >= 0 ? clean.slice(hashIdx) : "";
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}_lk_r=${Date.now()}_${attempt}${hash}`;
}

function isTinyIcon(img: HTMLImageElement): boolean {
  const wAttr = Number(img.getAttribute("width"));
  const hAttr = Number(img.getAttribute("height"));
  if (wAttr > 0 && wAttr <= 44 && hAttr > 0 && hAttr <= 44) return true;
  const rect = img.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && rect.width <= 44 && rect.height <= 44) return true;
  return false;
}

function hasDedicatedSkeleton(img: HTMLImageElement): boolean {
  const parent = img.parentElement;
  if (!parent) return false;
  return Boolean(parent.querySelector('[data-media-skeleton]:not(.lk-media-skeleton)'));
}

function clearTimersAndOverlay(img: HTMLImageElement, state: ManagedImgState): void {
  if (state.retryTimer !== null) {
    window.clearTimeout(state.retryTimer);
    state.retryTimer = null;
  }
  if (state.fadeTimer !== null) {
    window.clearTimeout(state.fadeTimer);
    state.fadeTimer = null;
  }
  if (state.ro) {
    state.ro.disconnect();
    state.ro = null;
  }
  if (state.overlay) {
    state.overlay.remove();
    state.overlay = null;
  }
  state.retrying = false;
  ACTIVE_IMGS.delete(img);
}

function syncOverlayGeometry(img: HTMLImageElement, overlay: HTMLDivElement, soleChild: boolean): void {
  const parent = img.parentElement;
  if (!parent) return;
  if (soleChild) {
    overlay.style.top = "0";
    overlay.style.right = "0";
    overlay.style.bottom = "0";
    overlay.style.left = "0";
    overlay.style.width = "";
    overlay.style.height = "";
    overlay.style.visibility = "";
    return;
  }
  const imgStyle = window.getComputedStyle(img);
  let top = 0;
  let left = 0;
  let width = 0;
  let height = 0;
  if (img.offsetParent === parent) {
    top = img.offsetTop;
    left = img.offsetLeft;
    width = img.offsetWidth;
    height = img.offsetHeight;
  } else {
    const ir = img.getBoundingClientRect();
    const pr = parent.getBoundingClientRect();
    top = ir.top - pr.top + parent.scrollTop - parent.clientTop;
    left = ir.left - pr.left + parent.scrollLeft - parent.clientLeft;
    width = ir.width;
    height = ir.height;
  }
  overlay.style.borderRadius = imgStyle.borderRadius || "0px";
  if (imgStyle.zIndex && imgStyle.zIndex !== "auto") {
    overlay.style.zIndex = imgStyle.zIndex;
  }
  if (width < 32 || height < 32) {
    overlay.style.visibility = "hidden";
    return;
  }
  overlay.style.visibility = "";
  overlay.style.top = `${top}px`;
  overlay.style.left = `${left}px`;
  overlay.style.right = "auto";
  overlay.style.bottom = "auto";
  overlay.style.width = `${width}px`;
  overlay.style.height = `${height}px`;
}

function ensureOverlay(img: HTMLImageElement, state: ManagedImgState): HTMLDivElement | null {
  if (state.overlay && state.overlay.isConnected) return state.overlay;
  const parent = img.parentElement;
  if (!parent || !img.isConnected) return null;

  const parentStyle = window.getComputedStyle(parent);
  if (parentStyle.position === "static" && parent.tagName !== "BODY" && parent.tagName !== "HTML") {
    parent.setAttribute("data-lk-media-host", "");
  }

  let nonSkeletonSiblings = 0;
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child !== img && !child.classList.contains("lk-media-skeleton")) {
      nonSkeletonSiblings += 1;
    }
  }
  const soleChild =
    nonSkeletonSiblings === 0 &&
    !LANDMARK_TAGS.has(parent.tagName) &&
    parentStyle.display !== "inline";

  const overlay = document.createElement("div");
  overlay.className = "lk-media-skeleton";
  overlay.setAttribute("aria-hidden", "true");
  overlay.setAttribute("data-media-skeleton", detectDarkSurface(parent) ? "shimmer-dark" : "shimmer-light");
  img.insertAdjacentElement("afterend", overlay);
  state.overlay = overlay;
  ACTIVE_IMGS.add(img);

  syncOverlayGeometry(img, overlay, soleChild);

  if (!soleChild && typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (!img.isConnected || !overlay.isConnected) {
        ro.disconnect();
        return;
      }
      syncOverlayGeometry(img, overlay, false);
    });
    ro.observe(img);
    ro.observe(parent);
    state.ro = ro;
  }
  return overlay;
}

function revealLoaded(img: HTMLImageElement, state: ManagedImgState, myGen: number): void {
  const finish = (): void => {
    if (state.gen !== myGen || !img.isConnected) return;
    if (state.retryTimer !== null) {
      window.clearTimeout(state.retryTimer);
      state.retryTimer = null;
    }
    state.retrying = false;
    img.dataset.lkMediaState = "loaded";
    if (state.overlay) {
      state.overlay.classList.add("is-fading");
    }
    if (state.fadeTimer !== null) {
      window.clearTimeout(state.fadeTimer);
    }
    state.fadeTimer = window.setTimeout(() => {
      if (state.gen !== myGen) return;
      if (state.ro) {
        state.ro.disconnect();
        state.ro = null;
      }
      if (state.overlay) {
        state.overlay.remove();
        state.overlay = null;
      }
      if (img.dataset.lkMediaState === "loaded") {
        delete img.dataset.lkMediaState;
      }
      state.fadeTimer = null;
      ACTIVE_IMGS.delete(img);
    }, REVEAL_MS);
  };

  if (typeof img.decode === "function") {
    img.decode().then(finish, finish);
  } else {
    finish();
  }
}

function startOffscreenRetry(img: HTMLImageElement, state: ManagedImgState, myGen: number, attempt: number): void {
  if (state.gen !== myGen || !img.isConnected) return;
  const baseUrl = stripRetryParam(state.origSrc);
  if (!baseUrl || SKIP_SRC_RE.test(baseUrl) || baseUrl.includes(WXZ_FALLBACK_TOKEN)) {
    if (state.overlay) state.overlay.setAttribute("data-media-skeleton", "settled");
    return;
  }
  const maxRetries = SEMANTIC_PREVIEW_RE.test(baseUrl) ? 12 : 3;
  if (attempt >= maxRetries) {
    state.retrying = false;
    if (state.overlay) {
      state.overlay.setAttribute("data-media-skeleton", "settled");
    }
    return;
  }
  state.retrying = true;
  const delay = Math.min(4500, Math.round(500 * Math.pow(1.5, attempt) + Math.random() * 180));
  state.retryTimer = window.setTimeout(() => {
    state.retryTimer = null;
    if (state.gen !== myGen || !img.isConnected) return;
    const candidate = withRetryParam(baseUrl, attempt + 1);
    const probe = new Image();
    probe.decoding = "async";
    probe.onload = () => {
      if (state.gen !== myGen || !img.isConnected) return;
      if (probe.naturalWidth <= 0) {
        startOffscreenRetry(img, state, myGen, attempt + 1);
        return;
      }
      const applyResolved = (): void => {
        if (state.gen !== myGen || !img.isConnected) return;
        img.dataset.lkResolvedSrc = candidate;
        img.src = candidate;
      };
      if (typeof probe.decode === "function") {
        probe.decode().then(applyResolved, applyResolved);
      } else {
        applyResolved();
      }
    };
    probe.onerror = () => {
      if (state.gen !== myGen || !img.isConnected) return;
      startOffscreenRetry(img, state, myGen, attempt + 1);
    };
    probe.src = candidate;
  }, delay);
}

function manageImage(img: HTMLImageElement): void {
  img.dataset.retryHandlerAttached = "true";

  const attrSrc = (img.getAttribute("src") || "").trim();
  const currentSrc = (img.currentSrc || img.src || "").trim();

  // Recover immediately if wxz-aes swapped src before we disarmed it
  if (attrSrc.includes(WXZ_FALLBACK_TOKEN) || currentSrc.includes(WXZ_FALLBACK_TOKEN)) {
    disarmWxzImageRetry();
    const recovered = (img.dataset.lkOrigSrc || img.dataset.imgOldValue || "").trim();
    if (recovered && !recovered.includes(WXZ_FALLBACK_TOKEN)) {
      img.dataset.lkOrigSrc = recovered;
      img.setAttribute("src", recovered);
    } else {
      return;
    }
  }

  const rawSrc = (img.getAttribute("src") || "").trim();
  if (!rawSrc || SKIP_SRC_RE.test(rawSrc) || SVG_SRC_RE.test(rawSrc)) return;
  if (img.hasAttribute("data-no-skeleton") || hasDedicatedSkeleton(img) || isTinyIcon(img)) return;

  let state = STATES.get(img);
  const resolvedMatch = img.dataset.lkResolvedSrc === rawSrc;
  if (state && (state.origSrc === rawSrc || resolvedMatch)) {
    if (img.complete && img.naturalWidth > 0 && img.dataset.lkMediaState === "loading") {
      revealLoaded(img, state, state.gen);
    }
    return;
  }

  if (state) {
    clearTimersAndOverlay(img, state);
    state.gen += 1;
    state.origSrc = stripRetryParam(rawSrc);
  } else {
    const nextState: ManagedImgState = {
      gen: 1,
      origSrc: stripRetryParam(rawSrc),
      overlay: null,
      ro: null,
      retryTimer: null,
      fadeTimer: null,
      retrying: false,
      onLoad: () => {
        const s = STATES.get(img);
        if (!s) return;
        const curAttr = (img.getAttribute("src") || "").trim();
        if (curAttr.includes(WXZ_FALLBACK_TOKEN)) {
          manageImage(img);
          return;
        }
        if (img.naturalWidth > 0) {
          revealLoaded(img, s, s.gen);
        }
      },
      onError: () => {
        const s = STATES.get(img);
        if (!s) return;
        disarmWxzImageRetry();
        if (s.retrying) return;
        img.dataset.lkMediaState = "loading";
        ensureOverlay(img, s);
        startOffscreenRetry(img, s, s.gen, 0);
      },
    };
    img.addEventListener("load", nextState.onLoad);
    img.addEventListener("error", nextState.onError);
    STATES.set(img, nextState);
    state = nextState;
  }

  img.dataset.lkOrigSrc = state.origSrc;

  // Already decoded from browser cache: show immediately without flashing skeleton
  if (img.complete && img.naturalWidth > 0) {
    delete img.dataset.lkMediaState;
    return;
  }

  img.dataset.lkMediaState = "loading";
  ensureOverlay(img, state);

  // Already failed before observer attached: enter silent offscreen retry immediately
  if (img.complete && img.naturalWidth === 0) {
    startOffscreenRetry(img, state, state.gen, 0);
  }
}

function scanSubtree(root: ParentNode): void {
  if (root instanceof HTMLImageElement) {
    manageImage(root);
    return;
  }
  const imgs = root.querySelectorAll("img");
  for (let i = 0; i < imgs.length; i += 1) {
    manageImage(imgs[i]);
  }
}

function pruneDisconnected(): void {
  for (const img of Array.from(ACTIVE_IMGS)) {
    if (!img.isConnected) {
      const s = STATES.get(img);
      if (s) clearTimersAndOverlay(img, s);
      else ACTIVE_IMGS.delete(img);
    }
  }
}

export function installMediaSkeletonRuntime(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const win = window as Window & { __LK_MEDIA_SKELETON_INSTALLED__?: boolean };
  if (win.__LK_MEDIA_SKELETON_INSTALLED__) return;
  win.__LK_MEDIA_SKELETON_INSTALLED__ = true;

  disarmWxzImageRetry();
  if (typeof queueMicrotask === "function") {
    queueMicrotask(disarmWxzImageRetry);
  }
  window.addEventListener("load", disarmWxzImageRetry, { once: true });
  window.setTimeout(disarmWxzImageRetry, 0);
  window.setTimeout(disarmWxzImageRetry, 500);
  window.setTimeout(disarmWxzImageRetry, 1500);

  const boot = (): void => {
    disarmWxzImageRetry();
    scanSubtree(document);
    const target = document.body || document.documentElement;
    if (!target || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver((mutations) => {
      let sawRemoval = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const m = mutations[i];
        if (m.type === "attributes" && m.target instanceof HTMLImageElement) {
          manageImage(m.target);
        } else if (m.type === "childList") {
          if (m.removedNodes.length > 0) sawRemoval = true;
          for (let j = 0; j < m.addedNodes.length; j += 1) {
            const node = m.addedNodes[j];
            if (node instanceof HTMLElement) {
              scanSubtree(node);
            }
          }
        }
      }
      if (sawRemoval && ACTIVE_IMGS.size > 0) {
        pruneDisconnected();
      }
    });
    observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src"],
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
