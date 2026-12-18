import React from 'react'
import { stampIconDef } from '@/lib/stamp-icons'

export interface PosterData {
  businessName: string
  cardName: string
  rewardText: string
  stampsRequired: number
  stampIcon: string
  qrDataUrl: string
  bgColor: string
  bgImageUrl: string | null
  orientation: 'vertical' | 'horizontal'
}

// Vertical: 794 × 1123px  (A4 portrait at 96dpi)
// Horizontal: 1123 × 794px (A4 landscape at 96dpi)
//
// satori: todo <div> con más de un hijo necesita `display: 'flex'` explícito.

const WHITE = '#FFFFFF'
const INK = '#12161C'
const MUTED = '#5B6676'
const BRAND = '#087A47'

const DISPLAY = '"Outfit", "Inter", sans-serif'
const TEXT = '"Inter", sans-serif'

// Íconos Phosphor Light (MIT) para los pasos; mismo set que la app.
const STEP_ICONS = {
  scan: 'M222,40V80a6,6,0,0,1-12,0V46H176a6,6,0,0,1,0-12h40A6,6,0,0,1,222,40ZM80,210H46V176a6,6,0,0,0-12,0v40a6,6,0,0,0,6,6H80a6,6,0,0,0,0-12Zm136-40a6,6,0,0,0-6,6v34H176a6,6,0,0,0,0,12h40a6,6,0,0,0,6-6V176A6,6,0,0,0,216,170ZM40,86a6,6,0,0,0,6-6V46H80a6,6,0,0,0,0-12H40a6,6,0,0,0-6,6V80A6,6,0,0,0,40,86ZM80,74h96a6,6,0,0,1,6,6v96a6,6,0,0,1-6,6H80a6,6,0,0,1-6-6V80A6,6,0,0,1,80,74Zm6,96h84V86H86Z',
  wallet: 'M216,66H56a10,10,0,0,1,0-20H192a6,6,0,0,0,0-12H56A22,22,0,0,0,34,56V184a22,22,0,0,0,22,22H216a14,14,0,0,0,14-14V80A14,14,0,0,0,216,66Zm2,126a2,2,0,0,1-2,2H56a10,10,0,0,1-10-10V75.59A21.84,21.84,0,0,0,56,78H216a2,2,0,0,1,2,2Zm-28-60a10,10,0,1,1-10-10A10,10,0,0,1,190,132Z',
  gift: 'M216,74H174.74a46.41,46.41,0,0,0,6-4.48,27.56,27.56,0,0,0,9.22-20A30.63,30.63,0,0,0,158.5,18a27.56,27.56,0,0,0-20,9.22A57.1,57.1,0,0,0,128,45.76a57.1,57.1,0,0,0-10.48-18.53A27.56,27.56,0,0,0,97.5,18,30.63,30.63,0,0,0,66,49.51a27.56,27.56,0,0,0,9.22,20,45.74,45.74,0,0,0,6,4.48H40A14,14,0,0,0,26,88v32a14,14,0,0,0,14,14h2v66a14,14,0,0,0,14,14H200a14,14,0,0,0,14-14V134h2a14,14,0,0,0,14-14V88A14,14,0,0,0,216,74ZM135.77,63c2.25-12.12,6.29-21.75,11.69-27.85A15.68,15.68,0,0,1,158.86,30h.55A18.6,18.6,0,0,1,178,49.14a15.68,15.68,0,0,1-5.18,11.4C162.1,70,143.92,72.83,134.34,73.65,134.59,70.76,135,67.08,135.77,63ZM83.45,35.45A18.69,18.69,0,0,1,96.59,30h.55a15.68,15.68,0,0,1,11.4,5.18C118,45.9,120.83,64.08,121.65,73.66c-2.89-.25-6.57-.68-10.61-1.43C98.92,70,89.29,65.94,83.19,60.53A15.64,15.64,0,0,1,78,49.14,18.65,18.65,0,0,1,83.45,35.45ZM38,120V88a2,2,0,0,1,2-2h82v36H40A2,2,0,0,1,38,120Zm16,80V134h68v68H56A2,2,0,0,1,54,200Zm148,0a2,2,0,0,1-2,2H134V134h68Zm16-80a2,2,0,0,1-2,2H134V86h82a2,2,0,0,1,2,2Z',
}

function Glyph({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill={color}>
      <path d={d} />
    </svg>
  )
}

// Ícono de sello: dibujo de línea si es `ph:<clave>`; los emojis de tarjetas viejas se dejan como texto.
function StampGlyph({ value, size, color }: { value: string; size: number; color: string }) {
  const def = stampIconDef(value)
  if (!def) return <span style={{ display: 'flex', fontSize: size * 0.8 }}>{value}</span>
  return <Glyph d={def.d} size={size} color={color} />
}

function background(data: PosterData) {
  return data.bgImageUrl
    ? {
        backgroundImage: `linear-gradient(180deg,rgba(0,0,0,0.70) 0%,rgba(0,0,0,0.55) 45%,rgba(0,0,0,0.78) 100%),url(${data.bgImageUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : { background: data.bgColor }
}

/** Fila de sellos: aros blancos con el ícono; el último es el premio. */
function Stamps({ total, icon, size, start = false }: { total: number; icon: string; size: number; start?: boolean }) {
  const count = Math.max(1, Math.min(total, 10))
  return (
    <div style={{ display: 'flex', gap: size * 0.28, flexWrap: 'wrap', justifyContent: start ? 'flex-start' : 'center', ...(start ? { width: '100%' } : {}) }}>
      {Array.from({ length: count }).map((_, i) => {
        const last = i === count - 1
        return (
          <div
            key={i}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              border: `2px solid rgba(255,255,255,${last ? 1 : 0.75})`,
              background: last ? WHITE : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {last ? (
              <Glyph d={STEP_ICONS.gift} size={size * 0.52} color={INK} />
            ) : (
              <StampGlyph value={icon} size={size * 0.5} color={WHITE} />
            )}
          </div>
        )
      })}
    </div>
  )
}

function Steps({ size, direction }: { size: number; direction: 'row' | 'column' }) {
  const steps = [
    { d: STEP_ICONS.scan, title: 'Escanea', text: 'con la cámara del celular' },
    { d: STEP_ICONS.wallet, title: 'Guárdala', text: 'en Apple o Google Wallet' },
    { d: STEP_ICONS.gift, title: 'Gana', text: 'sellos en cada visita' },
  ]
  return (
    <div style={{ display: 'flex', flexDirection: direction, gap: direction === 'row' ? 18 : 14, width: '100%' }}>
      {steps.map((s, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            flexDirection: direction === 'row' ? 'column' : 'row',
            alignItems: 'center',
            gap: direction === 'row' ? 8 : 14,
            ...(direction === 'row' ? { flex: 1 } : {}),
          }}
        >
          <div
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              border: '1.5px solid rgba(255,255,255,0.7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Glyph d={s.d} size={size * 0.52} color={WHITE} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: direction === 'row' ? 'center' : 'flex-start' }}>
            <div style={{ display: 'flex', color: WHITE, fontFamily: DISPLAY, fontSize: 19, fontWeight: 700 }}>{`${i + 1}. ${s.title}`}</div>
            <div style={{ display: 'flex', color: 'rgba(255,255,255,0.72)', fontSize: 14 }}>{s.text}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function QrPanel({ qr, size }: { qr: string; size: number }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: WHITE,
        borderRadius: 32,
        padding: '28px 32px 24px',
        boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
      }}
    >
      <div style={{ display: 'flex', color: INK, fontFamily: DISPLAY, fontSize: 26, fontWeight: 700, letterSpacing: -0.5 }}>
        Escanéame
      </div>
      <div style={{ display: 'flex', color: MUTED, fontSize: 15, marginTop: 4, marginBottom: 14 }}>
        y recibe tu tarjeta de sellos gratis
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} width={size} height={size} alt="" style={{ display: 'flex' }} />
      <div
        style={{
          display: 'flex',
          marginTop: 14,
          padding: '7px 16px',
          borderRadius: 999,
          background: '#E3F6EC',
          color: BRAND,
          fontSize: 14,
          fontWeight: 700,
        }}
      >
        Sin descargar apps
      </div>
    </div>
  )
}

function Footer() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>
      <span style={{ display: 'flex' }}>Tarjeta digital por</span>
      <span style={{ display: 'flex', color: WHITE, fontFamily: DISPLAY, fontWeight: 700, fontSize: 15 }}>fidelitap</span>
    </div>
  )
}

function rewardLine(data: PosterData) {
  return data.rewardText.trim() || data.cardName || 'Tu premio te espera'
}

// ─── VERTICAL ────────────────────────────────────────────────────────────────

export function VerticalPosterTemplate(data: PosterData) {
  return (
    <div
      style={{
        width: 794,
        height: 1123,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '64px 64px 40px',
        fontFamily: TEXT,
        color: WHITE,
        ...background(data),
      }}
    >
      {/* Encabezado */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            padding: '6px 16px',
            borderRadius: 999,
            border: '1.5px solid rgba(255,255,255,0.5)',
            fontSize: 14,
            fontWeight: 700,
            letterSpacing: 2.5,
          }}
        >
          TARJETA DE SELLOS
        </div>
        <div
          style={{
            display: 'flex',
            fontFamily: DISPLAY,
            fontSize: data.businessName.length > 22 ? 50 : 64,
            fontWeight: 700,
            letterSpacing: -1.5,
            textAlign: 'center',
            lineHeight: 1.05,
          }}
        >
          {data.businessName}
        </div>
      </div>

      {/* Premio + sellos */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <div style={{ display: 'flex', fontSize: 17, fontWeight: 700, letterSpacing: 2, color: 'rgba(255,255,255,0.75)' }}>
          {`JUNTA ${data.stampsRequired} SELLOS Y GANA`}
        </div>
        <div
          style={{
            display: 'flex',
            fontFamily: DISPLAY,
            fontSize: rewardLine(data).length > 30 ? 36 : 46,
            fontWeight: 700,
            letterSpacing: -1,
            textAlign: 'center',
            maxWidth: 640,
            lineHeight: 1.1,
          }}
        >
          {rewardLine(data)}
        </div>
        <Stamps total={data.stampsRequired} icon={data.stampIcon} size={50} />
      </div>

      <QrPanel qr={data.qrDataUrl} size={300} />

      <Steps size={54} direction="row" />

      <Footer />
    </div>
  )
}

// ─── HORIZONTAL ──────────────────────────────────────────────────────────────

export function HorizontalPosterTemplate(data: PosterData) {
  return (
    <div
      style={{
        width: 1123,
        height: 794,
        display: 'flex',
        alignItems: 'center',
        gap: 56,
        padding: '56px 64px',
        fontFamily: TEXT,
        color: WHITE,
        ...background(data),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, height: '100%', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignSelf: 'flex-start',
              padding: '6px 16px',
              borderRadius: 999,
              border: '1.5px solid rgba(255,255,255,0.5)',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 2.5,
            }}
          >
            TARJETA DE SELLOS
          </div>
          <div
            style={{
              display: 'flex',
              fontFamily: DISPLAY,
              fontSize: data.businessName.length > 22 ? 46 : 58,
              fontWeight: 700,
              letterSpacing: -1.5,
              lineHeight: 1.05,
            }}
          >
            {data.businessName}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', fontSize: 15, fontWeight: 700, letterSpacing: 2, color: 'rgba(255,255,255,0.75)' }}>
            {`JUNTA ${data.stampsRequired} SELLOS Y GANA`}
          </div>
          <div
            style={{
              display: 'flex',
              fontFamily: DISPLAY,
              fontSize: rewardLine(data).length > 30 ? 32 : 40,
              fontWeight: 700,
              letterSpacing: -1,
              lineHeight: 1.1,
            }}
          >
            {rewardLine(data)}
          </div>
          <Stamps total={data.stampsRequired} icon={data.stampIcon} size={40} start />
        </div>

        <Steps size={46} direction="column" />

        <Footer />
      </div>

      <QrPanel qr={data.qrDataUrl} size={320} />
    </div>
  )
}
