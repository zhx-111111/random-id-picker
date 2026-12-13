import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Dices,
  Layers,
  Minus,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  buildHistoryText,
  buildPool,
  createRound,
  createSet,
  drawNumbers,
  formatNumbers,
  formatTime,
  loadPickerState,
  parseExclusions,
  randomPreview,
  savePickerState,
  validateSet,
  type PickerRound,
  type PickerSet,
  type PickerState,
} from "@/data/picker";
import { createInitialState } from "@/data/picker";

const PANEL = "border border-[var(--line)] bg-[var(--panel)]";
const GHOST =
  "inline-flex items-center gap-1.5 border border-[var(--line)] px-3 py-2 text-[12px] text-[var(--muted)] transition-colors duration-200 hover:border-[var(--line-strong)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-[var(--line)] disabled:hover:text-[var(--muted)]";
const MINI_ICON =
  "flex h-9 w-9 items-center justify-center border border-[var(--line)] text-[var(--muted)] transition-colors duration-200 hover:border-[var(--line-strong)] hover:text-[var(--text)]";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Workbench() {
  const [state, setState] = useState<PickerState>(createInitialState);
  const [ready, setReady] = useState(false);
  const [displayRoundId, setDisplayRoundId] = useState<string | null>(null);
  const [redoStack, setRedoStack] = useState<PickerRound[]>([]);
  const [rolling, setRolling] = useState(false);
  const [rollingNumbers, setRollingNumbers] = useState<number[]>([]);
  const [accumulate, setAccumulate] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [setForm, setSetForm] = useState<null | "create" | "rename">(null);
  const [setName, setSetName] = useState("");
  const [removedOpen, setRemovedOpen] = useState(false);
  const toastTimer = useRef<number | null>(null);

  const activeSet = state.sets.find((set) => set.id === state.activeSetId) ?? state.sets[0];
  const exclusion = useMemo(() => parseExclusions(activeSet.excludeInput), [activeSet.excludeInput]);
  const pool = useMemo(() => buildPool(activeSet), [activeSet]);
  const errors = useMemo(() => validateSet(activeSet, pool.length), [activeSet, pool.length]);
  const displayRound = activeSet.rounds.find((round) => round.id === displayRoundId) ?? null;
  const accumulatedNumbers = useMemo(() => {
    const seen: number[] = [];
    for (const round of activeSet.rounds) {
      for (const number of round.numbers) {
        if (!seen.includes(number)) seen.push(number);
      }
    }
    return seen;
  }, [activeSet.rounds]);

  useEffect(() => {
    let mounted = true;
    loadPickerState().then((stored) => {
      if (!mounted) return;
      if (stored) {
        setState(stored);
        const active = stored.sets.find((set) => set.id === stored.activeSetId) ?? stored.sets[0];
        setDisplayRoundId(active.rounds.length > 0 ? active.rounds[active.rounds.length - 1].id : null);
      }
      setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (ready) void savePickerState(state);
  }, [state, ready]);

  useEffect(() => {
    if (!rolling) return;
    const timer = window.setInterval(() => {
      setRollingNumbers(randomPreview(pool, activeSet.count));
    }, 70);
    return () => window.clearInterval(timer);
  }, [rolling, pool, activeSet.count]);

  useEffect(() => {
    if (!removedOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setRemovedOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removedOpen]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }

  function updateActiveSet(updater: (set: PickerSet) => PickerSet) {
    setState((prev) => ({
      ...prev,
      sets: prev.sets.map((set) => (set.id === prev.activeSetId ? updater(set) : set)),
    }));
  }

  function selectSet(id: string) {
    setState((prev) => ({ ...prev, activeSetId: id }));
    setRedoStack([]);
    setSetForm(null);
    const target = state.sets.find((set) => set.id === id);
    setDisplayRoundId(target && target.rounds.length > 0 ? target.rounds[target.rounds.length - 1].id : null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    handleDraw();
  }

  function handleDraw() {
    if (rolling) return;
    if (errors.length > 0) {
      showToast(errors[0]);
      return;
    }
    const picks = drawNumbers(pool, activeSet.count, activeSet.unique);
    if (picks.length === 0) {
      showToast("候选池为空，先调整名单。");
      return;
    }

    const finish = () => {
      const round = createRound(picks);
      updateActiveSet((set) => ({
        ...set,
        rounds: [...set.rounds, round],
        removed: set.unique ? [...new Set([...set.removed, ...picks])] : set.removed,
      }));
      setDisplayRoundId(round.id);
      setRedoStack([]);
      setRolling(false);
    };

    setRollingNumbers(picks);
    if (prefersReducedMotion()) {
      finish();
      return;
    }
    setRolling(true);
    window.setTimeout(finish, 620);
  }

  function handleUndo() {
    if (activeSet.rounds.length === 0 || rolling) return;
    const last = activeSet.rounds[activeSet.rounds.length - 1];
    const remaining = activeSet.rounds.slice(0, -1);
    setRedoStack((stack) => [...stack, last]);
    updateActiveSet((set) => ({
      ...set,
      rounds: set.rounds.slice(0, -1),
      removed: last.returned ? set.removed : set.removed.filter((n) => !last.numbers.includes(n)),
    }));
    setDisplayRoundId(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
    showToast("已撤销上一轮，学号已放回候选池");
  }

  function handleRedo() {
    if (redoStack.length === 0 || rolling) return;
    const last = redoStack[redoStack.length - 1];
    setRedoStack((stack) => stack.slice(0, -1));
    updateActiveSet((set) => ({
      ...set,
      rounds: [...set.rounds, last],
      removed: set.unique && !last.returned ? [...new Set([...set.removed, ...last.numbers])] : set.removed,
    }));
    setDisplayRoundId(last.id);
    showToast("已恢复这一轮");
  }

  function handlePutBack() {
    if (!displayRound || displayRound.returned) return;
    updateActiveSet((set) => ({
      ...set,
      removed: set.removed.filter((n) => !displayRound.numbers.includes(n)),
      rounds: set.rounds.map((round) =>
        round.id === displayRound.id ? { ...round, returned: true } : round,
      ),
    }));
    showToast("本轮学号已放回候选池");
  }

  function handleResetRound() {
    if (rolling) return;
    const pending = activeSet.rounds.filter((round) => !round.returned);
    if (pending.length === 0 && activeSet.rounds.length > 0) {
      setDisplayRoundId(null);
      showToast("展示已清空");
      return;
    }
    const numbers = pending.flatMap((round) => round.numbers);
    updateActiveSet((set) => ({
      ...set,
      removed: set.removed.filter((n) => !numbers.includes(n)),
      rounds: set.rounds.map((round) => ({ ...round, returned: true })),
    }));
    setDisplayRoundId(null);
    showToast("本轮学号已放回候选池");
  }

  function handleClearHistory() {
    if (activeSet.rounds.length === 0) return;
    if (!window.confirm("清空后历史记录不可恢复，候选池状态不受影响。继续？")) return;
    updateActiveSet((set) => ({ ...set, rounds: [] }));
    setDisplayRoundId(null);
    setRedoStack([]);
    showToast("历史记录已清空");
  }

  async function handleCopy() {
    const numbers = accumulate ? accumulatedNumbers : displayRound?.numbers ?? [];
    if (numbers.length === 0) return;
    const text = accumulate
      ? `累计抽取 ${numbers.length} 人：${formatNumbers(numbers)}`
      : `第 ${activeSet.rounds.findIndex((round) => round.id === displayRound?.id) + 1} 轮：${formatNumbers(numbers)}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast("结果已复制");
    } catch {
      showToast("复制失败，请手动选择结果");
    }
  }

  function handleExport() {
    const text = buildHistoryText(state.sets, state.activeSetId);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${activeSet.name}-抽取记录.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("记录已导出");
  }

  function handleCreateSet(temp: boolean) {
    const name = setName.trim() || (temp ? "临时名单" : `抽取集 ${state.sets.length + 1}`);
    const next = createSet(name.slice(0, 24), { temp, count: activeSet.count, unique: activeSet.unique });
    setState((prev) => ({ activeSetId: next.id, sets: [...prev.sets, next] }));
    setDisplayRoundId(null);
    setRedoStack([]);
    setSetForm(null);
    setSetName("");
    showToast(`已建立「${next.name}」`);
  }

  function handleRename() {
    const name = setName.trim();
    if (!name) return;
    updateActiveSet((set) => ({ ...set, name: name.slice(0, 24) }));
    setSetForm(null);
    setSetName("");
    showToast("已重命名");
  }

  function handleDeleteSet() {
    if (state.sets.length <= 1) {
      showToast("至少保留一套抽取集");
      return;
    }
    if (!window.confirm(`删除「${activeSet.name}」后，该集名单与记录都会移除。继续？`)) return;
    const remaining = state.sets.filter((set) => set.id !== activeSet.id);
    setState({ activeSetId: remaining[0].id, sets: remaining });
    setDisplayRoundId(null);
    setRedoStack([]);
    showToast("抽取集已删除");
  }

  function handleRestoreAll() {
    if (activeSet.removed.length === 0) return;
    updateActiveSet((set) => ({ ...set, removed: [] }));
    showToast("已抽走的学号全部放回");
  }

  const shownNumbers = rolling ? rollingNumbers : accumulate ? accumulatedNumbers : displayRound?.numbers ?? [];
  const shownRoundIndex = displayRound
    ? activeSet.rounds.findIndex((round) => round.id === displayRound.id) + 1
    : 0;
  const numberSize =
    shownNumbers.length <= 1
      ? "text-[104px] md:text-[148px]"
      : shownNumbers.length <= 3
        ? "text-[64px] md:text-[88px]"
        : shownNumbers.length <= 6
          ? "text-[44px] md:text-[58px]"
          : "text-[30px] md:text-[40px]";
  const chips = exclusion.values.slice(0, 16);
  const hiddenChips = exclusion.values.length - chips.length;

  return (
    <section id="workbench" className="scroll-mt-6 bg-[var(--page)] py-16 text-[var(--text)] md:py-24">
      <div className="mx-auto w-full max-w-[1190px] px-6 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="text-[30px] font-medium leading-[1.15] tracking-[-0.02em] md:text-[40px]">
              设定名单，然后交给随机
            </h2>
            <p className="mt-3 max-w-[52ch] text-[14px] leading-relaxed text-[var(--muted)]">
              区间、排除项和人数都在左侧完成，按下抽取后，结果会留在右侧舞台上，随时可以复制、放回或撤销。
            </p>
          </div>
          <p className="inline-flex items-center gap-2 text-[12px] text-[var(--muted)]">
            <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
            记录保留 7 天 · 仅存本机
          </p>
        </div>

        <div className="mt-9 grid gap-5 md:mt-12 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:gap-6">
          <form onSubmit={handleSubmit} className={`${PANEL} p-6 md:p-7`} noValidate>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-medium tracking-[-0.01em]">抽取设置</h3>
              <div className="flex items-center gap-1.5">
                <button type="button" className={MINI_ICON} onClick={() => { setSetForm("create"); setSetName(""); }} aria-label="新建抽取集">
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </button>
                <button type="button" className={MINI_ICON} onClick={() => { setSetForm("rename"); setSetName(activeSet.name); }} aria-label="重命名当前抽取集">
                  <Pencil aria-hidden="true" className="h-4 w-4" />
                </button>
                <button type="button" className={MINI_ICON} onClick={handleDeleteSet} aria-label="删除当前抽取集">
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative mt-4">
              <label htmlFor="active-set" className="sr-only">
                当前抽取集
              </label>
              <select
                id="active-set"
                value={activeSet.id}
                onChange={(event) => selectSet(event.target.value)}
                className="h-11 w-full appearance-none border border-[var(--line)] bg-transparent pl-3 pr-10 text-[14px] text-[var(--text)] focus:border-[var(--line-strong)] focus:outline-none"
              >
                {state.sets.map((set) => (
                  <option key={set.id} value={set.id} className="bg-[var(--page-2)] text-[var(--text)]">
                    {set.name}
                    {set.temp ? "（临时）" : ""}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            </div>

            {setForm ? (
              <div className="mt-3 border border-[var(--line)] p-3">
                <label htmlFor="set-name" className="block text-[12px] text-[var(--muted)]">
                  {setForm === "create" ? "新抽取集名称" : "重命名"}
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    id="set-name"
                    value={setName}
                    onChange={(event) => setSetName(event.target.value)}
                    maxLength={24}
                    placeholder="如 三班数学 / 语文课"
                    className="h-9 min-w-0 flex-1 border border-[var(--line)] bg-transparent px-2.5 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--line-strong)] focus:outline-none"
                  />
                  {setForm === "create" ? (
                    <>
                      <button type="button" onClick={() => handleCreateSet(false)} className="h-9 bg-[var(--btn)] px-3 text-[12px] text-[var(--btn-ink)] transition-opacity hover:opacity-90">
                        创建
                      </button>
                      <button type="button" onClick={() => handleCreateSet(true)} className="h-9 border border-[var(--line)] px-3 text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--text)]">
                        临时
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={handleRename} className="h-9 bg-[var(--btn)] px-3 text-[12px] text-[var(--btn-ink)] transition-opacity hover:opacity-90">
                      保存
                    </button>
                  )}
                  <button type="button" onClick={() => setSetForm(null)} className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]" aria-label="取消">
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            <p className="mt-3 text-[12px] leading-relaxed text-[var(--muted)]">
              当前集 {activeSet.rounds.length} 轮记录
              {activeSet.temp ? " · 临时集不长期保留" : ""}
            </p>

            <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div className="block">
                <label htmlFor="start-input" className="text-[12px] text-[var(--muted)]">起始学号</label>
                <input
                  id="start-input"
                  type="text"
                  inputMode="numeric"
                  value={activeSet.start === 0 ? "" : activeSet.start}
                  onChange={(event) => {
                    const value = event.target.value.replace(/[^\d]/g, "");
                    updateActiveSet((set) => ({ ...set, start: value === "" ? 0 : Number(value) }));
                  }}
                  aria-label="起始学号"
                  placeholder="1"
                  className="mt-2 h-11 w-full border border-[var(--line)] bg-transparent px-3 text-[15px] tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--line-strong)] focus:outline-none"
                />
              </div>
              <span aria-hidden="true" className="pb-3.5 text-[var(--muted)]">至</span>
              <div className="block">
                <label htmlFor="end-input" className="text-[12px] text-[var(--muted)]">终止学号</label>
                <input
                  id="end-input"
                  type="text"
                  inputMode="numeric"
                  value={activeSet.end === 0 ? "" : activeSet.end}
                  onChange={(event) => {
                    const value = event.target.value.replace(/[^\d]/g, "");
                    updateActiveSet((set) => ({ ...set, end: value === "" ? 0 : Number(value) }));
                  }}
                  aria-label="终止学号"
                  placeholder="50"
                  className="mt-2 h-11 w-full border border-[var(--line)] bg-transparent px-3 text-[15px] tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--line-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="exclude-input" className="text-[12px] text-[var(--muted)]">
                  排除学号
                </label>
                <span className="text-[11px] text-[var(--muted)]">逗号、空格或 3-6 区间</span>
              </div>
              <textarea
                id="exclude-input"
                rows={2}
                value={activeSet.excludeInput}
                onChange={(event) => updateActiveSet((set) => ({ ...set, excludeInput: event.target.value }))}
                placeholder="例如：7, 15-18"
                className="mt-2 w-full resize-none border border-[var(--line)] bg-transparent px-3 py-2.5 text-[14px] leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--line-strong)] focus:outline-none"
              />
              {exclusion.values.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {chips.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        updateActiveSet((set) => ({
                          ...set,
                          excludeInput: parseExclusions(set.excludeInput)
                            .values.filter((item) => item !== value)
                            .join(" "),
                        }))
                      }
                      className="inline-flex items-center gap-1 border border-[var(--line)] px-2 py-1 text-[11px] tabular-nums text-[var(--muted)] hover:text-[var(--text)]"
                      aria-label={`移除排除 ${value}`}
                    >
                      {value}
                      <X aria-hidden="true" className="h-3 w-3" />
                    </button>
                  ))}
                  {hiddenChips > 0 ? (
                    <span className="px-1 py-1 text-[11px] text-[var(--muted)]">另有 {hiddenChips} 个</span>
                  ) : null}
                </div>
              ) : null}
              {exclusion.invalid.length > 0 ? (
                <p className="mt-2 text-[11px] text-[var(--accent)]">无法识别：{exclusion.invalid.join("、")}</p>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-[12px] text-[var(--muted)]">抽取人数</span>
                <div className="mt-2 flex h-11 items-stretch border border-[var(--line)]">
                  <button type="button" onClick={() => updateActiveSet((set) => ({ ...set, count: Math.max(1, set.count - 1) }))} className="flex w-10 items-center justify-center text-[var(--muted)] transition-colors hover:text-[var(--text)]" aria-label="减少抽取人数">
                    <Minus aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={activeSet.count === 0 ? "" : activeSet.count}
                    onChange={(event) => {
                      const value = event.target.value.replace(/[^\d]/g, "");
                      updateActiveSet((set) => ({ ...set, count: value === "" ? 0 : Number(value) }));
                    }}
                    className="w-14 border-x border-[var(--line)] bg-transparent text-center text-[15px] tabular-nums text-[var(--text)] focus:outline-none"
                    aria-label="抽取人数"
                  />
                  <button type="button" onClick={() => updateActiveSet((set) => ({ ...set, count: Math.min(200, set.count + 1) }))} className="flex w-10 items-center justify-center text-[var(--muted)] transition-colors hover:text-[var(--text)]" aria-label="增加抽取人数">
                    <Plus aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={activeSet.unique}
                onClick={() => updateActiveSet((set) => ({ ...set, unique: !set.unique }))}
                className="flex items-center gap-2.5 pb-3 text-[12px] text-[var(--muted)]"
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 items-center border transition-colors duration-200 ${
                    activeSet.unique ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--line)]"
                  }`}
                >
                  <span
                    className={`absolute h-3 w-3 transition-transform duration-200 ${
                      activeSet.unique ? "translate-x-[19px] bg-[var(--accent)]" : "translate-x-[3px] bg-[var(--muted)]"
                    }`}
                  />
                </span>
                抽中后移出候选池
              </button>
            </div>

            <div className="mt-6 grid grid-cols-3 border-y border-[var(--line)]">
              <div className="py-3">
                <b className="block text-[22px] font-medium tabular-nums leading-none">{pool.length}</b>
                <span className="mt-1.5 block text-[11px] text-[var(--muted)]">候选人数</span>
              </div>
              <div className="border-x border-[var(--line)] px-3 py-3">
                <b className="block text-[22px] font-medium tabular-nums leading-none">{exclusion.values.length}</b>
                <span className="mt-1.5 block text-[11px] text-[var(--muted)]">已排除</span>
              </div>
              <button type="button" onClick={() => setRemovedOpen(true)} className="group py-3 text-left" aria-label="查看已抽走的学号">
                <b className="block text-[22px] font-medium tabular-nums leading-none">{activeSet.removed.length}</b>
                <span className="mt-1.5 flex items-center gap-1 text-[11px] text-[var(--muted)] group-hover:text-[var(--text)]">
                  已抽走
                  <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
                </span>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                aria-label="开始抽取"
                disabled={rolling}
                className="inline-flex flex-1 items-center justify-center gap-2 bg-[var(--btn)] px-6 py-3.5 text-[13px] tracking-[0.04em] text-[var(--btn-ink)] transition-opacity duration-200 hover:opacity-90 active:translate-y-px disabled:opacity-60"
              >
                <Dices aria-hidden="true" className="h-4 w-4" />
                {rolling ? "抽取中" : "开始抽取"}
              </button>
              <button type="button" onClick={handleResetRound} className={GHOST} disabled={rolling}>
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                重置本轮
              </button>
            </div>

            <p aria-live="polite" className={`mt-3 text-[12px] leading-relaxed ${errors.length > 0 ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}>
              {errors.length > 0
                ? errors[0]
                : `将从 ${pool.length} 人中抽取 ${activeSet.count} 人${activeSet.unique ? "，抽中后移出候选池" : "，允许重复抽到同一人"}`}
            </p>
          </form>

          <div className={`${PANEL} flex flex-col p-6 md:p-7`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="inline-flex items-center gap-2 text-[15px] font-medium tracking-[-0.01em]">
                <Layers aria-hidden="true" className="h-4 w-4 text-[var(--muted)]" />
                抽取结果
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAccumulate((value) => !value)}
                  aria-pressed={accumulate}
                  className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-[12px] transition-colors duration-200 ${
                    accumulate
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <Layers aria-hidden="true" className="h-3.5 w-3.5" />
                  累计
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={shownNumbers.length === 0 || rolling}
                  className={GHOST}
                >
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                  复制结果
                </button>
              </div>
            </div>

            <div className="relative mt-4 flex min-h-[248px] flex-1 items-center justify-center overflow-hidden border border-[var(--line)] bg-[var(--stage)] px-5 py-10 md:min-h-[300px]">
              <span aria-hidden="true" className="absolute left-0 top-0 h-5 w-5 border-l border-t border-[var(--line-strong)]" />
              <span aria-hidden="true" className="absolute right-0 top-0 h-5 w-5 border-r border-t border-[var(--line-strong)]" />
              <span aria-hidden="true" className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-[var(--line-strong)]" />
              <span aria-hidden="true" className="absolute bottom-0 right-0 h-5 w-5 border-b border-r border-[var(--line-strong)]" />

              {shownNumbers.length === 0 ? (
                <div className="text-center">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center border border-[var(--line)] text-[var(--muted)]">
                    <Dices aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <p className="mt-4 text-[14px] text-[var(--text)]">点击「开始抽取」</p>
                  <p className="mt-1.5 text-[12px] text-[var(--muted)]">抽中的学号会停在这里，直到下一轮</p>
                </div>
              ) : (
                <div aria-live="polite" className="result-enter flex w-full flex-wrap items-baseline justify-center gap-x-6 gap-y-1">
                  {shownNumbers.map((number, index) => (
                    <span
                      key={`${number}-${index}`}
                      className={`font-serif leading-[1] tabular-nums text-[var(--accent)] ${numberSize} ${
                        rolling ? "opacity-65" : ""
                      }`}
                    >
                      {String(number).padStart(2, "0")}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--muted)]">
              {rolling ? (
                <span>正在抽取</span>
              ) : accumulate ? (
                <span>累计 {shownNumbers.length} 人</span>
              ) : displayRound ? (
                <>
                  <span>第 {shownRoundIndex} 轮</span>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">/</span>
                  <span>{displayRound.numbers.length} 人</span>
                  {displayRound.returned ? (
                    <>
                      <span aria-hidden="true" className="text-[var(--line-strong)]">/</span>
                      <span className="inline-flex items-center gap-1 text-[var(--accent)]">
                        <Check aria-hidden="true" className="h-3 w-3" />
                        已放回
                      </span>
                    </>
                  ) : null}
                </>
              ) : (
                <span>还没有结果</span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleUndo} disabled={activeSet.rounds.length === 0 || rolling} className={GHOST}>
                <Undo2 aria-hidden="true" className="h-3.5 w-3.5" />
                撤销本轮
              </button>
              <button type="button" onClick={handleRedo} disabled={redoStack.length === 0 || rolling} className={GHOST}>
                <Redo2 aria-hidden="true" className="h-3.5 w-3.5" />
                重做
              </button>
              <button type="button" onClick={handlePutBack} disabled={!displayRound || displayRound.returned || rolling} className={GHOST}>
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                放回本轮
              </button>
            </div>

            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="inline-flex items-center gap-2 text-[13px] font-medium">
                  <Clock3 aria-hidden="true" className="h-3.5 w-3.5 text-[var(--muted)]" />
                  历史记录
                </h4>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleClearHistory} disabled={activeSet.rounds.length === 0} className="text-[11px] text-[var(--muted)] transition-colors hover:text-[var(--text)] disabled:opacity-40">
                    清空
                  </button>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">/</span>
                  <button type="button" onClick={handleExport} disabled={activeSet.rounds.length === 0} className="text-[11px] text-[var(--muted)] transition-colors hover:text-[var(--text)] disabled:opacity-40">
                    导出
                  </button>
                </div>
              </div>

              {activeSet.rounds.length === 0 ? (
                <p className="mt-3 border border-dashed border-[var(--line)] px-4 py-6 text-center text-[12px] text-[var(--muted)]">
                  抽取完成后，这里会按时间记下每一轮
                </p>
              ) : (
                <ul className="mt-2 max-h-[214px] overflow-y-auto">
                  {[...activeSet.rounds].reverse().map((round) => (
                    <li key={round.id} className="flex items-baseline justify-between gap-4 border-b border-[var(--line)] py-2.5 last:border-b-0">
                      <div className="min-w-0">
                        <span className="text-[11px] tabular-nums text-[var(--muted)]">{formatTime(round.at)}</span>
                        <p className="mt-0.5 truncate text-[13px] tabular-nums text-[var(--text)]">{formatNumbers(round.numbers)}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--muted)]">
                        {round.returned ? "已放回" : `${round.numbers.length} 人`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {removedOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-ink/75" onClick={() => setRemovedOpen(false)} aria-label="关闭已抽走学号弹层" />
          <div role="dialog" aria-modal="true" aria-labelledby="removed-title" className="relative w-full max-w-[420px] border border-[var(--line)] bg-[var(--page-2)] p-6 text-[var(--text)]">
            <div className="flex items-center justify-between gap-3">
              <h3 id="removed-title" className="text-[15px] font-medium">已抽走的学号</h3>
              <button type="button" onClick={() => setRemovedOpen(false)} className={MINI_ICON} aria-label="关闭">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--muted)]">
              这些学号暂时不会进入候选池，放回后可以再次被抽到。
            </p>
            <div className="mt-4 max-h-[220px] overflow-y-auto border border-[var(--line)] p-3">
              {activeSet.removed.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-[var(--muted)]">还没有抽走任何学号</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeSet.removed.map((number) => (
                    <span key={number} className="border border-[var(--line)] px-2 py-1 text-[12px] tabular-nums text-[var(--text)]">
                      {number}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={handleUndo} disabled={activeSet.rounds.length === 0} className={GHOST}>
                <Undo2 aria-hidden="true" className="h-3.5 w-3.5" />
                撤销上一轮
              </button>
              <button type="button" onClick={handleRestoreAll} disabled={activeSet.removed.length === 0} className={GHOST}>
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                全部放回
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div role="status" aria-live="polite" className="toast-enter fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 border border-[var(--line)] bg-[var(--page-2)] px-4 py-2.5 text-[12px] text-[var(--text)] shadow-lg">
          {toast}
        </div>
      ) : null}
    </section>
  );
}