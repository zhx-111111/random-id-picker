// 原版 SVG 图标与滤镜精灵图（原样保留）
const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <filter id="liquid" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.008 0.013" numOctaves="2" seed="11" result="noise">
      <animate attributeName="baseFrequency" dur="24s" values="0.008 0.013;0.015 0.009;0.008 0.013" repeatCount="indefinite"/>
    </feTurbulence>
    <feDisplacementMap in="SourceGraphic" in2="noise" scale="70" xChannelSelector="R" yChannelSelector="G"/>
  </filter>

  <filter id="caustic" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.013 0.019" numOctaves="2" seed="7" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="46" xChannelSelector="R" yChannelSelector="G"/>
  </filter>

  <symbol id="i-logo" viewBox="0 0 256 256">
    <path fill="currentColor" d="M145.7 89.9 L156.6 20.7 A100 100 0 0 1 218.7 56.6 L164.3 100.6 A30 30 0 0 0 145.7 89.9 Z M156 121.2 L221.4 96.2 A100 100 0 0 1 221.4 167.8 L156 142.8 A30 30 0 0 0 156 121.2 Z M151.3 150.9 L205.7 194.9 A100 100 0 0 1 143.6 230.8 L132.7 161.6 A30 30 0 0 0 151.3 150.9 Z M123.3 161.6 L112.4 230.8 A100 100 0 0 1 50.3 194.9 L104.7 150.9 A30 30 0 0 0 123.3 161.6 Z M100 142.8 L34.7 167.8 A100 100 0 0 1 34.7 96.2 L100 121.2 A30 30 0 0 0 100 142.8 Z M104.7 113.1 L50.3 69.1 A100 100 0 0 1 112.4 33.2 L123.3 102.4 A30 30 0 0 0 104.7 113.1 Z"/>
  </symbol>
  <symbol id="i-sparkle" viewBox="0 0 24 24">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-expand" viewBox="0 0 24 24">
    <path d="M9.5 4.5H4.5v5M14.5 4.5h5v5M9.5 19.5h-5v-5M14.5 19.5h5v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-target" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="1.3" fill="currentColor"/>
  </symbol>
  <symbol id="i-dice" viewBox="0 0 24 24">
    <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <circle cx="8.6" cy="8.6" r="1.3" fill="currentColor"/>
    <circle cx="15.4" cy="8.6" r="1.3" fill="currentColor"/>
    <circle cx="12" cy="12" r="1.3" fill="currentColor"/>
    <circle cx="8.6" cy="15.4" r="1.3" fill="currentColor"/>
    <circle cx="15.4" cy="15.4" r="1.3" fill="currentColor"/>
  </symbol>
  <symbol id="i-minus" viewBox="0 0 24 24"><path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 6v12M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24">
    <rect x="8.5" y="8.5" width="11" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <path d="M15.5 6.2A2.7 2.7 0 0 0 13 4.5H7.2A2.7 2.7 0 0 0 4.5 7.2v5.8a2.7 2.7 0 0 0 1.7 2.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  </symbol>
  <symbol id="i-reset" viewBox="0 0 24 24">
    <path d="M4.8 10.4A7.4 7.4 0 1 1 6.6 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M4.4 5.6v4.6h4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-undo" viewBox="0 0 24 24">
    <path d="M4.8 10.4A7.4 7.4 0 1 1 6.6 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M4.4 5.6v4.6h4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-redo" viewBox="0 0 24 24">
    <path d="M19.2 10.4A7.4 7.4 0 1 0 17.4 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M19.6 5.6v4.6h-4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-clock" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="7.8" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <path d="M12 7.6V12l3.2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  </symbol>
  <symbol id="i-sliders" viewBox="0 0 24 24">
    <path d="M5 7h9M18 7h1M5 17h2M11 17h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="15.5" cy="7" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/>
    <circle cx="9" cy="17" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/>
  </symbol>
  <symbol id="i-arrow-right" viewBox="0 0 24 24">
    <path d="M5 12h13M13.5 7.2 18.3 12l-4.8 4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-layers" viewBox="0 0 24 24">
    <path d="M12 4l8 4.2-8 4.2L4 8.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M4 12.4l8 4.2 8-4.2M4 16.6l8 4.2 8-4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" opacity=".65"/>
  </symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.6l4.4 4.4L19 7.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-folder" viewBox="0 0 24 24">
    <path d="M4 8.4A2.4 2.4 0 0 1 6.4 6h3l1.8 2h6.4A2.4 2.4 0 0 1 20 10.4v6.2A2.4 2.4 0 0 1 17.6 19H6.4A2.4 2.4 0 0 1 4 16.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-caret" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-edit" viewBox="0 0 24 24">
    <path d="M15.4 5.6l3 3M5 19l1-3.6 9.2-9.2a1.7 1.7 0 0 1 2.4 0l1.2 1.2a1.7 1.7 0 0 1 0 2.4L9.6 18.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-trash" viewBox="0 0 24 24">
    <path d="M5.4 7.6h13.2M9.2 7.6V5.8h5.6v1.8M7.2 7.6l.8 10a1.6 1.6 0 0 0 1.6 1.4h4.8a1.6 1.6 0 0 0 1.6-1.4l.8-10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24">
    <path d="M19.4 14.6A7.8 7.8 0 0 1 9.4 4.6a7.8 7.8 0 1 0 10 10z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
  </symbol>
  <symbol id="i-sun" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/>
    <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.9 5.9l1.5 1.5M16.6 16.6l1.5 1.5M18.1 5.9l-1.5 1.5M7.4 16.6l-1.5 1.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  </symbol>
  <symbol id="i-leaf" viewBox="0 0 24 24">
    <path d="M19.6 4.6c1 6.6-3.4 12.4-9.6 12.4-3 0-5-1.9-5-4.6 0-5.4 6.6-8.6 14.6-7.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M5.4 19.4c1.6-4.6 4.4-7.4 8.4-9.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
  </symbol>
  <symbol id="i-flame" viewBox="0 0 24 24">
    <path d="M12 3.4c2.9 3.1 5.6 5.6 5.6 9.1a5.6 5.6 0 0 1-11.2 0c0-1.7.8-3.1 1.9-4.4.5 1.1 1.2 1.8 2.1 2.1.2-2.5.6-4.7 1.6-6.8z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
  </symbol>
</svg>`

export function Sprite() {
  return <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} dangerouslySetInnerHTML={{ __html: SPRITE }} />
}
