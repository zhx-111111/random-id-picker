import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { ClickSpark } from './components/bits/ClickSpark'
import { TiltedCard, type TiltedCardRotationApi } from './components/bits/TiltedCard'
import { PresentOverlay } from './components/app/PresentOverlay'
import { RemovedModal } from './components/app/RemovedModal'
import { SettingsPanel } from './components/app/SettingsPanel'
import { StagePanel } from './components/app/StagePanel'
import { BADGE_GLASS, detectFlags, readTheme, THEME_ITEMS, type Hint, type ScratchEntry } from './components/app/shared'
import { Icon } from './components/app/ui'
import { useDraw } from './components/app/useDraw'
import { usePointerFx } from './components/app/usePointerFx'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { GlassToaster, toast } from './components/liquid-glass/glass-toast'
import { Sprite } from './components/Sprite'
import { createGalaxy, type Galaxy } from './legacy/galaxy'
import { handwritingBridge, type HandwritingBridge } from './legacy/handwriting'
import * as L from './legacy/logic'

/* ================= 主组件 ================= */
export default function App() {
  const flags = useMemo(() => detectFlags(), [])
  const [store, setStore] = useState<L.Store>(() => L.loadStore())
  const [theme, setTheme] = useState<L.ThemeName>(readTheme)
  const [hintOverride, setHintOverride] = useState<Hint | null>(null)
  const [formMode, setFormMode] = useState<'new' | 'rename' | null>(null)
  const [formName, setFormName] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [present, setPresent] = useState(false)
  const [badgeMenuOpen, setBadgeMenuOpen] = useState(false)
  const [rotX, setRotX] = useState(0)
  const [rotY, setRotY] = useState(0)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const galaxyRef = useRef<Galaxy | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const armTimer = useRef<number | undefined>(undefined)
  const badgeTimer = useRef<number | null>(null)
  const rotationApi = useRef<TiltedCardRotationApi | null>(null)
  /* 手写区：写过的有效数字全部累积生效（左半排除 / 右半指定，按写入顺序排队） */
  const scratchRef = useRef<ScratchEntry[]>([])
  const scratchSeq = useRef(0)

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

  /* ===== 抽取结果落库（动画结束由 useDraw 回调） ===== */
  const commitDraw = useCallback((result: number[], n: number, pad: number, poolLen: number) => {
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
  }, [])

  usePointerFx(!flags.reduce)

  const { rolling, rollText, drawSeq, draw, cancel: cancelDraw, bumpSeq } = useDraw({
    st,
    cfg,
    reduceMotion: flags.reduce,
    galaxyRef,
    scratchRef,
    setHintOverride,
    onCommit: commitDraw,
  })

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

  /* ===== 滚动揭示：卡片进视口浮现（减弱动态效果时 CSS 侧保持可见） ===== */
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.layout > *'))
    if (!els.length) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add('revealed')
            io.unobserve(en.target)
          }
        }
      },
      { threshold: 0.12 },
    )
    els.forEach((el) => {
      el.classList.add('reveal')
      io.observe(el)
    })
    return () => io.disconnect()
  }, [])

  /* ===== 手写区事件 ===== */
  useEffect(() => {
    ;(window as unknown as { WXZHandwriting?: HandwritingBridge }).WXZHandwriting = handwritingBridge
    window.dispatchEvent(new Event('wxz-handwriting-ready'))
    const onScratch = (event: Event) => {
      const detail = (event as CustomEvent<{ mode: 'exclude' | 'specify'; value: number }>).detail
      if (!detail) return
      const value = Math.trunc(detail.value)
      if (!isFinite(value)) return
      /* 同一模式同一个数字只算一次，其余按写入顺序排队 */
      const list = scratchRef.current.filter((e) => !(e.mode === detail.mode && e.value === value))
      list.push({ mode: detail.mode, value, seq: ++scratchSeq.current })
      scratchRef.current = list.slice(-40)
    }
    window.addEventListener('rollcall:scratch', onScratch as EventListener)
    return () => {
      window.removeEventListener('rollcall:scratch', onScratch as EventListener)
    }
  }, [])

  /* ===== 二次确认的定时器：卸载时清掉 ===== */
  useEffect(
    () => () => {
      window.clearTimeout(armTimer.current)
    },
    [],
  )

  /* ===== 操作 ===== */
  /* 轻量确认走套件 toast：玻璃通知条从顶角滑入，页面朝它微微倾斜 */
  const flash = useCallback((msg: string) => {
    toast({ title: msg, duration: 1900 })
  }, [])

  const patchCur = useCallback(
    (fn: (s: L.RollSet) => L.RollSet) => setStore((prev) => L.patchSet(prev, prev.active, fn)),
    [],
  )

  const setCfg = (patch: Partial<L.Cfg>) => {
    setHintOverride(null)
    patchCur((s) => ({ ...s, cfg: { ...s.cfg, ...patch }, lastAt: Date.now() }))
  }

  /* ===== 全屏投影 ===== */
  const togglePresent = useCallback(() => setPresent((prev) => !prev), [])

  useEffect(() => {
    document.documentElement.classList.toggle('presenting', present)
    if (present) {
      document.documentElement.requestFullscreen?.()?.catch(() => {})
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.()?.catch(() => {})
    }
  }, [present])

  /* 浏览器原生方式退出全屏（Esc / 系统手势）→ 同步退出投影模式 */
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setPresent(false)
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  /* ===== 开始抽取时自动滚到结果区 =====
     只在结果区没有完整落在视口内时滚动（窄屏上下堆叠的场景），
     宽屏两栏布局本来就能看到结果，不打扰；投影模式下有独立布局，跳过。 */
  useEffect(() => {
    if (!rolling || present) return
    const el = stageRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top >= 0 && r.bottom <= window.innerHeight) return
    el.scrollIntoView({
      behavior: flags.reduce ? 'auto' : 'smooth',
      block: 'center',
      inline: 'nearest',
    })
  }, [rolling, present, flags.reduce])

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
        if (present) setPresent(false)
        return
      }
      const t = e.target as HTMLElement | null
      const typing = !!(
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.tagName === 'BUTTON' ||
          t.isContentEditable)
      )
      if ((e.key === 'f' || e.key === 'F') && !typing && !modalOpen && !formMode) {
        e.preventDefault()
        togglePresent()
        return
      }
      if (e.key !== ' ' && e.code !== 'Space') return
      if (typing) return
      e.preventDefault()
      draw()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modalOpen, formMode, present, togglePresent, draw])

  useEffect(() => {
    // 弹窗内容被清空（放回全部/撤销）时自动收起，属于状态同步，非级联渲染
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (modalOpen && cur.removed.length === 0) setModalOpen(false)
  }, [modalOpen, cur.removed.length])

  const undoLast = () => {
    if (!cur.undo.length) return
    patchCur((s) => {
      const redo = [...s.redo, L.snapshotOf(s)]
      if (redo.length > L.MAX_UNDO) redo.shift()
      const prevSnap = s.undo[s.undo.length - 1]
      return { ...s, ...prevSnap, undo: s.undo.slice(0, -1), redo, lastAt: Date.now() }
    })
    bumpSeq()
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
    bumpSeq()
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

  const refillPool = () => {
    const r = inRangeList()
    restoreIds(r.arr, r.arr.length ? '已放回 ' + r.arr.length + ' 个学号' : '')
  }

  /* 设置区的持续提示走套件 toast：错误常驻直到状态改变，带「重置候选池」动作。
     refillPool 每渲染重建，经 ref 中转保持 toast 依赖稳定 */
  const refillPoolRef = useRef<() => void>(null)
  useEffect(() => {
    refillPoolRef.current = refillPool
  })
  useEffect(() => {
    if (!hint.msg) return
    toast({
      id: 'pool-hint',
      title: hint.err ? '需要处理' : '提示',
      description: hint.msg,
      type: hint.err ? 'error' : 'default',
      duration: hint.refill ? Infinity : 4200,
      action: hint.refill
        ? { label: '重置候选池', onAction: () => refillPoolRef.current?.() }
        : undefined,
    })
  }, [hint.msg, hint.err, hint.refill])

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

  /* ===== 二次确认（armed 只存 key，过期由 armTimer 清理，避免渲染期读时钟） ===== */
  const isArmed = (key: string) => armed === key

  const armConfirm = (key: string, fn: () => void) => {
    if (isArmed(key)) {
      setArmed(null)
      fn()
      return
    }
    setArmed(key)
    window.clearTimeout(armTimer.current)
    armTimer.current = window.setTimeout(() => setArmed((a) => (a === key ? null : a)), 3600)
  }

  /* ===== 抽取集管理 ===== */
  const activate = (id: string) => {
    setStore((prev) => ({ ...prev, active: id }))
    cancelDraw()
    setHintOverride(null)
  }

  const openSetForm = (mode: 'new' | 'rename') => {
    setFormMode(mode)
    setFormName(mode === 'rename' ? cur.name : '')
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
      const m = t.match(/^(\d+)[-~—–－](\d+)$/)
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
  const picks = cur.lastPicks
  const backable = picks.length > 0 && picks.some((n) => cur.removed.indexOf(n) >= 0)
  const drawDisabled = rolling || !!st.error || st.pool.length === 0

  const tone = L.TONE[theme]
  const cardTint = tone === 'dark' ? 0.06 : 0.42
  const cardBlur = tone === 'dark' ? 8 : 12
  /* 徽章要能看穿下层：罩色与磨砂远低于卡片，折射交给 BADGE_GLASS */
  const badgeTint = 0
  const badgeBlur = 0

  useEffect(
    () => () => {
      if (badgeTimer.current != null) window.clearTimeout(badgeTimer.current)
    },
    [],
  )

  const clearBadgeTimer = () => {
    if (badgeTimer.current != null) {
      window.clearTimeout(badgeTimer.current)
      badgeTimer.current = null
    }
  }

  const applyCardRotation = (x: number, y: number) => {
    setRotX(x)
    setRotY(y)
    rotationApi.current?.setRotation(x, y)
  }

  const badgePressStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    clearBadgeTimer()
    badgeTimer.current = window.setTimeout(() => {
      const current = rotationApi.current?.getRotation() ?? { x: 0, y: 0 }
      setRotX(current.x)
      setRotY(current.y)
      setBadgeMenuOpen(true)
    }, 400)
  }

  const showResult = picks.length > 0 && !rolling
  const metaCount =
    accOn && cur.session.length
      ? '累计 ' + cur.session.reduce((n, g) => n + g.picks.length, 0) + ' 人 · 本轮 ' + picks.length + ' 人'
      : '共 ' + picks.length + ' 人'
  const presentMeta =
    cur.name +
    ' · ' +
    (showResult
      ? metaCount + ' · 第 ' + (cur.history.length || 1) + ' 次抽取'
      : '按「下一轮」或空格开始抽取')

  const app = (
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

      <GlassCard
        className="badge badge-float"
        tint={badgeTint}
        blur={badgeBlur}
        live={flags.smoothMotion}
        optics={BADGE_GLASS}
        role="button"
        aria-label="长按调整设置卡角度"
        style={{ opacity: 1, touchAction: 'manipulation', WebkitUserSelect: 'none', userSelect: 'none' }}
        onPointerDown={badgePressStart}
        onPointerUp={clearBadgeTimer}
        onPointerCancel={clearBadgeTimer}
        onPointerLeave={clearBadgeTimer}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Icon name="logo" />
        <span>随机学号抽取</span>
      </GlassCard>

      {badgeMenuOpen && (
        <>
          <div className="badge-menu-backdrop" aria-hidden="true" onPointerDown={() => setBadgeMenuOpen(false)} />
          <GlassCard className="badge-angle-card" tint={tone === 'dark' ? 0.14 : 0.24} blur={10} live={flags.smoothMotion}>
            <div className="badge-angle-head">
              <span>卡片角度</span>
              <button type="button" className="badge-angle-close" aria-label="关闭角度面板" onClick={() => setBadgeMenuOpen(false)}>
                ×
              </button>
            </div>

            <label className="angle-row">
              <span>左右旋转</span>
              <output>{Math.round(rotY)}°</output>
              <input
                type="range"
                min="-360"
                max="360"
                step="1"
                value={rotY}
                aria-label="设置卡左右旋转角度"
                onChange={(e) => applyCardRotation(rotX, Number(e.target.value))}
              />
            </label>

            <label className="angle-row">
              <span>上下旋转</span>
              <output>{Math.round(rotX)}°</output>
              <input
                type="range"
                min="-360"
                max="360"
                step="1"
                value={rotX}
                aria-label="设置卡上下旋转角度"
                onChange={(e) => applyCardRotation(Number(e.target.value), rotY)}
              />
            </label>

            <div className="badge-angle-actions">
              <GlassButton size="sm" tint={0.22} onClick={() => applyCardRotation(0, 0)}>
                回正
              </GlassButton>
              <GlassButton
                size="sm"
                material="tinted"
                tint={0.5}
                style={{ background: '#2f45d6', color: '#fff' }}
                onClick={() => setBadgeMenuOpen(false)}
              >
                完成
              </GlassButton>
            </div>
          </GlassCard>
        </>
      )}

      <div className="wrap">
        <header className="hero">
          <div className="hero-top">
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
          <h1>
            {'随机学号抽取器'.split('').map((ch, i) => (
              <span className="ch" key={i}>
                {ch}
              </span>
            ))}
          </h1>
          <p>设定学号区间与排除名单，单个或批量抽取，每个人概率完全相同。</p>
        </header>

        <div className="layout">
          <TiltedCard
            disabled={flags.reduce}
            controlledRotation
            rotationApi={rotationApi}
            back={<div className="lg-skin tilt-card-back" aria-hidden="true" />}
          >
          <SettingsPanel
            cur={cur}
            ordered={ordered}
            cfg={cfg}
            st={st}
            exNums={exNums}
            setInfo={setInfo}
            cardTint={cardTint}
            cardBlur={cardBlur}
            rolling={rolling}
            drawDisabled={drawDisabled}
            formMode={formMode}
            formName={formName}
            armedDel={isArmed('del')}
            onActivate={activate}
            onOpenSetForm={openSetForm}
            onCloseSetForm={() => setFormMode(null)}
            onFormNameChange={setFormName}
            onSubmitSetForm={submitSetForm}
            onCreateTemp={() => createSet(true)}
            onDeleteSet={() => armConfirm('del', deleteSet)}
            onSetCfg={setCfg}
            onDraw={draw}
            onResetRound={resetRound}
            onOpenRemoved={() => setModalOpen(true)}
            onRemoveExcluded={removeExcludedNum}
          />
          </TiltedCard>

          <TiltedCard disabled={flags.reduce}>
          <StagePanel
            cur={cur}
            stageRef={stageRef}
            picks={picks}
            accOn={accOn}
            rolling={rolling}
            rollText={rollText}
            drawSeq={drawSeq}
            showResult={showResult}
            metaCount={metaCount}
            cardTint={cardTint}
            cardBlur={cardBlur}
            backable={backable}
            armedClear={isArmed('clear')}
            onToggleAcc={toggleAcc}
            onCopyResult={copyResult}
            onCopyText={copyText}
            onUndo={undoLast}
            onRedo={redoLast}
            onRestoreRound={() => restoreIds(cur.lastPicks.slice(), '已放回本轮')}
            onClearHistory={() => {
              if (!cur.history.length) return
              armConfirm('clear', () => {
                patchCur((s) => ({ ...s, history: [], lastAt: Date.now() }))
                flash('已清空历史记录')
              })
            }}
            onExport={exportCSV}
            onPresent={() => setPresent(true)}
          />
          </TiltedCard>
        </div>
      </div>

      <RemovedModal
        open={modalOpen}
        removedList={removedList}
        backable={backable}
        onClose={() => setModalOpen(false)}
        onRestoreOne={(n) => restoreIds([n])}
        onRestoreAll={refillPool}
        onUndo={undoLast}
      />

      {present ? (
        <PresentOverlay
          picks={picks}
          pad={cur.lastPad || 0}
          accOn={accOn}
          session={cur.session}
          rolling={rolling}
          rollText={rollText}
          drawSeq={drawSeq}
          drawDisabled={!!st.error || st.pool.length === 0}
          metaText={presentMeta}
          onNext={draw}
          onExit={() => setPresent(false)}
        />
      ) : null}

      <GlassToaster side="top" align="end" labels={{ less: '收起', clear: '全部关闭' }} />
    </>
  )

  /* 点击火花：全局交互反馈；减弱动态效果时不包这层 */
  return flags.reduce ? app : <ClickSpark>{app}</ClickSpark>
}
