import 'server-only'
// Imagen de la tarjeta para Apple Wallet (strip) y Google Wallet (heroImage): reproduce el diseño
// que el negocio configuró (estilo, modo claro/oscuro, color, fondo, ícono de sello) con la fila de
// sellos llenos/vacíos, para que el pase en el teléfono se vea como la vista previa del editor.
import React from 'react'
import path from 'path'
import fs from 'fs'
import { createHash } from 'crypto'
import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { stampIconDef } from '@/lib/stamp-icons'
import { isTrustedStorageUrl } from '@/lib/trusted-url'

export type CardStyle = 'clean' | 'modern' | 'luxury' | 'editorial' | 'minimal'

export interface WalletDesign {
  color: string
  style: CardStyle
  bgMode: 'light' | 'dark'
  bgType: 'solid' | 'gradient' | 'image'
  bgImageUrl: string | null
  stampIcon: string
  logoUrl: string | null
}

const DEFAULT_COLOR = '#00C896'
const STYLES: CardStyle[] = ['clean', 'modern', 'luxury', 'editorial', 'minimal']

/** Normaliza design_config (puede venir incompleto en tarjetas viejas). */
export function parseWalletDesign(raw: unknown, fallbackLogoUrl?: string | null): WalletDesign {
  const d = (raw ?? {}) as Record<string, unknown>
  const color = typeof d.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(d.color) ? d.color : DEFAULT_COLOR
  const style = STYLES.includes(d.style as CardStyle) ? (d.style as CardStyle) : 'clean'
  const bgMode = d.bg_mode === 'dark' ? 'dark' : 'light'
  const bgType = d.bg_type === 'image' || d.bg_type === 'gradient' ? d.bg_type : 'solid'
  const bgImageUrl = typeof d.bg_image_url === 'string' && d.bg_image_url ? d.bg_image_url : null
  const logo = typeof d.logo_url === 'string' && d.logo_url ? d.logo_url : fallbackLogoUrl ?? null
  return {
    color,
    style,
    bgMode,
    bgType,
    bgImageUrl,
    stampIcon: typeof d.stamp_icon === 'string' && d.stamp_icon ? d.stamp_icon : 'ph:star',
    logoUrl: logo,
  }
}

/** Huella corta del diseño: cambia la URL de la imagen cuando el negocio edita la tarjeta. */
export function designVersion(design: WalletDesign, stampsRequired: number): string {
  return createHash('sha1')
    .update(JSON.stringify({ ...design, logoUrl: null, stampsRequired }))
    .digest('hex')
    .slice(0, 10)
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '')
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}

function isLight(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150
}

export interface WalletColors {
  /** Fondo principal del pase (hex #RRGGBB). */
  background: string
  /** Texto principal. */
  foreground: string
  /** Etiquetas (Apple labelColor). */
  label: string
  isLight: boolean
}

/** Mismos colores base que la vista previa del editor (wallet-preview.tsx). */
export function walletColors(design: WalletDesign): WalletColors {
  let background: string
  if (design.bgType === 'image' && design.bgImageUrl) background = '#111111'
  else {
    switch (design.style) {
      case 'clean': background = design.bgMode === 'light' ? '#F5F0E8' : '#111111'; break
      case 'modern': background = '#0D1520'; break
      case 'luxury': background = '#0A0A0A'; break
      case 'editorial': background = '#0D0D22'; break
      case 'minimal': background = '#F8F8F8'; break
    }
  }
  const light = isLight(background)
  const accent = design.style === 'luxury' ? '#C9A227' : design.color
  // La etiqueta usa el color de la marca si se lee bien sobre el fondo; si no, un gris.
  const accentReadable = light ? !isLight(accent) : isLight(accent) || design.style === 'luxury'
  return {
    background,
    foreground: light ? '#1A1A1A' : '#FFFFFF',
    label: accentReadable ? accent : light ? '#555555' : '#C8D2DC',
    isLight: light,
  }
}

const interBold = fs.readFileSync(path.join(process.cwd(), 'src/lib/poster/fonts/Inter-Bold.woff'))
const FONTS = [
  {
    name: 'Inter',
    data: interBold.buffer.slice(interBold.byteOffset, interBold.byteOffset + interBold.byteLength) as ArrayBuffer,
    weight: 700 as const,
    style: 'normal' as const,
  },
]

// Ícono por defecto cuando la tarjeta guarda un emoji viejo (satori no trae fuente de emoji).
const FALLBACK_ICON = stampIconDef('ph:star') ?? stampIconDef('ph:sparkle')

function StampGlyph({ value, size, color }: { value: string; size: number; color: string }) {
  const def = stampIconDef(value) ?? FALLBACK_ICON
  if (!def) return <div style={{ display: 'flex', width: size, height: size }} />
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill={color}>
      <path d={def.d} />
    </svg>
  )
}

async function toDataUrl(url: string | null): Promise<string | null> {
  if (!url || !isTrustedStorageUrl(url)) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return null
    const type = res.headers.get('content-type') ?? 'image/jpeg'
    if (!type.startsWith('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 4 * 1024 * 1024) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

export interface CardArtOptions {
  width: number
  height: number
  stampsRequired: number
  filled: number
}

/** PNG de la franja de sellos con el diseño de la tarjeta. */
export async function renderCardArt(design: WalletDesign, opts: CardArtOptions): Promise<Buffer> {
  const { width, height } = opts
  const total = Math.max(1, Math.min(opts.stampsRequired, 30))
  const filled = Math.max(0, Math.min(opts.filled, total))
  const colors = walletColors(design)
  const color = design.color
  const luxury = design.style === 'luxury'
  const lightCard = colors.isLight
  const square = design.style === 'editorial'

  const bgImage = design.bgType === 'image' ? await toDataUrl(design.bgImageUrl) : null

  let background: string
  if (bgImage) background = colors.background
  else if (design.style === 'modern') background = `linear-gradient(145deg, #080e17 0%, #0d1520 55%, #060f18 100%)`
  else if (design.style === 'editorial') background = `linear-gradient(160deg, #1a0038 0%, #0d0d22 40%, #001a38 100%)`
  else background = colors.background

  const rows = total <= 8 ? 1 : total <= 20 ? 2 : 3
  const perRow = Math.ceil(total / rows)
  const padX = Math.round(width * 0.05)
  const gap = Math.round(Math.min(width, height) * 0.05)
  const maxByWidth = (width - padX * 2 - gap * (perRow - 1)) / perRow
  const maxByHeight = (height * 0.8 - gap * (rows - 1)) / rows
  const size = Math.floor(Math.min(maxByWidth, maxByHeight))
  const iconSize = Math.round(size * 0.55)

  const filledBg = luxury ? 'linear-gradient(135deg, #c9a227, #f0c940)' : color
  const emptyBg = lightCard ? '#EDEDED' : 'rgba(255,255,255,0.06)'
  const emptyBorder = lightCard ? '#DDDDDD' : luxury ? 'rgba(201,162,39,0.35)' : rgba(color, 0.45)
  const emptyIcon = lightCard ? '#C4C4C4' : 'rgba(255,255,255,0.28)'

  const stampRows = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: perRow }, (_, c) => r * perRow + c).filter((i) => i < total),
  )

  const element = (
    <div
      style={{
        display: 'flex',
        width,
        height,
        position: 'relative',
        background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {bgImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={bgImage}
          alt=""
          width={width}
          height={height}
          style={{ position: 'absolute', top: 0, left: 0, width, height, objectFit: 'cover' }}
        />
      )}
      {bgImage && (
        <div
          style={{
            display: 'flex',
            position: 'absolute',
            top: 0,
            left: 0,
            width,
            height,
            background: 'linear-gradient(145deg, rgba(0,0,0,0.78), rgba(0,0,0,0.5))',
          }}
        />
      )}
      {design.style === 'minimal' && !bgImage && (
        <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width, height: Math.max(4, Math.round(height * 0.02)), background: color }} />
      )}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap }}>
        {stampRows.map((row, r) => (
          <div key={r} style={{ display: 'flex', gap }}>
            {row.map((i) => {
              const active = i < filled
              return (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: size,
                    height: size,
                    borderRadius: square ? Math.round(size * 0.22) : size,
                    background: active ? filledBg : emptyBg,
                    border: active ? 'none' : `${Math.max(2, Math.round(size * 0.035))}px ${lightCard ? 'solid' : 'dashed'} ${emptyBorder}`,
                  }}
                >
                  <StampGlyph value={design.stampIcon} size={iconSize} color={active ? '#FFFFFF' : emptyIcon} />
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )

  const svg = await satori(element, { width, height, fonts: FONTS })
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: width } })
  return Buffer.from(resvg.render().asPng())
}

// Tamaños oficiales: strip de storeCard en Apple (375×123 @1x) y heroImage de Google (1032×336).
export const APPLE_STRIP = { width: 375, height: 123 }
export const GOOGLE_HERO = { width: 1032, height: 336 }
