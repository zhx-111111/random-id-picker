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

/* 手写区一次书写：mode 决定语义，seq 记录先后 */
export type ScratchEntry = { mode: 'exclude' | 'specify'; value: number; seq: number }

export function readTheme(): L.ThemeName {
  let t = 'dawn'
  try {
    t = localStorage.getItem(L.THEME_KEY) || 'dawn'
  } catch {
    /* ignore */
  }
  return (['deep', 'dawn', 'mint', 'dusk'].indexOf(t) >= 0 ? t : 'dawn') as L.ThemeName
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

/* 悬浮徽章的通透玻璃：罩色与磨砂都降到最低，靠 bezel 放大 + 色散
   让徽章下层的标题和极光真的被"看穿"并折射变形 */
export const BADGE_GLASS = {
  bendMode: 'bezel' as const,
  rimShine: 1,
  bevel: 1.35,
  zoom: 1.16,
  refraction: 2.4,
  dispersion: 0.9,
  inner: 0.4,
  reflection: 0.5,
  caustic: 0.45,
  rim: 1,
  light: 1.1,
  saturation: 1.8,
  mirror: 1,
  borderColor: '#ffffff',
  borderAlpha: 0.3,
  borderWidth: 0.9,
  outlineColor: '#000000',
  outlineAlpha: 0.16,
  outlineWidth: 0.8,
}

export const THEME_ITEMS: { name: L.ThemeName; icon: string; label: string; title: string }[] = [
  { name: 'deep', icon: 'moon', label: '深空背景', title: '深空' },
  { name: 'dawn', icon: 'sun', label: '晨光浅色背景', title: '晨光' },
  { name: 'mint', icon: 'leaf', label: '薄荷浅色背景', title: '薄荷' },
  { name: 'dusk', icon: 'flame', label: '暮霞背景', title: '暮霞' },
]
