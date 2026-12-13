import { useEffect, useLayoutEffect, useRef } from "react";
import { Outlet, type RouteObject, useLocation, useNavigationType, useRouteError } from "react-router-dom";

const STORAGE_PREFIX = "wxz:scroll:";
let activeScrollManagerToken: symbol | null = null;

function instantScrollTo(top: number) {
  const html = document.documentElement;
  const prevBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  try {
    window.scrollTo({ top, left: 0, behavior: "instant" as ScrollBehavior });
  } catch {
    window.scrollTo(0, top);
  }
  if (Math.abs(window.scrollY - top) > 2) {
    html.scrollTop = top;
    if (document.body) document.body.scrollTop = top;
  }
  html.style.scrollBehavior = prevBehavior;
}

function findHashTarget(hash: string): Element | null {
  if (!hash || hash === "#") return null;
  const rawId = hash.slice(1);
  let decoded = rawId;
  try {
    decoded = decodeURIComponent(rawId);
  } catch {
    // keep rawId
  }
  if (decoded) {
    const byId = document.getElementById(decoded);
    if (byId) return byId;
  }
  try {
    return document.querySelector(hash);
  } catch {
    return null;
  }
}

export function RouteScrollManager() {
  const location = useLocation();
  const navType = useNavigationType();
  const tokenRef = useRef<symbol | null>(null);
  if (!tokenRef.current) tokenRef.current = Symbol("RouteScrollManager");
  if (!activeScrollManagerToken) activeScrollManagerToken = tokenRef.current;
  const isPrimary = activeScrollManagerToken === tokenRef.current;

  const prevLocRef = useRef<{ pathname: string; search: string; hash: string; key: string } | null>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());
  const activeKeyRef = useRef<string>("");
  const programmaticUntilRef = useRef<number>(0);

  const entryKey =
    location.key && location.key !== "default"
      ? location.key
      : `${location.pathname}${location.search}`;

  useEffect(() => {
    if (!activeScrollManagerToken) activeScrollManagerToken = tokenRef.current;
    return () => {
      if (activeScrollManagerToken === tokenRef.current) {
        activeScrollManagerToken = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !isPrimary) return;
    const prevRestoration =
      "scrollRestoration" in window.history ? window.history.scrollRestoration : null;
    if (prevRestoration) {
      try {
        window.history.scrollRestoration = "manual";
      } catch {
        // ignore restricted environments
      }
    }
    const onScroll = () => {
      if (performance.now() < programmaticUntilRef.current) return;
      const key = activeKeyRef.current;
      if (!key) return;
      const y = window.scrollY;
      positionsRef.current.set(key, y);
      try {
        window.sessionStorage.setItem(STORAGE_PREFIX + key, String(Math.round(y)));
      } catch {
        // ignore storage quota errors
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (prevRestoration) {
        try {
          window.history.scrollRestoration = prevRestoration;
        } catch {
          // ignore
        }
      }
    };
  }, [isPrimary]);

  useLayoutEffect(() => {
    if (typeof window === "undefined" || !isPrimary) return;
    const prev = prevLocRef.current;
    prevLocRef.current = {
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
      key: location.key,
    };
    activeKeyRef.current = entryKey;

    if (!prev && !location.hash) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    const abort = () => {
      cancelled = true;
      programmaticUntilRef.current = 0;
      if (rafId) cancelAnimationFrame(rafId);
    };
    window.addEventListener("wheel", abort, { passive: true, once: true });
    window.addEventListener("touchstart", abort, { passive: true, once: true });
    window.addEventListener("keydown", abort, { passive: true, once: true });

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("wheel", abort);
      window.removeEventListener("touchstart", abort);
      window.removeEventListener("keydown", abort);
    };

    const runProgrammatic = (y: number) => {
      programmaticUntilRef.current = performance.now() + 80;
      instantScrollTo(y);
    };

    // 1. Browser Back / Forward (POP): restore saved scrollY (with lazy/Suspense height-growth retry)
    if (navType === "POP" && prev) {
      let saved = positionsRef.current.get(entryKey);
      if (saved === undefined) {
        try {
          const raw = window.sessionStorage.getItem(STORAGE_PREFIX + entryKey);
          if (raw !== null && !Number.isNaN(Number(raw))) saved = Number(raw);
        } catch {
          // ignore
        }
      }
      const targetY = Math.max(0, saved ?? 0);
      runProgrammatic(targetY);
      if (targetY > 0 && Math.abs(window.scrollY - targetY) > 4) {
        const deadline = performance.now() + 700;
        const retryRestore = () => {
          if (cancelled) return;
          runProgrammatic(targetY);
          if (Math.abs(window.scrollY - targetY) > 4 && performance.now() < deadline) {
            rafId = requestAnimationFrame(retryRestore);
          }
        };
        rafId = requestAnimationFrame(retryRestore);
      }
      return cleanup;
    }

    // 2. Anchor / #hash navigation (cross-page or same-page): locate element (with lazy-mount retry)
    if (location.hash && location.hash !== "#") {
      const scrollToAnchor = (): boolean => {
        const el = findHashTarget(location.hash);
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        runProgrammatic(Math.max(0, rect.top + window.scrollY));
        return true;
      };
      if (!scrollToAnchor()) {
        runProgrammatic(0);
        const deadline = performance.now() + 700;
        const retryHash = () => {
          if (cancelled) return;
          if (!scrollToAnchor() && performance.now() < deadline) {
            rafId = requestAnimationFrame(retryHash);
          }
        };
        rafId = requestAnimationFrame(retryHash);
      }
      return cleanup;
    }

    // 3. Same-page filter / query-param update (`pathname` unchanged, search changed or no hash exit): keep scrollY
    if (prev && prev.pathname === location.pathname && (prev.search !== location.search || !prev.hash)) {
      const curY = window.scrollY;
      positionsRef.current.set(entryKey, curY);
      try {
        window.sessionStorage.setItem(STORAGE_PREFIX + entryKey, String(Math.round(curY)));
      } catch {
        // ignore
      }
      return cleanup;
    }

    // 4. Ordinary cross-page navigation (`pathname` changed, PUSH/REPLACE): instant jump to top before paint
    runProgrammatic(0);
    return cleanup;
  }, [entryKey, isPrimary, location.pathname, location.search, location.hash, location.key, navType]);

  return null;
}

function RouteErrorFallback() {
  const err = useRouteError();
  useEffect(() => {
    if (err) {
      console.error("[RouteErrorFallback]", err);
    }
  }, [err]);
  const isZh = typeof document !== "undefined" && /^zh/i.test(document.documentElement.lang || "");
  return (
    <main
      data-linkraft-error-boundary="true"
      role="alert"
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        backgroundColor: "hsl(var(--background, 0 0% 100%))",
        color: "hsl(var(--foreground, 0 0% 9%))",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div style={{ maxWidth: "28rem", width: "100%", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.375rem", fontWeight: 600, margin: "0 0 0.75rem" }}>
          {isZh ? "页面加载遇到临时异常" : "Something went wrong"}
        </h1>
        <p style={{ fontSize: "0.9375rem", opacity: 0.72, lineHeight: 1.6, margin: "0 0 1.5rem" }}>
          {isZh
            ? "部分内容未能正常渲染，你可以刷新当前页面或返回首页继续浏览。"
            : "Part of this page could not be rendered right now. Try reloading or returning to the home page."}
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "0.625rem 1.25rem",
              borderRadius: "6px",
              border: "1px solid currentColor",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              fontSize: "0.875rem",
              fontWeight: 500,
            }}
          >
            {isZh ? "刷新页面" : "Reload page"}
          </button>
          <a
            href="/"
            style={{
              padding: "0.625rem 1.25rem",
              borderRadius: "6px",
              border: "1px solid transparent",
              background: "hsl(var(--foreground, 0 0% 9%))",
              color: "hsl(var(--background, 0 0% 100%))",
              textDecoration: "none",
              fontSize: "0.875rem",
              fontWeight: 500,
            }}
          >
            {isZh ? "返回首页" : "Back to home"}
          </a>
        </div>
      </div>
    </main>
  );
}

function RouteScrollShell() {
  return (
    <>
      <RouteScrollManager />
      <Outlet />
    </>
  );
}

export function withRouteScroll(routes: RouteObject[]): RouteObject[] {
  return [
    {
      element: <RouteScrollShell />,
      errorElement: <RouteErrorFallback />,
      children: routes,
    },
  ];
}

export default RouteScrollManager;
