/* App 内部共享的类型、常量与工具（与组件分离，保证 fast-refresh 生效） */
import type React from 'react'

import { GlassCard, type GlassCardProps } from '../liquid-glass/glass-card'
import * as L from '../../legacy/logic'

export type Hint = { msg: string; err: boolean; refill: boolean }

/* React 19 里 ref 是普通 prop，vendored GlassCard 的类型没声明它（组件本身把
   rest 原样铺到 div 上，运行时可用）。这里补一个带 ref 的类型别名，不改 vendored 源码。 */
export const GlassCardWithRef = GlassCard as (
  props: GlassCardProps & { ref?: React.Ref<HTMLDivElement> },
) => React.ReactElement

export function readTheme(): L.ThemeName {
  let t = 'deep'
  try {
    t = localStorage.getItem(L.THEME_KEY) || 'deep'
  } catch {
    /* ignore */
  }
  return (['deep', 'dawn', 'mint', 'dusk'].indexOf(t) >= 0 ? t : 'deep') as L.ThemeName
}

export function detectFlags() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const nav = navigator as unknown as { hardwareConcurrency?: number; deviceMemory?: number }
  const lowPower =
    window.innerWidth < 700 || (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory && nav.deviceMemory <= 4)
  const smoothMotion =
    !lowPower && window.innerWidth >= 1024 && (nav.hardwareConcurrency || 0) >= 8 && (!nav.deviceMemory || nav.deviceMemory >= 8)
  return { reduce: !!reduce, lowPower: !!lowPower, smoothMotion: !!smoothMotion }
}

/* 小尺寸玻璃的折射参数：卡片内部背景是平的，靠 bezel + 边缘高光把玻璃感做出来 */
export const SMALL_GLASS = {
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

export const THEME_ITEMS: { name: L.ThemeName; icon: string; label: string; title: string }[] = [
  { name: 'deep', icon: 'moon', label: '深空背景', title: '深空' },
  { name: 'dawn', icon: 'sun', label: '晨光浅色背景', title: '晨光' },
  { name: 'mint', icon: 'leaf', label: '薄荷浅色背景', title: '薄荷' },
  { name: 'dusk', icon: 'flame', label: '暮霞背景', title: '暮霞' },
]
