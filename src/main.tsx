import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { hideBoot } from './boot'

import './tailwind.css'
import './legacy/css/style.css'
import './legacy/css/sets.css'
import './legacy/css/themes.css'
import './legacy/css/custom.css'
import './overlay.css'
import './store-fixes.css'

import './legacy/handwriting'
import App from './App'

/* 注册 Service Worker：可安装到桌面 + 断网可用（失败不影响使用） */
const swOk =
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || ['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0)
if (swOk) {
  const boot = () => navigator.serviceWorker.register('./sw.js').catch(() => undefined)
  if (document.readyState === 'complete') boot()
  else window.addEventListener('load', boot)
}

const mount = document.getElementById('root') ?? document.getElementById('app')
createRoot(mount!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/* 应用挂载后收起启动加载动画（boot.ts 内部保证最短展示时长与双 rAF） */
hideBoot()
