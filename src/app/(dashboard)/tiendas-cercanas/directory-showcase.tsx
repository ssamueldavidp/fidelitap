'use client'

import { useState } from 'react'
import { StampIcon } from '@/components/cards/stamp-icon'
import { Gift, MapPin, Navigation, Search, Store, UserPlus, Check, CreditCard, Users } from '@/components/ui/icons'

// Demo animada de cómo un cliente encuentra el negocio en "Tiendas cercanas":
// 1) mapa con tiendas alrededor, 2) lista con tu tienda destacada, 3) tu tarjeta lista para activar.
// Avanza sola (la barra de progreso de cada paso dispara el siguiente al terminar su
// animación) y se pausa al pasar el mouse o al elegir un paso. Con "reducir movimiento"
// no avanza sola.

type Props = {
  businessName: string
  category: string | null
  city: string | null
  logoUrl: string | null
  color: string
  stampIcon: string
  stampsRequired: number
  benefit: string
}

const STEPS = [
  {
    title: 'Un cliente busca cerca',
    body: 'Abre Fidelitap y ve las tiendas que tiene alrededor, en la app o en fidelitap.co/tiendas.',
    icon: Search,
  },
  {
    title: 'Ve tu tienda y tu premio',
    body: 'Le aparece tu logo, tu categoría, a cuántos metros estás y lo que puede ganar.',
    icon: Store,
  },
  {
    title: 'Activa tu tarjeta en un toque',
    body: 'Queda guardada en su Wallet y empieza a sumar sellos contigo. Un cliente nuevo.',
    icon: UserPlus,
  },
] as const

const DURATION_MS = 4200

export function DirectoryShowcase(props: Props) {
  const [step, setStep] = useState(0)
  const [paused, setPaused] = useState(false)

  const pick = (i: number) => {
    setStep(i)
    setPaused(true)
  }

  return (
    <div
      className="grid items-center gap-8 lg:grid-cols-[auto_1fr] lg:gap-12"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Phone>
        <div key={step} className="absolute inset-0 animate-in fade-in slide-in-from-bottom-2 duration-500">
          {step === 0 && <MapScreen {...props} />}
          {step === 1 && <ListScreen {...props} />}
          {step === 2 && <CardScreen {...props} />}
        </div>
      </Phone>

      <ol className="flex flex-col gap-3" aria-label="Cómo te encuentran">
        {STEPS.map((s, i) => {
          const active = i === step
          const Icon = s.icon
          return (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => pick(i)}
                aria-current={active ? 'step' : undefined}
                className={`group relative w-full overflow-hidden rounded-3xl border p-5 text-left transition-all ${
                  active
                    ? 'border-[#087A47]/30 bg-card shadow-card'
                    : 'border-transparent bg-transparent hover:bg-card/60'
                }`}
              >
                <div className="flex items-start gap-4">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                      active ? 'bg-[#087A47] text-white' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    <Icon size={22} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-muted-foreground">Paso {i + 1}</p>
                    <p className={`mt-0.5 font-display text-lg font-bold tracking-tight ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {s.title}
                    </p>
                    <p className={`mt-1 text-[15px] leading-relaxed text-muted-foreground transition-all ${active ? 'opacity-100' : 'line-clamp-1 opacity-70'}`}>
                      {s.body}
                    </p>
                  </div>
                </div>
                {active && (
                  <span className="absolute inset-x-5 bottom-0 h-[3px] overflow-hidden rounded-full bg-muted">
                    <span
                      key={`${step}-${paused}`}
                      className="ft-progress block h-full rounded-full bg-[#087A47]"
                      style={{ animationDuration: `${DURATION_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                      onAnimationEnd={() => setStep((n) => (n + 1) % STEPS.length)}
                    />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mx-auto h-[560px] w-[280px] shrink-0 rounded-[46px] bg-[#0B1F16] p-[10px] shadow-[0_30px_60px_rgba(8,122,71,0.28)]">
      <div className="relative h-full w-full overflow-hidden rounded-[37px] bg-[#F7FAF8] text-[#0B1F16]">
        <div className="absolute left-1/2 top-2.5 z-20 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-[#0B1F16]" />
        {children}
      </div>
    </div>
  )
}

function Logo({ name, url, color, size = 40 }: { name: string; url: string | null; color: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-2xl font-display font-bold text-white"
      style={{ width: size, height: size, background: color, fontSize: size * 0.42 }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  )
}

function ScreenHeader({ title }: { title: string }) {
  return (
    <div className="px-5 pt-12">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087A47]">fidelitap</p>
      <p className="font-display text-[22px] font-bold leading-tight tracking-tight">{title}</p>
    </div>
  )
}

/* Paso 1: mapa con el cliente y las tiendas alrededor */
function MapScreen({ businessName, logoUrl, color, city }: Props) {
  return (
    <div className="relative h-full">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 260 540" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="260" height="540" fill="#E9F3EE" />
        <rect x="150" y="70" width="90" height="70" rx="10" fill="#D5EBDF" />
        <rect x="18" y="300" width="80" height="90" rx="10" fill="#D5EBDF" />
        <g stroke="#FFFFFF" strokeLinecap="round">
          <path d="M-10 190 L270 160" strokeWidth="16" />
          <path d="M80 -10 L120 560" strokeWidth="14" />
          <path d="M-10 420 L270 380" strokeWidth="12" />
          <path d="M200 -10 L180 560" strokeWidth="9" />
          <path d="M-10 280 L270 300" strokeWidth="7" />
        </g>
      </svg>

      <div className="absolute inset-x-0 top-0 z-10 px-4 pt-11">
        <div className="flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#5B6B63] shadow-[0_8px_20px_rgba(11,31,22,0.10)]">
          <Search size={16} className="shrink-0" />
          <span className="truncate">{city ? `Tiendas en ${city}` : 'Tiendas cerca de mí'}</span>
        </div>
      </div>

      {/* Tiendas vecinas */}
      <MiniPin x={58} y={150} />
      <MiniPin x={196} y={250} />
      <MiniPin x={40} y={360} />

      {/* Tu tienda */}
      <div className="absolute z-10" style={{ left: 150, top: 196 }}>
        <div className="ft-bob -translate-x-1/2 -translate-y-full">
          <div className="mb-1.5 whitespace-nowrap rounded-full bg-[#087A47] px-3 py-1 text-center text-[11px] font-extrabold text-white shadow-lg">
            {businessName}
          </div>
          <div className="mx-auto flex w-fit flex-col items-center">
            <div className="rounded-[18px] bg-white p-1 shadow-[0_10px_24px_rgba(8,122,71,0.35)]">
              <Logo name={businessName} url={logoUrl} color={color} size={40} />
            </div>
            <span className="-mt-1 h-3 w-3 rotate-45 bg-white" />
          </div>
        </div>
      </div>

      {/* El cliente */}
      <div className="absolute" style={{ left: 112, top: 330 }}>
        <span className="absolute -left-10 -top-10 h-20 w-20 animate-ping rounded-full bg-[#2F80ED]/25 [animation-duration:2.2s]" />
        <span className="absolute -left-[9px] -top-[9px] block h-[18px] w-[18px] rounded-full border-[3px] border-white bg-[#2F80ED] shadow-md" />
      </div>

      <div className="absolute inset-x-3 bottom-3 z-10 rounded-3xl bg-white p-4 shadow-[0_-6px_24px_rgba(11,31,22,0.10)]">
        <p className="text-[13px] font-bold text-[#5B6B63]">Cerca de ti</p>
        <div className="mt-2 flex items-center gap-3">
          <Logo name={businessName} url={logoUrl} color={color} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold">{businessName}</p>
            <p className="flex items-center gap-1 text-[12px] text-[#5B6B63]">
              <Navigation size={12} /> a 350 m
            </p>
          </div>
          <span className="rounded-full bg-[#E3F4EB] px-2.5 py-1 text-[11px] font-extrabold text-[#087A47]">Ver</span>
        </div>
      </div>
    </div>
  )
}

function MiniPin({ x, y }: { x: number; y: number }) {
  return (
    <span className="absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#9AA9A1] shadow-md" style={{ left: x, top: y }}>
      <MapPin size={15} />
    </span>
  )
}

/* Paso 2: lista del directorio con tu tienda destacada */
function ListScreen({ businessName, category, logoUrl, color, stampsRequired, benefit, stampIcon }: Props) {
  const chips = ['Todas', category ?? 'Cafetería', 'Barbería']
  return (
    <div className="relative h-full">
      <ScreenHeader title="Tiendas cercanas" />
      <div className="mt-3 flex gap-1.5 overflow-hidden px-5">
        {chips.map((c, i) => (
          <span
            key={c + i}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ${
              i === 1 ? 'bg-[#087A47] text-white' : 'border border-[#DCE6E0] bg-white text-[#5B6B63]'
            }`}
          >
            {c}
          </span>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2.5 px-4">
        <div className="relative rounded-3xl border-2 border-[#087A47] bg-white p-3.5 shadow-[0_14px_30px_rgba(8,122,71,0.18)]">
          <span className="absolute -top-2.5 right-4 rounded-full bg-[#087A47] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
            Tu tienda
          </span>
          <div className="flex items-center gap-3">
            <Logo name={businessName} url={logoUrl} color={color} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{businessName}</p>
              <p className="truncate text-[12px] text-[#5B6B63]">
                {category ?? 'Tu categoría'} · a 350 m
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#F1F8F4] px-3 py-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white" style={{ color }}>
              <StampIcon value={stampIcon} size={16} />
            </span>
            <p className="min-w-0 flex-1 truncate text-[12px] font-semibold">
              {stampsRequired} sellos = {benefit}
            </p>
          </div>
        </div>

        <GhostStore name="Tienda vecina" meta="a 600 m" />
        <GhostStore name="Otra tienda" meta="a 1,2 km" />
      </div>

      <div className="absolute inset-x-0 bottom-0 flex justify-around border-t border-[#E3EBE6] bg-white px-4 pb-5 pt-2.5 text-[10px] font-bold text-[#9AA9A1]">
        <span className="flex flex-col items-center gap-1"><CreditCard size={20} />Mis tarjetas</span>
        <span className="flex flex-col items-center gap-1 text-[#087A47]"><MapPin size={20} weight="fill" />Tiendas</span>
        <span className="flex flex-col items-center gap-1"><Users size={20} />Perfil</span>
      </div>
    </div>
  )
}

function GhostStore({ name, meta }: { name: string; meta: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-white/70 p-3.5 opacity-60">
      <span className="h-10 w-10 shrink-0 rounded-2xl bg-[#DCE6E0]" />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold text-[#5B6B63]">{name}</p>
        <p className="text-[12px] text-[#9AA9A1]">{meta}</p>
      </div>
    </div>
  )
}

/* Paso 3: la tarjeta de tu tienda, lista para activar */
function CardScreen({ businessName, logoUrl, color, stampsRequired, benefit, stampIcon }: Props) {
  const shown = Math.min(stampsRequired, 10)
  return (
    <div className="relative h-full">
      <ScreenHeader title={businessName} />
      <div className="mx-4 mt-4 overflow-hidden rounded-3xl p-4 text-white shadow-[0_16px_34px_rgba(11,31,22,0.25)]" style={{ background: color }}>
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl bg-white/90 p-0.5">
            <Logo name={businessName} url={logoUrl} color={color} size={30} />
          </span>
          <p className="truncate text-[14px] font-bold">{businessName}</p>
        </div>
        <div className="mt-4 grid grid-cols-5 gap-2">
          {Array.from({ length: shown }).map((_, i) => (
            <span key={i} className="flex aspect-square items-center justify-center rounded-full border border-white/40 bg-white/15">
              {i === shown - 1 ? <Gift size={15} /> : <StampIcon value={stampIcon} size={15} color="rgba(255,255,255,0.7)" />}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[12px] font-semibold opacity-90">
          {stampsRequired} sellos = {benefit}
        </p>
      </div>

      <div className="mx-4 mt-4">
        <div className="relative">
          <div className="flex h-12 items-center justify-center rounded-full bg-[#087A47] text-[14px] font-extrabold text-white shadow-[0_10px_22px_rgba(8,122,71,0.35)]">
            Activar mi tarjeta
          </div>
          <span className="ft-tap pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50" />
        </div>
      </div>

      <div className="ft-toast absolute inset-x-4 bottom-5 flex items-center gap-3 rounded-2xl bg-[#0B1F16] px-4 py-3 text-white shadow-xl">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#34D399] text-[#0B1F16]">
          <Check size={16} strokeWidth={3} />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold">¡Nuevo cliente!</p>
          <p className="truncate text-[11px] opacity-75">Se unió desde Tiendas cercanas</p>
        </div>
      </div>
    </div>
  )
}
