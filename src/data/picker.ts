export interface PickerRound {
  id: string;
  numbers: number[];
  at: number;
  returned?: boolean;
}

export interface PickerSet {
  id: string;
  name: string;
  start: number;
  end: number;
  excludeInput: string;
  count: number;
  unique: boolean;
  removed: number[];
  rounds: PickerRound[];
  temp?: boolean;
}

export interface PickerState {
  activeSetId: string;
  sets: PickerSet[];
}

const STORAGE_KEY = "rollcall.picker.v1";
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

export function createRound(numbers: number[]): PickerRound {
  return { id: makeId("round"), numbers, at: Date.now() };
}

export function createSet(name: string, options?: Partial<PickerSet>): PickerSet {
  return {
    id: makeId("set"),
    name,
    start: 1,
    end: 50,
    excludeInput: "",
    count: 1,
    unique: true,
    removed: [],
    rounds: [],
    ...options,
  };
}

export function createInitialState(): PickerState {
  const set = createSet("默认名单");
  return { activeSetId: set.id, sets: [set] };
}

export interface ExclusionResult {
  values: number[];
  invalid: string[];
}

export function parseExclusions(input: string): ExclusionResult {
  const tokens = input
    .split(/[,，、;；\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const values = new Set<number>();
  const invalid: string[] = [];

  for (const token of tokens) {
    const range = token.match(/^(\d{1,4})\s*[-~到]\s*(\d{1,4})$/);
    if (range) {
      const from = Number(range[1]);
      const to = Number(range[2]);
      if (from >= 1 && to >= from) {
        for (let n = from; n <= to; n += 1) values.add(n);
      } else {
        invalid.push(token);
      }
      continue;
    }
    if (/^\d{1,4}$/.test(token)) {
      const n = Number(token);
      if (n >= 1) {
        values.add(n);
        continue;
      }
    }
    invalid.push(token);
  }

  return { values: [...values].sort((a, b) => a - b), invalid };
}

export function buildPool(set: PickerSet): number[] {
  const excluded = new Set(parseExclusions(set.excludeInput).values);
  const removed = new Set(set.removed);
  const pool: number[] = [];
  for (let n = set.start; n <= set.end; n += 1) {
    if (excluded.has(n) || removed.has(n)) continue;
    pool.push(n);
  }
  return pool;
}

function randomInt(max: number): number {
  if (max <= 0) return 0;
  const cryptoRef = typeof crypto !== "undefined" && "getRandomValues" in crypto ? crypto : null;
  if (cryptoRef) {
    const limit = Math.floor(0xffffffff / max) * max;
    const buffer = new Uint32Array(1);
    let value = 0;
    do {
      cryptoRef.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }
  return Math.floor(Math.random() * max);
}

export function drawNumbers(pool: number[], count: number, unique: boolean): number[] {
  if (pool.length === 0 || count <= 0) return [];
  if (!unique) {
    return Array.from({ length: count }, () => pool[randomInt(pool.length)]);
  }
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function randomPreview(pool: number[], count: number): number[] {
  if (pool.length === 0) return [];
  return Array.from({ length: Math.min(count, 6) }, () => pool[randomInt(pool.length)]);
}

export function validateSet(set: PickerSet, poolSize: number): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(set.start) || !Number.isInteger(set.end)) {
    errors.push("起止学号需要填写整数。");
  } else if (set.start < 1 || set.end < 1) {
    errors.push("学号需要大于 0。");
  } else if (set.start > set.end) {
    errors.push("起始学号不能大于终止学号。");
  }
  if (!Number.isFinite(set.count) || set.count < 1) {
    errors.push("抽取人数至少为 1。");
  }
  if (poolSize === 0) {
    errors.push("候选池为空，请调整区间、排除项，或把学号放回。");
  } else if (set.unique && set.count > poolSize) {
    errors.push(`候选池只剩 ${poolSize} 人，抽取人数请改小。`);
  }
  return errors;
}

export function formatNumbers(numbers: number[]): string {
  return numbers.join("、");
}

export function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildHistoryText(sets: PickerSet[], activeSetId: string): string {
  const active = sets.find((set) => set.id === activeSetId);
  if (!active) return "";
  const lines = [`${active.name} · 抽取记录`, ""];
  if (active.rounds.length === 0) {
    lines.push("暂无记录");
  } else {
    for (const round of [...active.rounds].reverse()) {
      const stamp = new Date(round.at).toLocaleString("zh-CN");
      const suffix = round.returned ? "（已放回）" : "";
      lines.push(`${stamp} | ${round.numbers.length} 人 | ${formatNumbers(round.numbers)}${suffix}`);
    }
  }
  return lines.join("\n");
}

function normalizeSet(raw: unknown): PickerSet | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const start = Number(value.start);
  const end = Number(value.end);
  const count = Number(value.count);
  const roundsRaw = Array.isArray(value.rounds) ? value.rounds : [];
  const cutoff = Date.now() - RETENTION_MS;
  const rounds: PickerRound[] = roundsRaw
    .map((item) => {
      const round = item as Record<string, unknown>;
      const numbers = Array.isArray(round.numbers)
        ? round.numbers.map(Number).filter((n) => Number.isInteger(n))
        : [];
      return {
        id: String(round.id ?? makeId("round")),
        at: Number(round.at) || Date.now(),
        numbers,
        returned: Boolean(round.returned),
      };
    })
    .filter((round) => round.numbers.length > 0 && round.at >= cutoff);

  return {
    id: String(value.id ?? makeId("set")),
    name: String(value.name ?? "未命名名单").slice(0, 24),
    start: Number.isInteger(start) ? start : 1,
    end: Number.isInteger(end) ? end : 50,
    excludeInput: String(value.excludeInput ?? ""),
    count: Number.isInteger(count) && count > 0 ? count : 1,
    unique: value.unique !== false,
    removed: Array.isArray(value.removed)
      ? value.removed.map(Number).filter((n) => Number.isInteger(n))
      : [],
    rounds,
    temp: Boolean(value.temp),
  };
}

export async function loadPickerState(): Promise<PickerState | null> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const setsRaw = Array.isArray(parsed.sets) ? parsed.sets : [];
    const sets = setsRaw
      .map(normalizeSet)
      .filter((set): set is PickerSet => set !== null && !set.temp);
    if (sets.length === 0) return null;
    const activeSetId = sets.some((set) => set.id === parsed.activeSetId)
      ? String(parsed.activeSetId)
      : sets[0].id;
    return { activeSetId, sets };
  } catch {
    return null;
  }
}

export async function savePickerState(state: PickerState): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable: session only
  }
}