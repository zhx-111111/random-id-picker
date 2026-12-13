/* 指针驱动的交互动效：磁吸按钮 / 卡片跟随光斑 / 背景视差。
   纯 rAF + lerp，无新依赖；「减弱动态效果」或触屏设备整体跳过。 */
import { useEffect } from 'react'

export function usePointerFx(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    if (window.matchMedia('(pointer: coarse)').matches) return

    const aurora = document.querySelector<HTMLElement>('.aurora')
    const vignette = document.querySelector<HTMLElement>('.bg-vignette')
    const magnets = Array.from(document.querySelectorAll<HTMLElement>('[data-magnetic]'))
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.card, .stage'))

    const state = new Map<HTMLElement, { x: number; y: number; tx: number; ty: number }>()
    magnets.forEach((el) => state.set(el, { x: 0, y: 0, tx: 0, ty: 0 }))

    let mx = 0
    let my = 0
    let px = 0
    let py = 0
    let raf = 0

    const tick = () => {
      raf = 0
      let alive = false

      px += (mx - px) * 0.06
      py += (my - py) * 0.06
      if (Math.abs(mx - px) > 0.001 || Math.abs(my - py) > 0.001) alive = true
      if (aurora) aurora.style.transform = `translate3d(${(px * 14).toFixed(2)}px, ${(py * 8).toFixed(2)}px, 0)`
      if (vignette) vignette.style.transform = `translate3d(${(px * -8).toFixed(2)}px, ${(py * -5).toFixed(2)}px, 0)`

      for (const el of magnets) {
        const s = state.get(el)
        if (!s) continue
        s.x += (s.tx - s.x) * 0.18
        s.y += (s.ty - s.y) * 0.18
        if (Math.abs(s.tx - s.x) > 0.1 || Math.abs(s.ty - s.y) > 0.1) alive = true
        el.style.transform = s.x || s.y ? `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0)` : ''
      }
      if (alive) raf = requestAnimationFrame(tick)
    }
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }

    const onMove = (e: MouseEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1
      my = (e.clientY / window.innerHeight) * 2 - 1
      for (const el of magnets) {
        const s = state.get(el)
        if (!s) continue
        const r = el.getBoundingClientRect()
        const dx = e.clientX - (r.left + r.width / 2)
        const dy = e.clientY - (r.top + r.height / 2)
        const range = Math.max(r.width, r.height) / 2 + 70
        if (Math.hypot(dx, dy) < range) {
          s.tx = Math.max(-9, Math.min(9, dx * 0.22))
          s.ty = Math.max(-7, Math.min(7, dy * 0.22))
        } else {
          s.tx = 0
          s.ty = 0
        }
      }
      kick()
    }

    const cardPairs: [HTMLElement, (e: MouseEvent) => void][] = cards.map((el) => [
      el,
      (e: MouseEvent) => {
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', e.clientX - r.left + 'px')
        el.style.setProperty('--my', e.clientY - r.top + 'px')
      },
    ])
    cardPairs.forEach(([el, fn]) => el.addEventListener('mousemove', fn))
    window.addEventListener('mousemove', onMove, { passive: true })
    kick()

    return () => {
      window.removeEventListener('mousemove', onMove)
      cardPairs.forEach(([el, fn]) => el.removeEventListener('mousemove', fn))
      cancelAnimationFrame(raf)
      magnets.forEach((el) => {
        el.style.transform = ''
      })
      if (aurora) aurora.style.transform = ''
      if (vignette) vignette.style.transform = ''
    }
  }, [enabled])
}
