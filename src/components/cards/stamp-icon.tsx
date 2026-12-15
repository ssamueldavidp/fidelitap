// src/components/cards/stamp-icon.tsx
// Dibuja el ícono de sello: línea fina (ph:<clave>) o el emoji de tarjetas creadas antes del cambio.
import type { CSSProperties } from 'react'
import { stampIconDef } from '@/lib/stamp-icons'

export function StampIcon({
  value,
  size = 24,
  color = 'currentColor',
  className,
  style,
}: {
  value: string | null | undefined
  size?: number
  color?: string
  className?: string
  style?: CSSProperties
}) {
  const def = stampIconDef(value)
  if (!def) {
    return (
      <span className={className} style={{ fontSize: size * 0.9, lineHeight: 1, ...style }} aria-hidden>
        {value && !value.startsWith('ph:') ? value : '⭐'}
      </span>
    )
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill={color}
      className={className}
      style={style}
      aria-hidden
    >
      <path d={def.d} />
    </svg>
  )
}
