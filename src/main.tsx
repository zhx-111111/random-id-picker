import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './tailwind.css'
import './legacy/css/style.css'
import './legacy/css/sets.css'
import './legacy/css/themes.css'
import './legacy/css/custom.css'
import './overlay.css'

import './legacy/handwriting'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
