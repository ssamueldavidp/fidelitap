import 'server-only'
import path from 'path'
import fs from 'fs'
import React from 'react'
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { stampIconDef } from '@/lib/stamp-icons'
import { isTrustedStorageUrl } from '@/lib/trusted-url'

// Imagen principal ("hero") del pase de Google Wallet: muestra la tarjeta con el diseño que
// configuró el negocio (color o foto de fondo, ícono de sello y sellos llenos). Google Wallet no
// permite maquetar el pase libremente, así que el diseño viaja como imagen.
// Tamaño recomendado por Google para heroImage: 1032 × 336.
export const HERO_WIDTH = 1032
export const HERO_HEIGHT = 336

const interBold = fs.readFileSync(path.join(process.cwd(), 'src/lib/poster/fonts/Inter-Bold.woff'))
const FONTS = [
  {
    name: 'Inter',
    data: interBold.buffer.slice(interBold.byteOffset, interBold.byteOffset + interBold.byteLength) as ArrayBuffer,
    weight: 700 as const,
    style: 'normal' as const,
  },
]

export interface HeroData {
  cardName: string
  color: string
  bgImageUrl: string | null
  stampIcon: string
  stampsRequired: number
  stampsCurrent: number
}

function isLight(hex: string): boolean {
  const c = hex.replace('#', '')
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}

function StampIcon({ value, size, fill }: { value: string; size: number; fill: string }) {
  const def = stampIconDef(value)
  // Tarjetas viejas con emoji: satori no tiene fuente de emoji, se deja el círculo lleno.
  if (!def) return <div style={{ display: 'flex', width: size * 0.45, height: size * 0.45, borderRadius: size, backgroundColor: fill }} />
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill={fill}>
      <path d={def.d} />
    </svg>
  )
}

function HeroTemplate(d: HeroData) {
  const hasImage = !!d.bgImageUrl
  const color = /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : '#087A47'
  const lightBg = !hasImage && isLight(color)
  const ink = lightBg ? '#0F172A' : '#FFFFFF'
  const faint = lightBg ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.45)'

  const total = Math.max(1, Math.min(d.stampsRequired, 20))
  const filled = Math.max(0, Math.min(d.stampsCurrent, total))
  const perRow = total <= 10 ? total : Math.ceil(total / 2)
  const rows = total <= 10 ? 1 : 2
  const gap = 14
  const maxW = HERO_WIDTH - 96
  const maxH = rows === 1 ? 150 : 100
  const size = Math.floor(Math.min((maxW - gap * (perRow - 1)) / perRow, maxH))
  const iconSize = Math.round(size * 0.56)

  const background = hasImage
    ? { backgroundImage: `linear-gradient(180deg,rgba(0,0,0,0.25) 0%,rgba(0,0,0,0.55) 100%),url(${d.bgImageUrl})`, backgroundSize: `${HERO_WIDTH}px ${HERO_HEIGHT}px` }
    : { backgroundColor: color }

  return (
    <div
      style={{
        width: HERO_WIDTH,
        height: HERO_HEIGHT,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '28px 48px',
        fontFamily: 'Inter',
        ...background,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap, justifyContent: 'center', width: maxW }}>
        {Array.from({ length: total }).map((_, i) => {
          const isFilled = i < filled
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: size,
                height: size,
                borderRadius: size,
                border: isFilled ? `3px solid ${ink}` : `3px dashed ${faint}`,
                backgroundColor: isFilled ? ink : 'transparent',
              }}
            >
              <StampIcon value={d.stampIcon} size={iconSize} fill={isFilled ? (lightBg ? '#FFFFFF' : color) : faint} />
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18, color: ink, fontSize: 26, fontWeight: 700 }}>
        {`${filled} de ${total} sellos`}
      </div>
    </div>
  )
}

export async function generateHeroPng(data: HeroData): Promise<Buffer> {
  const safe = { ...data, bgImageUrl: data.bgImageUrl && isTrustedStorageUrl(data.bgImageUrl) ? data.bgImageUrl : null }
  const svg = await satori(HeroTemplate(safe), { width: HERO_WIDTH, height: HERO_HEIGHT, fonts: FONTS })
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: HERO_WIDTH } })
  return Buffer.from(resvg.render().asPng())
}
