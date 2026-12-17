/* 原版 app.js 的存储、校验、随机、布局逻辑，1:1 移植到 TypeScript */

export type Cfg = { s: string; e: string; x: string; c: string; u: boolean; acc: boolean };
export type Hist = { ids: string[]; ts: number; time: string; pool: number; round: number };
export type Round = { round: number; picks: number[]; pool: number };
export type Snapshot = {
  removed: number[];
  history: Hist[];
  session: Round[];
  lastPicks: number[];
  lastPad: number;
};
export type RollSet = {
  id: string;
  name: string;
  temp: boolean;
  lastAt: number;
  cfg: Cfg;
  removed: number[];
  history: Hist[];
  session: Round[];
  lastPicks: number[];
  lastPad: number;
  undo: Snapshot[];
  redo: Snapshot[];
};
export type Store = { list: RollSet[]; active: string };

export const SETS_KEY = 'rollcall.v2';
export const TEMP_KEY = 'rollcall.temp.v1';
export const LEGACY_KEY = 'rollcall.v1';
export const THEME_KEY = 'rollcall.theme';

export const TTL = 7 * 24 * 60 * 60 * 1000;
export const MAX_HISTORY = 60;
export const MAX_UNDO = 30;
export const EX_CHIP_LIMIT = 24;
export const RANGE_LIMIT = 200000;

export type ThemeName = 'deep' | 'dawn' | 'mint' | 'dusk';
export const TONE: Record<ThemeName, 'dark' | 'light'> = {
  deep: 'dark',
  dusk: 'dark',
  dawn: 'light',
  mint: 'light',
};
export const THEME_COLOR: Record<ThemeName, string> = {
  deep: '#04060b',
  dusk: '#0a0604',
  dawn: '#d6e2f3',
  mint: '#c2ddce',
};

export function uid(): string {
  return 's' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}

export function num(v: unknown, d: number): number {
  const n = parseInt(String(v), 10);
  return isFinite(n) ? n : d;
}

/* JSON 反序列化出来的松散对象统一按 Record<string, unknown> 处理（替代 any） */
type Json = Record<string, unknown>;

function asJson(v: unknown): Json {
  return v && typeof v === 'object' ? (v as Json) : {};
}

export function blankSet(name: string, temp: boolean): RollSet {
  return {
    id: uid(),
    name,
    temp: !!temp,
    lastAt: Date.now(),
    cfg: { s: '1', e: '52', x: '', c: '1', u: true, acc: false },
    removed: [],
    history: [],
    session: [],
    lastPicks: [],
    lastPad: 0,
    undo: [],
    redo: [],
  };
}

function normalizeHist(it: unknown): Hist | null {
  if (!it || typeof it !== 'object') return null;
  const o = it as Json;
  if (!Array.isArray(o.ids)) return null;
  return {
    ids: o.ids.map(String),
    ts: num(o.ts, Date.now()),
    time: typeof o.time === 'string' ? o.time : '',
    pool: num(o.pool, 0),
    round: num(o.round, 0),
  };
}

export function normalizeSet(o: unknown): RollSet {
  const src = asJson(o);
  const s = blankSet(typeof src.name === 'string' && src.name ? src.name : '抽取集', !!src.temp);
  if (typeof src.id === 'string' && src.id) s.id = src.id;
  s.lastAt = num(src.lastAt, Date.now());
  const c = asJson(src.cfg);
  s.cfg = {
    s: typeof c.s === 'string' ? c.s : '1',
    e: typeof c.e === 'string' ? c.e : '52',
    x: typeof c.x === 'string' ? c.x : '',
    c: typeof c.c === 'string' ? c.c : '1',
    u: c.u !== false,
    acc: !!c.acc,
  };
  if (Array.isArray(src.removed))
    s.removed = src.removed.map((v: unknown) => num(v, -1)).filter((v: number) => v >= 0);
  if (Array.isArray(src.history))
    s.history = src.history.map(normalizeHist).filter(Boolean).slice(0, MAX_HISTORY) as Hist[];
  if (Array.isArray(src.session)) {
    const rounds: Round[] = [];
    for (const raw of src.session) {
      const g = asJson(raw);
      if (!Array.isArray(g.picks)) continue;
      rounds.push({
        round: num(g.round, 0),
        picks: g.picks.map((v: unknown) => num(v, -1)).filter((v: number) => v >= 0),
        pool: num(g.pool, 0),
      });
    }
    s.session = rounds;
  }
  if (Array.isArray(src.lastPicks))
    s.lastPicks = src.lastPicks.map((v: unknown) => num(v, -1)).filter((v: number) => v >= 0);
  s.lastPad = num(src.lastPad, 0);
  return s;
}

export function ensureTemp(store: Store): RollSet {
  let t = store.list.find((s) => s.temp) || null;
  if (!t) {
    t = blankSet('临时抽取集', true);
    store.list.push(t);
  }
  return t;
}

export function pruneSets(store: Store, now = Date.now()): boolean {
  const cut = now - TTL;
  const before = store.list.length;
  store.list = store.list.filter((s) => (s.temp ? true : !(s.lastAt && s.lastAt < cut)));
  store.list.forEach((s) => {
    s.history = s.history.filter((it) => it && isFinite(it.ts) && it.ts >= cut);
  });
  return before !== store.list.length;
}

export function loadStore(): Store {
  let d: unknown = null;
  try {
    d = JSON.parse(localStorage.getItem(SETS_KEY) || 'null');
  } catch {
    /* ignore */
  }

  let store: Store;
  const dj = asJson(d);
  if (d && dj.v === 2 && Array.isArray(dj.list)) {
    store = {
      active: typeof dj.active === 'string' ? dj.active : '',
      list: (dj.list as unknown[]).map(normalizeSet),
    };
  } else {
    store = { active: '', list: [] };
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(LEGACY_KEY);
    } catch {
      /* ignore */
    }
    if (raw) {
      const s = blankSet('默认班级', false);
      s.id = 'main';
      store.active = 'main';
      store.list.push(s);
      try {
        const o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          if (typeof o.s === 'string') s.cfg.s = o.s;
          if (typeof o.e === 'string') s.cfg.e = o.e;
          if (typeof o.x === 'string') s.cfg.x = o.x;
          if (typeof o.c === 'string') s.cfg.c = o.c;
          if (typeof o.u === 'boolean') s.cfg.u = o.u;
          if (Array.isArray(o.r))
            s.removed = o.r.map((v: unknown) => num(v, -1)).filter((v: number) => v >= 0);
          if (Array.isArray(o.h))
            s.history = o.h.map(normalizeHist).filter(Boolean).slice(0, MAX_HISTORY) as Hist[];
        }
      } catch {
        /* ignore */
      }
    }
  }

  let t: unknown = null;
  try {
    t = JSON.parse(sessionStorage.getItem(TEMP_KEY) || 'null');
  } catch {
    /* ignore */
  }
  if (t && asJson(t).id) {
    const tempSet = normalizeSet(t);
    tempSet.temp = true;
    store.list.push(tempSet);
  }

  pruneSets(store);
  const temp = ensureTemp(store);
  store.active = temp.id;
  return store;
}

export function persist(store: Store, activeId: string) {
  const persistent = {
    v: 2,
    active: activeId,
    list: store.list.filter((s) => !s.temp),
  };
  try {
    localStorage.setItem(SETS_KEY, JSON.stringify(persistent));
  } catch {
    /* ignore */
  }
  const temp = store.list.find((s) => s.temp) || null;
  try {
    if (temp) sessionStorage.setItem(TEMP_KEY, JSON.stringify(temp));
    else sessionStorage.removeItem(TEMP_KEY);
  } catch {
    /* ignore */
  }
}

/* ================= 等概率随机 ================= */
const cryptoObj: Crypto | undefined =
  typeof window !== 'undefined'
    ? window.crypto || (window as unknown as { msCrypto?: Crypto }).msCrypto
    : undefined;

export function randInt(n: number): number {
  if (n <= 1) return 0;
  if (cryptoObj && cryptoObj.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(4294967296 / n) * n;
    let v: number;
    do {
      cryptoObj.getRandomValues(buf);
      v = buf[0];
    } while (v >= limit);
    return v % n;
  }
  return Math.floor(Math.random() * n);
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

/* ================= 解析 / 校验 ================= */
export function parseExcluded(text: string): { set: Set<number>; invalid: string[] } {
  const set = new Set<number>();
  const invalid: string[] = [];
  const tokens = (text || '').split(/[\s,，、;；/]+/).filter(Boolean);
  for (const t of tokens) {
    const m = t.match(/^(\d+)[-~—–－](\d+)$/);
    if (m) {
      let x = parseInt(m[1], 10);
      let y = parseInt(m[2], 10);
      if (y < x) {
        const tmp = x;
        x = y;
        y = tmp;
      }
      if (y - x > RANGE_LIMIT) {
        invalid.push(t);
        continue;
      }
      for (let k = x; k <= y; k++) set.add(k);
    } else if (/^\d+$/.test(t)) {
      set.add(parseInt(t, 10));
    } else if (t.length) {
      invalid.push(t);
    }
  }
  return { set, invalid };
}

export function padNum(n: number | string, pad: number): string {
  let s = String(n);
  if (!pad) return s;
  while (s.length < pad) s = '0' + s;
  return s;
}

export type RollState = {
  error?: string;
  a: number;
  b: number;
  pad: number;
  pool: number[];
  excludedCount: number;
  outOfRange: number;
  removedCount: number;
  invalid: string[];
};

export function getState(cfg: Cfg, removed: number[]): RollState {
  const rawS = (cfg.s || '').trim();
  const rawE = (cfg.e || '').trim();

  if (!/^\d+$/.test(rawS) || !/^\d+$/.test(rawE)) {
    return {
      error: '起始与终止学号需为纯数字',
      a: 0,
      b: 0,
      pad: 0,
      pool: [],
      excludedCount: 0,
      outOfRange: 0,
      removedCount: 0,
      invalid: [],
    };
  }

  let a = parseInt(rawS, 10);
  let b = parseInt(rawE, 10);
  if (b < a) {
    const t = a;
    a = b;
    b = t;
  }

  if (b - a + 1 > RANGE_LIMIT) {
    return {
      error: '学号范围过大，最多支持 20 万个学号',
      a,
      b,
      pad: 0,
      pool: [],
      excludedCount: 0,
      outOfRange: 0,
      removedCount: 0,
      invalid: [],
    };
  }

  const pad = rawS.charAt(0) === '0' || rawE.charAt(0) === '0' ? Math.max(rawS.length, rawE.length) : 0;

  const ex = parseExcluded(cfg.x);
  const exclSet = ex.set;
  const removedSet = new Set(removed);

  let inRangeRemoved = 0;
  removedSet.forEach((n) => {
    if (n >= a && n <= b) inRangeRemoved++;
  });

  let excludedCount = 0;
  exclSet.forEach((n) => {
    if (n >= a && n <= b) excludedCount++;
  });
  const outOfRange = exclSet.size - excludedCount;

  const pool: number[] = [];
  for (let n = a; n <= b; n++) {
    if (exclSet.has(n) || removedSet.has(n)) continue;
    pool.push(n);
  }

  return {
    a,
    b,
    pad,
    pool,
    excludedCount,
    outOfRange,
    removedCount: inRangeRemoved,
    invalid: ex.invalid,
  };
}

/* ================= 结果卡片自适应 ================= */
const GAP = 10;
const LAYOUT_KEYS = ['--cols', '--chip-w', '--chip-h', '--chip-fs', '--chips-max'];

export function clearLayout(el: HTMLElement | null) {
  if (!el) return;
  LAYOUT_KEYS.forEach((k) => el.style.removeProperty(k));
}

export function computeLayout(n: number, len: number, el: HTMLElement) {
  const W = Math.max(180, el.clientWidth - 34);
  const vh = window.innerHeight || 800;
  const boxH = window.innerWidth < 900 ? Math.min(Math.max(vh * 0.38, 280), 340) : Math.min(460, Math.max(420, vh * 0.56));
  const maxH = Math.max(120, boxH - 46);
  const maxCols = window.innerWidth < 520 ? 4 : 8;
  const cands: { c: number; r: number; w: number; h: number; fs: number; holes: number; score: number }[] = [];
  const L = Math.max(len, 2);
  const cStart = n >= 3 ? 2 : 1;

  for (let c = cStart; c <= Math.min(n, maxCols); c++) {
    const r = Math.ceil(n / c);
    const rawW = (W - GAP * (c - 1)) / c;
    if (rawW < 52) continue;

    const capH = n <= 2 ? 160 : n <= 6 ? 140 : 122;
    const chFit = (maxH - 8 - GAP * (r - 1)) / r;
    if (chFit < 34) continue;
    const ch = Math.floor(Math.min(rawW / 1.62, capH, chFit));
    if (ch < 34) continue;

    const cw = Math.min(rawW, ch * 1.78, 250);
    let fs = Math.min(ch * 0.5, (cw - 18) / (L * 0.63), 36);
    fs = Math.max(11, fs);

    const fill = n / (c * r);
    let score = cw * ch * Math.pow(fill, 3);
    if (r <= 2) score *= 1.12;
    score *= 1 - 0.07 * (c * r - n);

    cands.push({ c, r, w: cw, h: ch, fs, holes: c * r - n, score });
  }

  if (!cands.length) {
    const fc = Math.min(n, maxCols);
    const fr = Math.ceil(n / fc);
    const fw = Math.min(76, (W - GAP * (fc - 1)) / fc);
    cands.push({ c: fc, r: fr, w: fw, h: 50, fs: 14, holes: 0, score: 0 });
  }

  cands.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.5) return b.score - a.score;
    if (a.holes !== b.holes) return a.holes - b.holes;
    if (Math.abs(b.fs - a.fs) > 0.5) return b.fs - a.fs;
    return b.c - a.c;
  });
  const best = cands[0];
  return { cols: best.c, cell: best.h, w: best.w, fs: best.fs, maxH, rows: best.r };
}

export function applyChipLayout(el: HTMLElement | null, n: number, len: number) {
  if (!el) return;
  const lay = computeLayout(n, len, el);
  const W = Math.max(180, el.clientWidth - 34);
  const maxW = (W - GAP * (lay.cols - 1)) / lay.cols;
  if (lay.w > maxW) {
    lay.w = maxW;
    lay.fs = Math.min(lay.fs, (maxW - 18) / (Math.max(len, 2) * 0.63));
  }
  el.style.setProperty('--cols', String(lay.cols));
  el.style.setProperty('--chip-w', Math.round(lay.w) + 'px');
  el.style.setProperty('--chip-h', Math.round(lay.cell) + 'px');
  el.style.setProperty('--chip-fs', lay.fs.toFixed(1) + 'px');
  el.style.setProperty('--chips-max', Math.round(lay.maxH) + 'px');
}

export function bigNumberSize(len: number, el: HTMLElement) {
  const W = Math.max(180, el.clientWidth - 44);
  const base = Math.min(132, Math.max(56, window.innerWidth * 0.1));
  const fs = Math.min(base, W / (Math.max(len, 2) * 0.6));
  return Math.max(26, fs);
}

/* ================= 历史时间 ================= */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
}

export function dayLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const one = 86400000;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= startOfToday) return '今天';
  if (ts >= startOfToday - one) return '昨天';
  const y = d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '年';
  return y + (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

export function dateText(ts: number): string {
  const d = new Date(ts);
  const p = (v: number) => (v < 10 ? '0' + v : '' + v);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

export function nowTime(): string {
  const d = new Date();
  const p = (v: number) => (v < 10 ? '0' + v : '' + v);
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

export function relTime(ts: number): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  const d = new Date(ts);
  const now = new Date();
  const p = (v: number) => (v < 10 ? '0' + v : '' + v);
  const hm = p(d.getHours()) + ':' + p(d.getMinutes());
  if (dayKey(ts) === dayKey(now.getTime())) return '今天 ' + hm;
  if (dayKey(ts) === dayKey(now.getTime() - 86400000)) return '昨天 ' + hm;
  return d.getMonth() + 1 + '月' + d.getDate() + '日 ' + hm;
}

export function pruneHistoryOf(set: RollSet, now = Date.now()): RollSet {
  const cut = now - TTL;
  const history = set.history.filter((it) => it && isFinite(it.ts) && it.ts >= cut);
  if (history.length === set.history.length) return set;
  return { ...set, history };
}

/* ================= 不可变辅助 ================= */
export function patchSet(store: Store, id: string, fn: (s: RollSet) => RollSet): Store {
  return { ...store, list: store.list.map((s) => (s.id === id ? fn(s) : s)) };
}

export function snapshotOf(s: RollSet): Snapshot {
  return {
    removed: s.removed.slice(),
    history: s.history.slice(),
    session: s.session.map((g) => ({ round: g.round, picks: g.picks.slice(), pool: g.pool })),
    lastPicks: s.lastPicks.slice(),
    lastPad: s.lastPad,
  };
}

export function sortedNum(arr: number[]): number[] {
  return arr.slice().sort((x, y) => x - y);
}
