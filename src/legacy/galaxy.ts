/* 原版银河粒子层，1:1 移植 */

type Part = {
  r: number;
  a: number;
  spd: number;
  size: number;
  alpha: number;
  speck: boolean;
  wob: number;
  tint: string;
};

export type Galaxy = { start: () => void; end: () => void; destroy: () => void };

export function createGalaxy(canvas: HTMLCanvasElement | null, opts: { lowPower: boolean; reduceMotion: boolean }): Galaxy {
  const noop: Galaxy = { start: () => {}, end: () => {}, destroy: () => {} };
  if (!canvas || !canvas.getContext) return noop;
  const ctx = canvas.getContext('2d');
  if (!ctx) return noop;

  const parts: Part[] = [];
  let W = 0;
  let H = 0;
  let cx = 0;
  let cy = 0;
  let dpr = 1;
  let raf = 0;
  let t0 = 0;
  let e0 = 0;
  let active = false;
  let ending = false;
  let lastPaint = 0;

  const sprite = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const sc = c.getContext('2d')!;
    const g = sc.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(232,242,255,.72)');
    g.addColorStop(1, 'rgba(200,222,255,0)');
    sc.fillStyle = g;
    sc.fillRect(0, 0, 32, 32);
    return c;
  })();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas!.width = Math.floor(W * dpr);
    canvas!.height = Math.floor(H * dpr);
    canvas!.style.width = W + 'px';
    canvas!.style.height = H + 'px';
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W * 0.5;
    cy = H * 0.46;
  }

  function build() {
    parts.length = 0;
    const n = W < 620 ? 110 : 200;
    for (let i = 0; i < n; i++) {
      const k = Math.pow(Math.random(), 1.25);
      const arm = i % 3;
      const speck = Math.random() < 0.05;
      parts.push({
        r: 0.05 + k * 0.95,
        a: arm * 2.094 + k * 3.1 + (Math.random() - 0.5) * (0.32 + k * 0.6),
        spd: 0.5 + (1 - k) * 1.5,
        size: speck ? 1.8 + Math.random() * 1.8 : 0.6 + Math.random() * 1.4,
        alpha: speck ? 0.9 + Math.random() * 0.1 : 0.24 + Math.random() * 0.6,
        speck,
        wob: Math.random() * 6.2832,
        tint: Math.random() < 0.45 ? '196,222,255' : '236,242,252',
      });
    }
  }

  function frame(now: number) {
    if (!active) return;
    if (opts.lowPower && now - lastPaint < 33) {
      raf = requestAnimationFrame(frame);
      return;
    }
    lastPaint = now;
    const t = now - t0;
    const k = ending ? Math.min(1, (now - e0) / 1500) : 0;
    const fade = 1 - k;

    ctx!.clearRect(0, 0, W, H);
    ctx!.globalCompositeOperation = 'lighter';

    const R = Math.min(W, H) * (W < 620 ? 0.54 : 0.46);
    const spin = t * 0.00115;
    const gather = (0.62 + Math.min(t / 900, 1) * 0.42) * (1 + Math.sin(t * 0.0016) * 0.06);

    const core = ctx!.createRadialGradient(cx, cy, 0, cx, cy, R * 0.95);
    core.addColorStop(0, 'rgba(210,226,250,' + (0.22 * fade).toFixed(3) + ')');
    core.addColorStop(0.36, 'rgba(158,176,210,' + (0.095 * fade).toFixed(3) + ')');
    core.addColorStop(1, 'rgba(90,105,140,0)');
    ctx!.fillStyle = core;
    ctx!.beginPath();
    ctx!.arc(cx, cy, R * 0.95, 0, 6.2832);
    ctx!.fill();

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const ang = p.a + spin * p.spd;
      const rr = R * p.r * gather * (1 + Math.sin(t * 0.0016 + p.wob) * 0.055) * (1 + k * 0.6);
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr * 0.74;
      const tw = 0.72 + 0.28 * Math.sin(t * 0.0032 + p.wob * 1.7);
      const al = p.alpha * tw * fade;
      if (al <= 0.01) continue;

      if (p.speck) {
        const sp = p.size * 4.2;
        ctx!.globalAlpha = al;
        ctx!.drawImage(sprite, x - sp, y - sp, sp * 2, sp * 2);
        ctx!.globalAlpha = 1;
      } else {
        ctx!.fillStyle = 'rgba(' + p.tint + ',' + al.toFixed(3) + ')';
        ctx!.beginPath();
        ctx!.arc(x, y, p.size, 0, 6.2832);
        ctx!.fill();
      }
    }

    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (opts.reduceMotion) return;
    resize();
    build();
    cancelAnimationFrame(raf);
    t0 = performance.now();
    e0 = 0;
    active = true;
    ending = false;
    raf = requestAnimationFrame(frame);
  }

  function end() {
    if (!active) return;
    ending = true;
    e0 = performance.now();
    setTimeout(() => {
      active = false;
      ending = false;
      cancelAnimationFrame(raf);
      ctx!.clearRect(0, 0, W, H);
    }, 1560);
  }

  let rt: number | undefined;
  const onResize = () => {
    if (!active) return;
    clearTimeout(rt);
    rt = window.setTimeout(() => {
      resize();
      build();
    }, 160);
  };
  window.addEventListener('resize', onResize);

  return {
    start,
    end,
    destroy() {
      window.removeEventListener('resize', onResize);
      active = false;
      cancelAnimationFrame(raf);
    },
  };
}