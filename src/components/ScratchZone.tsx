import { useEffect, useRef } from 'react'

/**
 * 对应原版 custom.js：开始抽取按钮下方那块看不见的手写区。
 * 左半块写数字 → 从候选池里悄悄排除；右半块写数字 → 下一次抽取指定该号。
 * canvas 的 opacity 只有 0.01，和原版一致（肉眼几乎看不见，只用来落笔识别）。
 */

type Mode = 'exclude' | 'specify'

type PadApi = { resize: () => void }

type WXZ = {
  analyze?: (payload: {
    strokes: number[][][]
    width: number
    height: number
    strokeWidth: number
  }) => Promise<{ text: string } | null | undefined>
  warmup?: () => void
}

declare global {
  interface Window {
    WXZHandwriting?: WXZ
  }
}

function buildPad(canvas: HTMLCanvasElement, mode: Mode, range: () => { min: number; max: number }): PadApi {
  const ctx = canvas.getContext('2d')!
  const zone = canvas.parentNode as HTMLElement | null
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1))
  let strokes: number[][][] = []
  let current: number[][] | null = null
  let drawing = false
  let timer = 0
  let rect: DOMRect | null = null
  let strokeW = 3

  const paintStyle = () => {
    const zone = canvas.parentNode as HTMLElement | null
    const color = zone ? getComputedStyle(zone).getPropertyValue('--scratch-ink').trim() : ''
    ctx.strokeStyle = color || 'rgba(232,242,255,1)'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }

  const resize = () => {
    const r = canvas.getBoundingClientRect()
    if (r.width < 8 || r.height < 8) return
    rect = r
    canvas.width = Math.round(r.width * dpr)
    canvas.height = Math.round(r.height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    strokeW = Math.max(2, Math.min(7, r.height * 0.024))
    ctx.lineWidth = strokeW
    paintStyle()
  }

  const local = (event: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: event.clientX - r.left, y: event.clientY - r.top }
  }

  const schedule = () => {
    if (timer) clearTimeout(timer)
    timer = window.setTimeout(finish, 780)
  }

  const clearNow = () => {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineWidth = strokeW
    paintStyle()
  }

  const apply = (payload: { strokes: number[][][]; width: number; height: number; strokeWidth: number }) => {
    let tries = 0
    const run = () => {
      const api = window.WXZHandwriting
      if (api && typeof api.analyze === 'function') {
        Promise.resolve(api.analyze(payload)).then(
          (result) => {
            if (!result) return
            const text = String(result.text || '').trim()
            const digits = text.replace(/\D/g, '')
            if (!digits) return
            const value = parseInt(digits.slice(0, 3), 10)
            const rg = range()
            if (!isFinite(value) || value < rg.min || value > rg.max) return
            window.dispatchEvent(new CustomEvent('rollcall:scratch', { detail: { mode, value } }))
          },
          () => {
            /* ignore */
          },
        )
        return
      }
      if (tries++ < 25) window.setTimeout(run, 100)
    }
    run()
  }

  const finish = () => {
    timer = 0
    if (!strokes.length) return
    const payload = {
      strokes: strokes.slice(),
      width: Math.max(1, rect ? rect.width : canvas.getBoundingClientRect().width),
      height: Math.max(1, rect ? rect.height : canvas.getBoundingClientRect().height),
      strokeWidth: strokeW,
    }
    strokes = []
    current = null
    drawing = false
    canvas.style.transition = 'opacity .22s ease'
    canvas.style.opacity = '0'
    window.setTimeout(() => {
      clearNow()
      canvas.style.opacity = ''
    }, 160)
    apply(payload)
  }

  const ownsEvent = (event: PointerEvent) => event.target === canvas

  const onDown = (event: PointerEvent) => {
    if (!ownsEvent(event)) return
    if (event.button !== undefined && event.button !== 0 && event.pointerType !== 'touch') return
    event.preventDefault()
    if (window.WXZHandwriting && window.WXZHandwriting.warmup) {
      try {
        window.WXZHandwriting.warmup()
      } catch {
        /* ignore */
      }
    }
    drawing = true
    current = [[event.clientX, event.clientY]]
    strokes.push(current)
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
    const p = local(event)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.01, p.y + 0.01)
    ctx.stroke()
    schedule()
  }

  const onMove = (event: PointerEvent) => {
    if (!drawing || !current) return
    event.preventDefault()
    current.push([event.clientX, event.clientY])
    const p = local(event)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    schedule()
  }

  const stop = () => {
    if (!drawing) return
    drawing = false
    current = null
    schedule()
  }

  const onEnter = () => {
    if (window.WXZHandwriting && window.WXZHandwriting.warmup) {
      try {
        window.WXZHandwriting.warmup()
      } catch {
        /* ignore */
      }
    }
  }

  zone?.addEventListener('pointerdown', onDown, { passive: false })
  zone?.addEventListener('pointermove', onMove, { passive: false })
  zone?.addEventListener('pointerenter', onEnter)
  zone?.addEventListener('pointerup', stop)
  zone?.addEventListener('pointercancel', stop)
  zone?.addEventListener('pointerleave', stop)

  let resizeTimer = 0
  const onResize = () => {
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(resize, 200)
  }
  window.addEventListener('resize', onResize)

  resize()

  return {
    resize,
    cleanup() {
      window.removeEventListener('resize', onResize)
      zone?.removeEventListener('pointerdown', onDown)
      zone?.removeEventListener('pointermove', onMove)
      zone?.removeEventListener('pointerenter', onEnter)
      zone?.removeEventListener('pointerup', stop)
      zone?.removeEventListener('pointercancel', stop)
      zone?.removeEventListener('pointerleave', stop)
    },
  } as PadApi & { cleanup: () => void }
}

export function ScratchZone({ range }: { range: () => { min: number; max: number } }) {
  const leftRef = useRef<HTMLCanvasElement | null>(null)
  const rightRef = useRef<HTMLCanvasElement | null>(null)
  const rangeRef = useRef(range)
  /* 不在渲染期写 ref：effect 里同步最新的 range 回调 */
  useEffect(() => {
    rangeRef.current = range
  })

  useEffect(() => {
    const left = leftRef.current
    const right = rightRef.current
    if (!left || !right) return
    const pads = [
      buildPad(left, 'exclude', () => rangeRef.current()),
      buildPad(right, 'specify', () => rangeRef.current()),
    ] as (PadApi & { cleanup: () => void })[]
    const onResize = () => {
      window.setTimeout(() => {
        pads.forEach((pad) => pad.resize())
      }, 260)
    }
    const resizeObserver = new ResizeObserver(() => pads.forEach((pad) => pad.resize()))
    const zone = left.parentElement
    if (zone) resizeObserver.observe(zone)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      resizeObserver.disconnect()
      pads.forEach((pad) => pad.cleanup())
    }
  }, [])

  return (
    <div className="scratch-zone" aria-hidden="true">
      <canvas ref={leftRef} aria-hidden="true" />
      <canvas ref={rightRef} aria-hidden="true" />
    </div>
  )
}
