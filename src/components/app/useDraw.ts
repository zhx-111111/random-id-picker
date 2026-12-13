/* 抽取动画 hook：滚动数字（rAF + rollText）→ finish 提交，从 App.tsx 拆出。
   状态提交通过 onCommit 交回 App（store 形状与持久化不归动画层管），
   DOM 副作用（body.drawing / galaxy 启停）收敛在 start/stop 两处。 */
import { useCallback, useEffect, useRef, useState } from 'react'

import * as L from '../../legacy/logic'
import type { Galaxy } from '../../legacy/galaxy'
import type { Hint } from './shared'

export type UseDrawArgs = {
  st: L.RollState
  cfg: L.Cfg
  reduceMotion: boolean
  galaxyRef: { current: Galaxy | null }
  /* 手写区注入的悄悄排除 / 指定抽中 */
  hiddenRef: { current: Set<number> }
  forcedRef: { current: number | null }
  setHintOverride: (h: Hint | null) => void
  onCommit: (result: number[], n: number, pad: number, poolLen: number) => void
}

export function useDraw(args: UseDrawArgs) {
  const [rolling, setRolling] = useState(false)
  const [rollText, setRollText] = useState<string[]>([])
  const [drawSeq, setDrawSeq] = useState(0)
  const rafRef = useRef(0)

  /* draw/rAF 回调读最新 args：在 effect 里同步（不在渲染期写 ref），保住 draw 的稳定引用 */
  const argsRef = useRef(args)
  useEffect(() => {
    argsRef.current = args
  })
  /* rolling 的同步镜像：只在事件/rAF 回调里读写，用于 draw 的重入保护 */
  const rollingRef = useRef(false)

  const stop = useCallback((galaxyEnd: boolean) => {
    cancelAnimationFrame(rafRef.current)
    rollingRef.current = false
    setRolling(false)
    document.body.classList.remove('drawing')
    if (galaxyEnd) argsRef.current.galaxyRef.current?.end()
  }, [])

  /* 切换抽取集等场景：中止动画且不提交（原版只 setRolling(false)，
     rAF 仍会跑完并把结果写进切换后的集合，这里真正取消掉） */
  const cancel = useCallback(() => {
    setRollText([])
    stop(true)
  }, [stop])

  const draw = useCallback(() => {
    const { st, cfg, reduceMotion, galaxyRef, hiddenRef, forcedRef, setHintOverride, onCommit } = argsRef.current
    if (rollingRef.current) return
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

    rollingRef.current = true
    setRolling(true)
    document.body.classList.add('drawing')
    galaxyRef.current?.start()

    const duration = reduceMotion ? 900 : 3400
    const t0 = performance.now()
    let last = 0

    const finish = () => {
      stop(true)
      setHintOverride(null)
      onCommit(result, n, pad, poolLen)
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
  }, [stop])

  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  /* 撤销/重做后重放结果动画 */
  const bumpSeq = useCallback(() => setDrawSeq((v) => v + 1), [])

  return { rolling, rollText, drawSeq, draw, cancel, bumpSeq }
}
