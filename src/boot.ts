/* 启动加载动画控制：
   - GitHub Pages / 单文件版：splash 已静态写在 index.html，首帧即渲染；
   - Tiana 入口（assets/app.js）：宿主页面没有我们的 index.html，这里在模块
     求值时注入同一份 splash（boot-asset 由 scripts/sync-boot.mjs 生成）。
   React 挂载完成后调用 hideBoot() 淡出并移除；自带兜底超时。 */
import { BOOT_CSS, BOOT_HTML } from './boot-asset'

const MIN_SHOW_MS = 600
const FALLBACK_MS = 15000
const startedAt = performance.now()
let hideScheduled = false

function ensureBoot() {
  if (document.getElementById('boot')) return
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', ensureBoot, { once: true })
    return
  }
  if (!document.getElementById('boot-css')) {
    const style = document.createElement('style')
    style.id = 'boot-css'
    style.textContent = BOOT_CSS
    document.head.appendChild(style)
  }
  const holder = document.createElement('div')
  holder.innerHTML = BOOT_HTML
  const el = holder.firstElementChild
  if (el) document.body.insertBefore(el, document.body.firstChild)
}

function removeBoot(el: HTMLElement) {
  el.classList.add('boot-hide')
  window.setTimeout(() => el.remove(), 700)
}

export function hideBoot() {
  if (hideScheduled) return
  hideScheduled = true
  const el = document.getElementById('boot')
  if (!el) return
  const wait = Math.max(0, MIN_SHOW_MS - (performance.now() - startedAt))
  window.setTimeout(() => {
    /* 双 rAF：确保应用首帧已经画出来，再收起 splash */
    requestAnimationFrame(() => requestAnimationFrame(() => removeBoot(el)))
  }, wait)
}

ensureBoot()
window.setTimeout(() => {
  const el = document.getElementById('boot')
  if (el && !el.classList.contains('boot-hide')) removeBoot(el)
}, FALLBACK_MS)
