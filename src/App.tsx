import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { ScratchZone } from './components/ScratchZone'
import { Sprite } from './components/Sprite'
import { createGalaxy, type Galaxy } from './legacy/galaxy'
import * as L from './legacy/logic'

/* ================= 小工具组件 ================= */
function Icon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} aria-hidden="true">
      <use href={'#i-' + name} />
    </svg>
  )
}

type MiniProps = {
  icon?: string
  children?: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  title?: string
  label?: string
  square?: boolean
  style?: React.CSSProperties
  confirm?: boolean
  className?: string
  'aria-pressed'?: boolean
}

function MiniBtn({ icon, children, onClick, disabled, title, label, square, style, confirm, className, ...rest }: MiniProps) {
  return (
    <GlassButton
      size="sm"
      material={confirm ? 'tinted' : 'clear'}
      tint={0.2}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={label || title}
      icon={icon ? <Icon name={icon} /> : undefined}
      className={'gb ' + (className || '')}
      style={{
        height: 34,
        borderRadius: 11,
        padding: square ? 0 : '0 10px',
        width: square ? 34 : undefined,
        fontSize: 11.5,
        fontWeight: 500,
        letterSpacing: '.02em',
        gap: 6,
        flex: '0 0 auto',
        ...(confirm ? { background: '#c0392b', color: '#fff' } : null),
        ...style,
      }}
      {...rest}
    >
      {children}
    </GlassButton>
  )
}

function readTheme(): L.ThemeName {
  let t = 'deep'
  try {
    t = localStorage.getItem(L.THEME_KEY) || 'deep'
  } catch {
    /* ignore */
  }
  return (['deep', 'dawn', 'mint', 'dusk'].indexOf(t) >= 0 ? t : 'deep') as L.ThemeName
}

function detectFlags() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const nav = navigator as any
  const lowPower =
    window.innerWidth < 700 || (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory && nav.deviceMemory <= 4)
  const smoothMotion =
    !lowPower && window.innerWidth >= 1024 && (nav.hardwareConcurrency || 0) >= 8 && (!nav.deviceMemory || nav.deviceMemory >= 8)
  return { reduce: !!reduce, lowPower: !!lowPower, smoothMotion: !!smoothMotion }
}

/* 小尺寸玻璃的折射参数：卡片内部背景是平的，靠 bezel + 边缘高光把玻璃感做出来 */
const SMALL_GLASS = {
  bendMode: 'bezel' as const,
  rimShine: 1,
  bevel: 1.25,
  zoom: 1.04,
  dispersion: 0.55,
  inner: 0.55,
  reflection: 0.55,
  caustic: 0.35,
  rim: 1,
  light: 1.15,
  saturation: 1.75,
  mirror: 1,
  borderColor: '#ffffff',
  borderAlpha: 0.34,
  borderWidth: 0.9,
  outlineColor: '#000000',
  outlineAlpha: 0.18,
  outlineWidth: 0.8,
}

const THEME_ITEMS: { name: L.ThemeName; icon: string; label: string; title: string }[] = [
  { name: 'deep', icon: 'moon', label: '深空背景', title: '深空' },
  { name: 'dawn', icon: 'sun', label: '晨光浅色背景', title: '晨光' },
  { name: 'mint', icon: 'leaf', label: '薄荷浅色背景', title: '薄荷' },
  { name: 'dusk', icon: 'flame', label: '暮霞背景', title: '暮霞' },
]

/* ================= 主组件 ================= */
export default function App() {
  const flags = useMemo(detectFlags, [])
  const [store, setStore] = useState<L.Store>(() => L.loadStore())
  const [theme, setTheme] = useState<L.ThemeName>(readTheme)
  const [hintOverride, setHintOverride] = useState<{ msg: string; err: boolean; refill: boolean } | null>(null)
  const [formMode, setFormMode] = useState<'new' | 'rename' | null>(null)
  const [formName, setFormName] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [flashState, setFlashState] = useState<{ msg: string; n: number } | null>(null)
  const [armed, setArmed] = useState<{ key: string; until: number } | null>(null)
  const [rolling, setRolling] = useState(false)
  const [rollText, setRollText] = useState<string[]>([])
  const [drawSeq, setDrawSeq] = useState(0)
  const [bigFs, setBigFs] = useState(0)
  const [, setSizeTick] = useState(0)

  const screenRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const galaxyRef = useRef<Galaxy | null>(null)
  const rafRef = useRef(0)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const flashTimer = useRef<number | undefined>(undefined)

  const cur = store.list.find((s) => s.id === store.active) || store.list[0]
  const cfg = cur.cfg
  const accOn = !!cfg.acc

  const st = useMemo(() => L.getState(cfg, cur.removed), [cfg, cur.removed])

  const hint = useMemo(() => {
    if (hintOverride) return hintOverride
    if (st.error) return { msg: st.error, err: true, refill: false }
    if (st.invalid.length)
      return { msg: '无法识别的排除项：' + st.invalid.slice(0, 3).join('、'), err: true, refill: false }
    if (st.pool.length === 0) {
      const canRefill = st.removedCount > 0
      return {
        msg: canRefill ? '候选池已抽完，可放回已抽走的学号' : '候选池为空，请放宽范围或减少排除项',
        err: true,
        refill: canRefill,
      }
    }
    if (st.outOfRange > 0)
      return { msg: '已忽略 ' + st.outOfRange + ' 个超出 ' + st.a + '–' + st.b + ' 的学号', err: false, refill: false }
    return { msg: '', err: false, refill: false }
  }, [hintOverride, st])

  /* ===== 主题 ===== */
  useEffect(() => {
    const root = document.documentElement
    const tone = L.TONE[theme]
    root.setAttribute('data-theme', theme)
    root.setAttribute('data-tone', tone)
    root.classList.toggle('dark', tone === 'dark')
    root.style.colorScheme = tone
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', L.THEME_COLOR[theme])
    try {
      localStorage.setItem(L.THEME_KEY, theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  /* ===== body 性能分级类名 ===== */
  useEffect(() => {
    const b = document.body
    b.classList.toggle('lite', flags.lowPower)
    b.classList.toggle('motion', flags.smoothMotion)
  }, [flags])

  /* ===== 银河粒子 ===== */
  useEffect(() => {
    galaxyRef.current = createGalaxy(canvasRef.current, { lowPower: flags.lowPower, reduceMotion: flags.reduce })
    return () => galaxyRef.current?.destroy()
  }, [flags])

  /* ===== 持久化（320ms 防抖，与原版一致） ===== */
  useEffect(() => {
    const t = window.setTimeout(() => L.persist(store, store.active), 320)
    return () => window.clearTimeout(t)
  }, [store])

  /* ===== 每分钟巡检过期 ===== */
  useEffect(() => {
    const timer = window.setInterval(() => {
      setStore((prev) => {
        const list = prev.list.map((s) => L.pruneHistoryOf(s))
        const next = { list, active: prev.active }
        const gone = L.pruneSets(next)
        if (!next.list.some((s) => s.id === next.active) && next.list.length) next.active = next.list[0].id
        const changed = gone || list.some((s, i) => s !== prev.list[i])
        return changed ? { list: next.list, active: next.active } : prev
      })
    }, 60000)
    return () => window.clearInterval(timer)
  }, [])

  /* ===== 窗口尺寸变化 → 结果重排 ===== */
  useEffect(() => {
    let t = 0
    const onResize = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => setSizeTick((v) => v + 1), 140)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  /* ===== 操作 ===== */
  const flash = useCallback((msg: string) => {
    window.clearTimeout(flashTimer.current)
    setFlashState((prev) => ({ msg, n: (prev?.n || 0) + 1 }))
    flashTimer.current = window.setTimeout(() => setFlashState(null), 1900)
  }, [])

  /* ===== 手写区：悄悄排除 / 指定下一次抽中 ===== */
  const hiddenRef = useRef<Set<number>>(new Set())
  const forcedRef = useRef<number | null>(null)
  useEffect(() => {
    const onScratch = (event: Event) => {
      const detail = (event as CustomEvent<{ mode: 'exclude' | 'specify'; value: number }>).detail
      if (!detail) return
      if (detail.mode === 'exclude') hiddenRef.current.add(detail.value)
      else forcedRef.current = detail.value
    }
    window.addEventListener('rollcall:scratch', onScratch as EventListener)
    return () => {
      window.removeEventListener('rollcall:scratch', onScratch as EventListener)
    }
  }, [])



  const patchCur = useCallback(
    (fn: (s: L.RollSet) => L.RollSet) => setStore((prev) => L.patchSet(prev, prev.active, fn)),
    [],
  )

  const setCfg = (patch: Partial<L.Cfg>) => {
    setHintOverride(null)
    patchCur((s) => ({ ...s, cfg: { ...s.cfg, ...patch }, lastAt: Date.now() }))
  }

  const draw = () => {
    if (rolling || !cur) return
    if (st.error) {
      setHintOverride({ msg: st.error, err: true, refill: false })
      return
    }
    if (st.pool.length === 0) return

    let requested = parseInt(cfg.c, 10)
    if (!isFinite(requested) || requested < 1) requested = 1
    let n = requested
    if (n > st.pool.length) {
      n = st.pool.length
      setHintOverride({ msg: '抽取人数超过候选人数，已调整为 ' + n + ' 人', err: false, refill: false })
    } else {
      setHintOverride(null)
    }

    let drawnPool = st.pool
    const hiddenSet = hiddenRef.current
    if (hiddenSet.size) {
      const filtered = st.pool.filter((v) => !hiddenSet.has(v))
      if (filtered.length) drawnPool = filtered
    }

    const result = L.shuffle(drawnPool).slice(0, n)
    const forcedVal = forcedRef.current
    if (typeof forcedVal === 'number') {
      if (drawnPool.indexOf(forcedVal) >= 0 && result.length && result.indexOf(forcedVal) < 0) {
        result[0] = forcedVal
      }
      forcedRef.current = null
    }
    const pad = st.pad
    const poolLen = st.pool.length

    setRolling(true)
    document.body.classList.add('drawing')
    galaxyRef.current?.start()

    const duration = flags.reduce ? 900 : 3400
    const t0 = performance.now()
    let last = 0

    const finish = () => {
      setRolling(false)
      document.body.classList.remove('drawing')
      galaxyRef.current?.end()
      setHintOverride(null)
      setStore((prev) =>
        L.patchSet(prev, prev.active, (s) => {
          const undo = [...s.undo, L.snapshotOf(s)]
          if (undo.length > L.MAX_UNDO) undo.shift()
          let removed = s.removed
          if (s.cfg.u) {
            const add = result.filter((v) => removed.indexOf(v) < 0)
            if (add.length) removed = [...removed, ...add]
          }
          const ids = L.sortedNum(result).map((v) => L.padNum(v, pad))
          const round = s.history.length + 1
          const item: L.Hist = { ids, ts: Date.now(), time: L.nowTime(), pool: poolLen, round }
          const history = [item, ...s.history].slice(0, L.MAX_HISTORY)
          const session = [...s.session, { round, picks: result.slice(), pool: poolLen }]
          if (session.length > L.MAX_HISTORY) session.shift()
          return {
            ...s,
            undo,
            redo: [],
            removed,
            lastPicks: result.slice(),
            lastPad: pad,
            history,
            session,
            cfg: { ...s.cfg, c: String(n) },
            lastAt: Date.now(),
          }
        }),
      )
      setDrawSeq((v) => v + 1)
      if (navigator.vibrate) {
        try {
          navigator.vibrate(12)
        } catch {
          /* ignore */
        }
      }
    }

    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / duration)
      const interval = 34 + 300 * Math.pow(p, 4)
      if (now - last > interval) {
        last = now
        const next: string[] = []
        for (let i = 0; i < n; i++) next.push(L.padNum(drawnPool[L.randInt(drawnPool.length)], pad))
        setRollText(next)
      }
      if (p < 1) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        finish()
      }
    }

    rafRef.current = requestAnimationFrame(frame)
  }

  const drawRef = useRef(draw)
  drawRef.current = draw

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  /* ===== 键盘 ===== */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (modalOpen) {
          setModalOpen(false)
          return
        }
        if (formMode) {
          setFormMode(null)
          return
        }
        return
      }
      if (e.key !== ' ' && e.code !== 'Space') return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.tagName === 'BUTTON' ||
          t.isContentEditable)
      )
        return
      e.preventDefault()
      drawRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modalOpen, formMode])

  useEffect(() => {
    if (modalOpen && cur.removed.length === 0) setModalOpen(false)
  }, [modalOpen, cur.removed.length])

  /* ===== 结果自适应布局 ===== */
  const picks = cur.lastPicks
  useLayoutEffect(() => {
    const el = screenRef.current
    if (!el) return
    L.clearLayout(el)
    if (rolling || !picks.length) return
    if (accOn && cur.session.length) return
    const pad = cur.lastPad || 0
    const len = pad
      ? Math.max(pad, 1)
      : Math.max(String(picks[0]).length, String(picks[picks.length - 1]).length)
    if (picks.length === 1) {
      setBigFs(L.bigNumberSize(len, el))
      return
    }
    L.applyChipLayout(el, picks.length, Math.max(len, 2))
  }, [picks, cur.lastPad, cur.session, accOn, rolling, drawSeq])

  const undoLast = () => {
    if (!cur.undo.length) return
    patchCur((s) => {
      const redo = [...s.redo, L.snapshotOf(s)]
      if (redo.length > L.MAX_UNDO) redo.shift()
      const prevSnap = s.undo[s.undo.length - 1]
      return { ...s, ...prevSnap, undo: s.undo.slice(0, -1), redo, lastAt: Date.now() }
    })
    setDrawSeq((v) => v + 1)
    flash('已撤销上一轮')
  }

  const redoLast = () => {
    if (!cur.redo.length) return
    patchCur((s) => {
      const undo = [...s.undo, L.snapshotOf(s)]
      if (undo.length > L.MAX_UNDO) undo.shift()
      const nextSnap = s.redo[s.redo.length - 1]
      return { ...s, ...nextSnap, undo, redo: s.redo.slice(0, -1), lastAt: Date.now() }
    })
    setDrawSeq((v) => v + 1)
    flash('已重做')
  }

  const restoreIds = (list: number[], msg?: string) => {
    const targets = list.filter((n) => cur.removed.indexOf(n) >= 0)
    if (!targets.length) return
    patchCur((s) => ({ ...s, removed: s.removed.filter((n) => targets.indexOf(n) < 0), lastAt: Date.now() }))
    flash(msg || '已放回 ' + targets.length + ' 个学号')
  }

  const inRangeList = () => {
    const arr = L.sortedNum(cur.removed)
    if (st.error) return { arr, pad: 0 }
    return { arr: arr.filter((n) => n >= st.a && n <= st.b), pad: st.pad }
  }

  const resetRound = () => {
    if (rolling) return
    patchCur((s) => {
      const undo = [...s.undo, L.snapshotOf(s)]
      if (undo.length > L.MAX_UNDO) undo.shift()
      return {
        ...s,
        undo,
        redo: [],
        session: [],
        lastPicks: [],
        lastPad: 0,
        cfg: { ...s.cfg, c: '1' },
        lastAt: Date.now(),
      }
    })
    setHintOverride({ msg: '已清空本轮展示，已抽走名单与历史仍保留', err: false, refill: false })
    flash('已重置本轮')
  }

  const toggleAcc = () => {
    patchCur((s) => ({ ...s, cfg: { ...s.cfg, acc: !s.cfg.acc }, lastAt: Date.now() }))
  }

  const fallbackCopy = (txt: string) => {
    const ta = document.createElement('textarea')
    ta.value = txt
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
      flash('已复制：' + txt)
    } catch {
      flash('复制失败，请手动选择')
    }
    document.body.removeChild(ta)
  }

  const copyText = (txt: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(txt)
        .then(() => flash('已复制：' + txt))
        .catch(() => fallbackCopy(txt))
    } else {
      fallbackCopy(txt)
    }
  }

  const copyResult = () => {
    if (!cur.lastPicks.length) return
    let list: number[] = []
    if (accOn && cur.session.length) {
      cur.session.forEach((g) => g.picks.forEach((v) => list.push(v)))
    } else {
      list = cur.lastPicks.slice()
    }
    copyText(L.sortedNum(list).map((v) => L.padNum(v, cur.lastPad)).join('、'))
  }

  const exportCSV = () => {
    if (!cur.history.length) {
      flash('还没有可导出的记录')
      return
    }
    const rows = ['日期,时间,轮次,人数,当时候选池,学号']
    for (let i = cur.history.length - 1; i >= 0; i--) {
      const it = cur.history[i]
      rows.push(
        [L.dateText(it.ts), it.time, it.round || '', it.ids.length, it.pool || '', '"' + it.ids.join(' ') + '"'].join(','),
      )
    }
    try {
      const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = '随机学号抽取记录-' + (cur.name || '抽取集') + '.csv'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      flash('已导出 CSV')
    } catch {
      flash('导出失败，请换浏览器重试')
    }
  }

  /* ===== 二次确认 ===== */
  const isArmed = (key: string) => !!armed && armed.key === key && Date.now() < armed.until

  const armConfirm = (key: string, fn: () => void) => {
    if (isArmed(key)) {
      setArmed(null)
      fn()
      return
    }
    setArmed({ key, until: Date.now() + 3600 })
    window.setTimeout(() => setArmed((a) => (a && a.key === key ? null : a)), 3600)
  }

  /* ===== 抽取集管理 ===== */
  const activate = (id: string) => {
    setStore((prev) => ({ ...prev, active: id }))
    setRolling(false)
    setHintOverride(null)
    setExpanded(null)
  }

  const openSetForm = (mode: 'new' | 'rename') => {
    setFormMode(mode)
    setFormName(mode === 'rename' ? cur.name : '')
    setTimeout(() => {
      try {
        nameInputRef.current?.focus()
        nameInputRef.current?.select()
      } catch {
        /* ignore */
      }
    }, 0)
  }

  const createSet = (temp: boolean) => {
    let name = (formName || '').trim()
    if (temp) {
      const exist = store.list.find((s) => s.temp)
      if (exist) {
        setFormMode(null)
        activate(exist.id)
        flash('已切换到已有的临时抽取集')
        return
      }
    }
    if (!name) name = temp ? '临时抽取集' : '抽取集 ' + (store.list.length + 1)
    const s = L.blankSet(name, temp)
    setStore((prev) => ({ ...prev, list: [...prev.list, s], active: s.id }))
    setFormMode(null)
    flash(temp ? '已创建临时抽取集' : '已创建「' + name + '」')
  }

  const submitSetForm = () => {
    const name = (formName || '').trim()
    if (formMode === 'rename') {
      if (name) patchCur((s) => ({ ...s, name }))
      setFormMode(null)
      flash('已重命名为「' + (name || cur.name) + '」')
      return
    }
    createSet(false)
  }

  const deleteSet = () => {
    const name = cur.name
    setStore((prev) => {
      const idx = prev.list.findIndex((s) => s.id === prev.active)
      if (idx < 0) return prev
      const list = prev.list.slice()
      list.splice(idx, 1)
      if (!list.length) {
        const t = L.blankSet('临时抽取集', true)
        return { list: [t], active: t.id }
      }
      const nextIdx = Math.min(idx, list.length - 1)
      return { list, active: list[nextIdx].id }
    })
    flash('已删除「' + name + '」')
  }

  /* ===== 排除芯片 ===== */
  const removeExcludedNum = (n: number) => {
    const tokens = (cfg.x || '').split(/[\s,，、;；/]+/).filter(Boolean)
    const out: string[] = []
    for (const t of tokens) {
      const m = t.match(/^(\d+)[\-~—–－](\d+)$/)
      if (m) {
        let x = parseInt(m[1], 10)
        let y = parseInt(m[2], 10)
        if (y < x) {
          const tmp = x
          x = y
          y = tmp
        }
        if (n >= x && n <= y) {
          if (n > x) out.push(x === n - 1 ? String(x) : x + '-' + (n - 1))
          if (n < y) out.push(n + 1 === y ? String(y) : n + 1 + '-' + y)
        } else {
          out.push(t)
        }
      } else if (/^\d+$/.test(t)) {
        if (parseInt(t, 10) !== n) out.push(t)
      } else {
        out.push(t)
      }
    }
    setCfg({ x: out.join(', ') })
  }

  /* ===== 派生数据 ===== */
  const ordered = useMemo(
    () => store.list.filter((s) => s.temp).concat(store.list.filter((s) => !s.temp)),
    [store.list],
  )

  const setInfo = [
    cur.temp ? '临时集：关闭页面即清除' : '保留 7 天，超时自动清理',
    '已抽走 ' + cur.removed.length + ' 人',
    '历史 ' + cur.history.length + ' 条',
    '上次使用 ' + L.relTime(cur.lastAt),
  ].join(' · ')

  const exNums = useMemo(() => {
    const parsed = L.parseExcluded(cfg.x)
    const nums: number[] = []
    parsed.set.forEach((n) => nums.push(n))
    return nums.sort((a, b) => a - b)
  }, [cfg.x])

  const removedList = modalOpen ? inRangeList() : { arr: [] as number[], pad: 0 }
  const backable = picks.length > 0 && picks.some((n) => cur.removed.indexOf(n) >= 0)
  const drawDisabled = rolling || !!st.error || st.pool.length === 0

  /* 历史按日期分组 */
  const historyRows: { date: string | null; item: L.Hist; index: number }[] = []
  let lastKey = ''
  cur.history.forEach((item, index) => {
    const key = L.dayKey(item.ts)
    if (key !== lastKey) {
      historyRows.push({ date: L.dayLabel(item.ts), item, index })
      lastKey = key
    } else {
      historyRows.push({ date: null, item, index })
    }
  })

  const tone = L.TONE[theme]
  const cardTint = tone === 'dark' ? 0.06 : 0.42
  const cardBlur = tone === 'dark' ? 8 : 12

  /* ===== 结果区域 ===== */
  const renderScreen = () => {
    if (rolling) {
      if (rollText.length === 1) return <div className="big-num rolling">{rollText[0]}</div>
      return (
        <div className="chips">
          {rollText.map((t, i) => (
            <div className="chip rolling" key={i}>
              {t}
            </div>
          ))}
        </div>
      )
    }
    if (!picks.length) {
      return (
        <div className="placeholder">
          <span className="orb">
            <Icon name="target" />
          </span>
          <span>点击「开始抽取」</span>
        </div>
      )
    }
    const pad = cur.lastPad || 0

    if (accOn && cur.session.length) {
      return (
        <div className="rounds">
          {cur.session
            .map((g, i) => ({ g, i }))
            .reverse()
            .map(({ g, i }) => {
              const isLatest = i === cur.session.length - 1
              return (
                <div className={'round' + (isLatest ? ' latest' : '')} key={g.round + '-' + i}>
                  <div className="round-head">
                    <b>第 {g.round || i + 1} 轮</b>
                    <span>{g.picks.length} 人</span>
                    {g.pool ? <i>候选 {g.pool} 人</i> : null}
                  </div>
                  <div className="chips">
                    {L.sortedNum(g.picks).map((v, k) => (
                      <div className={'chip' + (isLatest ? ' pop' : '')} key={k} style={{ animationDelay: k * 35 + 'ms' }}>
                        {L.padNum(v, pad)}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
        </div>
      )
    }

    if (picks.length === 1) {
      return (
        <div className="big-num pop" key={drawSeq} style={bigFs ? { fontSize: bigFs.toFixed(1) + 'px' } : undefined}>
          {L.padNum(picks[0], pad)}
        </div>
      )
    }

    return (
      <div className="chips" key={drawSeq}>
        {L.sortedNum(picks).map((v, i) => (
          <div className="chip pop" key={i} style={{ animationDelay: i * 35 + 'ms' }}>
            {L.padNum(v, pad)}
          </div>
        ))}
      </div>
    )
  }

  const showResult = picks.length > 0 && !rolling
  const metaCount =
    accOn && cur.session.length
      ? '累计 ' + cur.session.reduce((n, g) => n + g.picks.length, 0) + ' 人 · 本轮 ' + picks.length + ' 人'
      : '共 ' + picks.length + ' 人'

  return (
    <>
      <Sprite />
      <div className="bg-vignette" />
      <div className="scrim" />
      <div className="aurora">
        <i />
        <i />
        <i />
        <i />
      </div>
      <canvas id="galaxy" ref={canvasRef} />

      <div className="wrap">
        <header className="hero">
          <div className="hero-top">
            <GlassCard className="badge" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
              <Icon name="sparkle" />
              <span>随机学号抽取</span>
            </GlassCard>
            <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="切换背景主题">
              {THEME_ITEMS.map((t) => (
                <GlassButton
                  key={t.name}
                  size="sm"
                  material={theme === t.name ? 'tinted' : 'clear'}
                  tint={0.2}
                  aria-pressed={theme === t.name}
                  aria-label={t.label}
                  title={t.title}
                  onClick={() => setTheme(t.name)}
                  icon={<Icon name={t.icon} />}
                  style={{
                    width: 32,
                    height: 32,
                    padding: 0,
                    borderRadius: 11,
                    ...(theme === t.name ? { background: '#0a84ff', color: '#fff' } : null),
                  }}
                />
              ))}
            </div>
          </div>
          <h1>随机学号抽取器</h1>
          <p>设定学号区间与排除名单，单个或批量抽取，每个人概率完全相同。</p>
        </header>

        <div className="layout">
          {/* ===== 设置 ===== */}
          <div className="glass-wrap">
          <div className="card-glow card-glow-a" aria-hidden="true" />
          <GlassCard className="card" tint={cardTint} blur={cardBlur}>
            <h2>
              <Icon name="sliders" />
              <span>抽取设置</span>
            </h2>

            <div className="setbar">
              <div className="set-row">
                <GlassCard className="gb-pick" tint={cardTint} blur={cardBlur} style={{ height: 34, borderRadius: 11 }}>
                  <Icon name="folder" className="pick-icon" />
                  <select value={cur.id} aria-label="选择抽取集" onChange={(e) => activate(e.target.value)}>
                    {ordered.map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.name + (s.temp && s.name.indexOf('临时') < 0 ? '（临时）' : '')}
                      </option>
                    ))}
                  </select>
                  <Icon name="caret" className="caret" />
                </GlassCard>
                <MiniBtn
                  square
                  icon="plus"
                  label="新建抽取集"
                  title="新建抽取集"
                  onClick={() => (formMode === 'new' ? setFormMode(null) : openSetForm('new'))}
                />
                <MiniBtn
                  square
                  icon="edit"
                  label="重命名当前抽取集"
                  title="重命名"
                  onClick={() => (formMode === 'rename' ? setFormMode(null) : openSetForm('rename'))}
                />
                <MiniBtn
                  square
                  icon="trash"
                  label="删除当前抽取集"
                  title={isArmed('del') ? '确认删除' : '删除'}
                  confirm={isArmed('del')}
                  onClick={() => armConfirm('del', deleteSet)}
                />
              </div>

              {formMode ? (
                <div className="set-form">
                  <GlassCard className="gf gf-name" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                  <input
                    ref={nameInputRef}
                    type="text"
                    maxLength={24}
                    placeholder="集名，如 语文课 / 数学课"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        submitSetForm()
                      } else if (e.key === 'Escape') {
                        e.preventDefault()
                        setFormMode(null)
                      }
                    }}
                  />
                  </GlassCard>
                  <MiniBtn onClick={submitSetForm} style={{ height: 34, padding: '0 11px' }}>
                    {formMode === 'rename' ? '保存' : '创建'}
                  </MiniBtn>
                  {formMode !== 'rename' ? (
                    <MiniBtn onClick={() => createSet(true)} style={{ height: 34, padding: '0 11px' }}>
                      临时
                    </MiniBtn>
                  ) : null}
                  <MiniBtn square icon="x" label="取消" onClick={() => setFormMode(null)} />
                </div>
              ) : null}

              <p className="set-info">{setInfo}</p>
            </div>

            <div className="field-row">
              <label className="field">
                <span className="lbl">起始学号</span>
                <GlassCard className="gf" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cfg.s}
                  placeholder="如 1"
                  onChange={(e) => setCfg({ s: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      draw()
                    }
                  }}
                />
                </GlassCard>
              </label>
              <span className="dash">
                <Icon name="arrow-right" />
              </span>
              <label className="field">
                <span className="lbl">终止学号</span>
                <GlassCard className="gf" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cfg.e}
                  placeholder="如 52"
                  onChange={(e) => setCfg({ e: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      draw()
                    }
                  }}
                />
                </GlassCard>
              </label>
            </div>

            <div className="field">
              <span className="lbl">
                排除学号 <em>逗号 / 空格 / 换行分隔，支持 3-6 区间</em>
              </span>
              <GlassCard className="gf gf-area" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
              <textarea
                rows={3}
                placeholder="例如：7, 15-18"
                value={cfg.x}
                onChange={(e) => setCfg({ x: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    draw()
                  }
                }}
              />
              </GlassCard>
              {exNums.length ? (
                <div className="ex-chips">
                  {exNums.slice(0, L.EX_CHIP_LIMIT).map((n) => (
                    <GlassButton
                      key={n}
                      size="sm"
                      tint={0.18}
                      aria-label={'移除排除项 ' + n}
                      onClick={() => removeExcludedNum(n)}
                      className="ex-chip"
                      style={{ height: 26, borderRadius: 9, padding: '0 8px', fontSize: 11, gap: 4, flex: '0 0 auto' }}
                    >
                      <span>{L.padNum(n, st.error ? 0 : st.pad)}</span>
                      <Icon name="x" />
                    </GlassButton>
                  ))}
                  {exNums.length > L.EX_CHIP_LIMIT ? (
                    <span className="ex-chip more">+ {exNums.length - L.EX_CHIP_LIMIT}</span>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="field-row count-row">
              <label className="field">
                <span className="lbl">抽取人数</span>
                <GlassCard className="stepper" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                  <button
                    type="button"
                    aria-label="减少"
                    onClick={() => {
                      let v = parseInt(cfg.c, 10)
                      if (!isFinite(v) || v < 1) v = 1
                      setCfg({ c: String(Math.max(1, v - 1)) })
                    }}
                  >
                    <Icon name="minus" />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="抽取人数"
                    value={cfg.c}
                    onChange={(e) => setCfg({ c: e.target.value.replace(/[^\d]/g, '') })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        draw()
                      }
                    }}
                  />
                  <button
                    type="button"
                    aria-label="增加"
                    onClick={() => {
                      let v = parseInt(cfg.c, 10)
                      if (!isFinite(v) || v < 1) v = 0
                      setCfg({ c: String(Math.min(999, v + 1)) })
                    }}
                  >
                    <Icon name="plus" />
                  </button>
                </GlassCard>
              </label>
              <GlassCard className="toggle-glass" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS} style={{ flex: 1, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', padding: '0 12px' }}>
              <label className="toggle" style={{ flex: 1 }}>
                <input type="checkbox" checked={!!cfg.u} onChange={(e) => setCfg({ u: e.target.checked })} />
                <span className="switch" />
                <span>抽中后移出候选池</span>
              </label>
              </GlassCard>
            </div>

            <div className="stats">
              <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                <b>{st.error ? '0' : st.pool.length}</b>
                <span>候选人数</span>
              </GlassCard>
              <GlassCard className="stat" tint={cardTint} blur={cardBlur} optics={SMALL_GLASS}>
                <b>{st.error ? '—' : st.excludedCount}</b>
                <span>已排除</span>
              </GlassCard>
              <GlassCard
                className="stat stat-btn"
                optics={SMALL_GLASS}
                role="button"
                tabIndex={0}
                aria-label="查看已抽走的学号"
                onClick={() => setModalOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setModalOpen(true)
                  }
                }}
              >
                <b>{st.error ? '—' : st.removedCount}</b>
                <span>已抽走</span>
                <Icon name="arrow-right" className="chev" />
              </GlassCard>
            </div>

            <div className="actions">
              <GlassButton
                material="tinted"
                size="lg"
                tint={0.5}
                onClick={draw}
                disabled={drawDisabled}
                icon={<Icon name="dice" />}
                className="text-white"
                style={{
                  flex: 1,
                  height: 50,
                  borderRadius: 16,
                  background: '#2f45d6',
                  fontSize: 14.5,
                  fontWeight: 600,
                  letterSpacing: '.04em',
                  gap: 9,
                }}
              >
                开始抽取
              </GlassButton>
              <GlassButton
                size="lg"
                tint={0.22}
                onClick={resetRound}
                disabled={rolling}
                icon={<Icon name="reset" />}
                style={{
                  flex: '0 0 auto',
                  height: 50,
                  borderRadius: 16,
                  padding: '0 16px',
                  fontSize: 14.5,
                  fontWeight: 600,
                  letterSpacing: '.04em',
                  gap: 9,
                }}
              >
                重置本轮
              </GlassButton>
            </div>
            <p className={'hint' + (hint.err ? ' err' : '')}>
              <span>{hint.msg}</span>
              {hint.refill ? (
                <MiniBtn
                  style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
                  onClick={() => {
                    const r = inRangeList()
                    restoreIds(r.arr, r.arr.length ? '已放回 ' + r.arr.length + ' 个学号' : '')
                  }}
                >
                  重置候选池
                </MiniBtn>
              ) : null}
            </p>
            <ScratchZone
              range={() => {
                let a = parseInt(cfg.s, 10)
                let b = parseInt(cfg.e, 10)
                if (!isFinite(a) || !isFinite(b)) {
                  a = 1
                  b = 50
                }
                if (a > b) {
                  const t = a
                  a = b
                  b = t
                }
                return { min: Math.max(1, a), max: Math.max(1, b) }
              }}
            />
          </GlassCard>
          </div>

          {/* ===== 舞台 ===== */}
          <div className="glass-wrap">
          <div className="card-glow card-glow-b" aria-hidden="true" />
          <GlassCard className="stage" tint={cardTint} blur={cardBlur}>
            <div className="stage-head">
              <span className="t">
                <Icon name="layers" />
                <span>抽取结果</span>
              </span>
              <div className="stage-tools">
                <MiniBtn icon="layers" aria-pressed={accOn} label="累计展示" title="连续抽取时累加展示" onClick={toggleAcc}>
                  {accOn ? '累计中' : '累计'}
                </MiniBtn>
                <MiniBtn icon="copy" onClick={copyResult} disabled={!picks.length} label="复制结果">
                  复制结果
                </MiniBtn>
              </div>
            </div>

            <GlassCard className="screen" tint={0.24} blur={14} ref={screenRef as never}>
              {renderScreen()}
            </GlassCard>
            <div className="result-meta" style={{ display: showResult ? 'flex' : 'none' }}>
              <span>{metaCount}</span>
              <i />
              <span>第 {cur.history.length || 1} 次抽取</span>
            </div>

            <div className="stage-actions">
              <MiniBtn icon="undo" onClick={undoLast} disabled={!cur.undo.length}>
                撤销本轮
              </MiniBtn>
              <MiniBtn icon="redo" onClick={redoLast} disabled={!cur.redo.length}>
                重做
              </MiniBtn>
              <MiniBtn icon="reset" onClick={() => restoreIds(cur.lastPicks.slice(), '已放回本轮')} disabled={!backable}>
                放回本轮
              </MiniBtn>
            </div>

            <div className="history">
              <h3>
                <Icon name="clock" />
                <span>历史记录</span>
                <MiniBtn
                  className="gb-hist"
                  style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
                  disabled={!cur.history.length}
                  confirm={isArmed('clear')}
                  onClick={() => {
                    if (!cur.history.length) return
                    armConfirm('clear', () => {
                      patchCur((s) => ({ ...s, history: [], lastAt: Date.now() }))
                      flash('已清空历史记录')
                    })
                  }}
                >
                  {isArmed('clear') ? '确认清空' : '清空'}
                </MiniBtn>
                <MiniBtn
                  className="gb-hist"
                  style={{ height: 24, padding: '0 9px', fontSize: 10.5, borderRadius: 9 }}
                  disabled={!cur.history.length}
                  onClick={exportCSV}
                >
                  导出
                </MiniBtn>
              </h3>
              <ul>
                {!cur.history.length ? (
                  <li className="empty">还没有抽取记录</li>
                ) : (
                  historyRows.map(({ date, item, index }) => (
                    <li key={index}>
                      {date ? <div className="h-date">{date}</div> : null}
                      <GlassButton
                        size="sm"
                        tint={0.16}
                        className="h-main"
                        onClick={() => setExpanded(expanded === index ? null : index)}
                        style={{
                          width: '100%',
                          height: 30,
                          borderRadius: 10,
                          padding: '0 10px',
                          fontSize: 11.5,
                          fontWeight: 500,
                          justifyContent: 'space-between',
                        }}
                      >
                        <span className="h-ids">
                          {item.ids.length > 4
                            ? item.ids.slice(0, 4).join('、') + ' 等 ' + item.ids.length + ' 人'
                            : item.ids.join('、')}
                        </span>
                        <span className="h-pool">{item.pool ? '候选 ' + item.pool : ''}</span>
                        <span className="h-time">{item.time}</span>
                      </GlassButton>
                      <div className="h-full" hidden={expanded !== index} style={expanded === index ? { display: 'flex' } : undefined}>
                        <span>{item.ids.join('、')}</span>
                        <MiniBtn square icon="copy" label="复制这一条" onClick={() => copyText(item.ids.join('、'))} />
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </GlassCard>
          </div>
        </div>
      </div>

      <div className="modal" hidden={!modalOpen} aria-hidden={!modalOpen}>
        <div className="modal-mask" onClick={() => setModalOpen(false)} />
        <div className="gb-modal-wrap">
        <div className="modal-glow" aria-hidden="true" />
        <GlassCard className="gb-modal" tint={0.3} blur={22}>
          <div className="modal-head">
            <span className="t">已抽走的学号</span>
            <MiniBtn square icon="x" label="关闭" onClick={() => setModalOpen(false)} />
          </div>
          <div className="rm-list">
            {!removedList.arr.length ? (
              <p className="rm-empty">还没有抽走的学号</p>
            ) : (
              removedList.arr.map((n) => (
                <GlassButton
                  key={n}
                  size="sm"
                  tint={0.16}
                  aria-label={'放回 ' + L.padNum(n, removedList.pad)}
                  onClick={() => restoreIds([n])}
                  className="rm-chip"
                  style={{ height: 30, borderRadius: 10, padding: '0 9px', fontSize: 12, gap: 5, flex: '0 0 auto' }}
                >
                  <span>{L.padNum(n, removedList.pad)}</span>
                  <Icon name="reset" />
                </GlassButton>
              ))
            )}
          </div>
          <div className="modal-actions">
            <GlassButton
              size="md"
              tint={0.22}
              onClick={undoLast}
              disabled={!backable}
              style={{ flex: 1, height: 44, borderRadius: 14, fontSize: 13.5 }}
            >
              撤销上一轮
            </GlassButton>
            <GlassButton
              size="md"
              tint={0.22}
              disabled={!removedList.arr.length}
              onClick={() => {
                const r = inRangeList()
                restoreIds(r.arr, r.arr.length ? '已放回 ' + r.arr.length + ' 个学号' : '')
              }}
              style={{ flex: 1, height: 44, borderRadius: 14, fontSize: 13.5 }}
            >
              全部放回
            </GlassButton>
          </div>
        </GlassCard>
        </div>
      </div>

      <div className={'flash' + (flashState ? ' show' : '')}>
        <Icon name="check" />
        <span>{flashState ? flashState.msg : '已复制'}</span>
      </div>
    </>
  )
}