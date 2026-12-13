/* App 内部共享的小组件（从 App.tsx 拆出） */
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
        height: 34,
        borderRadius: 11,
        padding: square ? 0 : '0 10px',
        width: square ? 34 : undefined,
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
