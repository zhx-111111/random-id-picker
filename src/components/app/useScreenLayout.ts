/* 结果卡片自适应布局：测量容器 → 算芯片行列/字号（从 App.tsx 拆出）。
   顺带修复原版 resize 后不重排的问题：原来只 bump 一个不在依赖里的 sizeTick，
   layout effect 根本不会重跑；这里直接监听 resize 重算。 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import * as L from '../../legacy/logic'

export type ScreenLayoutDeps = {
  picks: number[]
  lastPad: number
  session: L.Round[]
  accOn: boolean
  rolling: boolean
  drawSeq: number
}

export function useScreenLayout({ picks, lastPad, session, accOn, rolling, drawSeq }: ScreenLayoutDeps) {
  const screenRef = useRef<HTMLDivElement>(null)
  const [bigFs, setBigFs] = useState(0)

  const relayout = useCallback(() => {
    const el = screenRef.current
    if (!el) return
    L.clearLayout(el)
    if (rolling || !picks.length) return
    if (accOn && session.length) return
    const pad = lastPad || 0
    const len = pad
      ? Math.max(pad, 1)
      : Math.max(String(picks[0]).length, String(picks[picks.length - 1]).length)
    if (picks.length === 1) {
      setBigFs(L.bigNumberSize(len, el))
      return
    }
    L.applyChipLayout(el, picks.length, Math.max(len, 2))
  }, [picks, lastPad, session, accOn, rolling])

  useLayoutEffect(relayout, [relayout, drawSeq])

  useEffect(() => {
    let t = 0
    const onResize = () => {
      window.clearTimeout(t)
      t = window.setTimeout(relayout, 140)
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', onResize)
    }
  }, [relayout])

  return { screenRef, bigFs }
}
