/* App 内部共享的小组件（从 App.tsx 拆出）
   MiniBtn 建立在套件 GlassButton 上：肿胀、折射、回弹动效全由套件负责，
   这里只定尺寸与确认态配色 */
import type React from 'react'

import { GlassButton } from '../liquid-glass/glass-button'

export function Icon({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} aria-hidden="true">
      <use href={'#i-' + name} />
    </svg>
  )
}

export type MiniProps = {
  icon?: string
  children?: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  title?: string
  label?: string
  square?: boolean
  style?: React.CSSProperties
  confirm?: boolean
  className?: string
  'aria-pressed'?: boolean
}

export function MiniBtn({ icon, children, onClick, disabled, title, label, square, style, confirm, className, ...rest }: MiniProps) {
  return (
    <GlassButton
      size="sm"
      material={confirm ? 'tinted' : 'clear'}
      tint={0.2}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={label || title}
      icon={icon ? <Icon name={icon} /> : undefined}
      className={'gb ' + (className || '')}
      style={{
        height: 32,
        padding: square ? 0 : '0 12px',
        width: square ? 32 : undefined,
        fontSize: 11.5,
        fontWeight: 500,
        letterSpacing: '.02em',
        gap: 6,
        flex: '0 0 auto',
        ...(confirm ? { background: '#c0392b', color: '#fff' } : null),
        ...style,
      }}
      {...rest}
    >
      {children}
    </GlassButton>
  )
}
