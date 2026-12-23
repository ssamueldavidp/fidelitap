'use client'

import { useState } from 'react'
import { StampIcon } from '@/components/cards/stamp-icon'
import { MapPin, Search, CreditCard, Users, ChevronDown, Building2, Check } from '@/components/ui/icons'

// Demo animada de cómo un cliente encuentra el negocio en "Tiendas cercanas". Reproduce las
// pantallas reales de la app (mobile/lib/customer/stores_screen.dart y
// auth/activate_card_screen.dart): 1) elegir ubicación o ciudad, 2) la lista con la tienda
// tal como se ve, 3) el formulario para activar la tarjeta.
// Avanza sola (la barra de progreso de cada paso dispara el siguiente al terminar su
// animación) y se pausa al pasar el mouse o al elegir un paso. Con "reducir movimiento"
// no avanza sola.

type Props = {
  businessName: string
  cardName: string
  category: string | null
  city: string | null
  avatarUrl: string | null
  color: string
  stampIcon: string
  stampsRequired: number
  benefit: string
}

const STEPS = [
  {
    title: 'Te buscan cerca',
    body: 'En la pestaña Tiendas de la app o en fidelitap.co/tiendas, usan su ubicación o buscan su ciudad.',
  },
  {
    title: 'Ven tu tienda y tu premio',
    body: 'Tu tarjeta sale con tu categoría, tu ciudad, a qué distancia estás y tu premio.',
  },
  {
    title: 'Se unen con un toque',
    body: 'Tocan Unirme, dejan su nombre y correo, lo confirman con un código y ya pueden sumar sellos contigo.',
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
      className="flex flex-col items-center gap-8 sm:flex-row sm:gap-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Phone>
        <div key={step} className="absolute inset-0 animate-in fade-in slide-in-from-bottom-2 duration-500">
          {step === 0 && <SearchScreen {...props} />}
          {step === 1 && <ListScreen {...props} />}
          {step === 2 && <ActivateScreen {...props} />}
        </div>
      </Phone>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">Así te ven</p>
        <p className="mt-1 font-display text-[21px] font-bold leading-tight tracking-tight">Con tu nombre, tu logo y tu premio</p>
        <ol className="mt-3 flex flex-col" aria-label="Cómo te encuentran">
          {STEPS.map((s, i) => {
            const active = i === step
            return (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => pick(i)}
                  aria-current={active ? 'step' : undefined}
                  className="flex w-full items-start gap-3 py-2.5 text-left"
                >
                  <span
                    className={`relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold transition-colors ${
                      active ? 'bg-[#087A47] text-white' : 'border border-border text-muted-foreground'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[15px] ${active ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`}>
                      {s.title}
                    </span>
                    {active && (
                      <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground animate-in fade-in duration-300">{s.body}</span>
                    )}
                    {active && (
                      <span className="mt-2 block h-[2px] w-24 overflow-hidden rounded-full bg-muted">
                        <span
                          key={`${step}-${paused}`}
                          className="ft-progress block h-full rounded-full bg-[#087A47]"
                          style={{ animationDuration: `${DURATION_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                          onAnimationEnd={() => setStep((n) => (n + 1) % STEPS.length)}
                        />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

function Phone({ children }: { children: React.ReactNode }) {
  // Se dibuja a 280×560 y se reduce para que la demo acompañe sin dominar la página.
  return (
    <div className="h-[448px] w-[224px] shrink-0">
      <div className="relative h-[560px] w-[280px] origin-top-left scale-[0.8] rounded-[46px] bg-[#12161C] p-[10px]">
        <div className="relative h-full w-full overflow-hidden rounded-[37px] bg-[#F5F7FA] text-[#12161C]">
          <div className="absolute left-1/2 top-2.5 z-30 h-[22px] w-[86px] -translate-x-1/2 rounded-full bg-[#12161C]" />
          {children}
        </div>
      </div>
    </div>
  )
}

const MUTED = '#6B7280'

/* Cabecera real de la pestaña Tiendas: "Cerca de", buscador y categorías */
function StoresHeader({ location, category }: { location: string; category: string | null }) {
  const chips = ['Todas', category ?? 'Cafetería', 'Barbería']
  return (
    <div className="px-4 pt-11">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAF7F0] text-[#087A47]">
          <MapPin size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold" style={{ color: MUTED }}>Cerca de</p>
          <p className="flex items-center gap-1 text-[13px] font-bold">
            <span className="truncate">{location}</span> <ChevronDown size={14} />
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[12px]" style={{ color: MUTED }}>
        <Search size={15} /> Busca tiendas o premios
      </div>
      <div className="mt-3 flex gap-1.5 overflow-hidden">
        {chips.map((c, i) => (
          <span
            key={c + i}
            className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ${
              (category ? i === 1 : i === 0) ? 'bg-[#087A47] text-white' : 'bg-white text-[#6B7280]'
            }`}
          >
            {c}
          </span>
        ))}
      </div>
      <p className="mt-4 font-display text-[18px] font-bold tracking-tight">Tiendas cerca de ti</p>
    </div>
  )
}

/* Paso 1: el cliente elige dónde buscar (hoja "¿Dónde buscamos?") */
function SearchScreen({ city }: Props) {
  return (
    <div className="relative h-full">
      <StoresHeader location="Elige tu ubicación" category={null} />
      <div className="mx-4 mt-3 h-24 rounded-[22px] bg-white/70" />
      <div className="absolute inset-0 bg-[#12161C]/30" />
      <div className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-[#F5F7FA] px-5 pb-7 pt-5">
        <p className="text-[16px] font-extrabold">¿Dónde buscamos?</p>
        <div className="relative mt-4">
          <div className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#087A47] text-[13px] font-bold text-white">
            <MapPin size={16} /> Usar mi ubicación actual
          </div>
          <span className="ft-tap pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50" />
        </div>
        <div className="my-3 flex items-center gap-3 text-[11px]" style={{ color: MUTED }}>
          <span className="h-px flex-1 bg-[#E6E9EE]" />o<span className="h-px flex-1 bg-[#E6E9EE]" />
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2.5 text-[12px]" style={{ color: city ? '#12161C' : MUTED }}>
          <Building2 size={15} /> {city ?? 'Buscar por ciudad o dirección'}
        </div>
      </div>
    </div>
  )
}

/* Paso 2: la lista, con la tarjeta de la tienda igual que en la app */
function ListScreen({ businessName, category, city, avatarUrl, color, stampsRequired, benefit, stampIcon }: Props) {
  const dots = Math.min(Math.max(stampsRequired, 1), 8)
  return (
    <div className="relative h-full">
      <StoresHeader location="Tu ubicación actual" category={category} />
      <div className="mt-3 px-4">
        <div className="overflow-hidden rounded-[22px] bg-white ring-2 ring-[#087A47]/70">
          <div className="relative h-[92px]" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 65%, black))` }}>
            {avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
            )}
            <span className="absolute -right-5 -top-6 h-24 w-24 rounded-full bg-white/10" />
            <span className="absolute left-3 top-3 max-w-[150px] truncate rounded-full bg-[#12161C]/55 px-2.5 py-1 text-[10px] font-extrabold text-white">
              {[category ?? 'Tienda', city].filter(Boolean).join(' · ')}
            </span>
            <span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold">350 m</span>
            <div className="absolute bottom-3 left-3.5 flex gap-1">
              {Array.from({ length: dots }).map((_, i) => (
                <span
                  key={i}
                  className={`h-4 w-4 rounded-full border-2 border-white/75 ${i < Math.round(dots * 0.6) ? 'bg-white' : ''}`}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-3.5 pb-3.5">
            <span
              className="-mt-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border-[3px] border-white text-white"
              style={{ background: color }}
            >
              <StampIcon value={stampIcon} size={18} color="#fff" />
            </span>
            <div className="min-w-0 flex-1 pt-2">
              <p className="line-clamp-2 font-display text-[14px] font-bold leading-tight">{businessName}</p>
              <p className="truncate text-[11px]" style={{ color: MUTED }}>{benefit}</p>
            </div>
            <span className="mt-2 shrink-0 rounded-full bg-[#087A47] px-2.5 py-1.5 text-[10px] font-extrabold text-white">Unirme</span>
          </div>
        </div>
        <div className="mt-3 h-20 rounded-[22px] bg-white/60" />
      </div>
      <TabBar />
    </div>
  )
}

function TabBar() {
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-around border-t border-[#E6E9EE] bg-white px-4 pb-5 pt-2.5 text-[10px] font-bold text-[#9AA3AD]">
      <span className="flex flex-col items-center gap-1"><CreditCard size={20} />Tarjetas</span>
      <span className="flex flex-col items-center gap-1 text-[#087A47]"><MapPin size={20} weight="fill" />Tiendas</span>
      <span className="flex flex-col items-center gap-1"><Users size={20} />Perfil</span>
    </div>
  )
}

/* Paso 3: pantalla "Activar tarjeta" de la app */
function ActivateScreen({ businessName, cardName, benefit, stampsRequired }: Props) {
  return (
    <div className="relative h-full">
      <p className="pt-11 text-center text-[14px] font-bold">Activar tarjeta</p>
      <div className="mx-4 mt-3 rounded-[22px] bg-gradient-to-br from-[#0FB36A] to-[#087A47] p-4 text-white">
        <p className="truncate text-[9px] font-extrabold uppercase tracking-[0.12em] opacity-85">{businessName}</p>
        <p className="mt-1 truncate font-display text-[19px] font-bold leading-tight">{cardName}</p>
        <p className="mt-1 truncate text-[12px] opacity-90">{benefit}</p>
        <span className="mt-3 inline-block rounded-full bg-white/20 px-3 py-1 text-[10px] font-bold">{stampsRequired} sellos para completar</span>
      </div>
      <div className="mx-4 mt-4">
        <p className="text-[13px] font-bold">Tus datos</p>
        {['Nombre completo', 'Email', 'Celular (opcional)'].map((f) => (
          <div key={f} className="mt-2 rounded-xl bg-white px-3 py-2.5 text-[11px]" style={{ color: MUTED }}>{f}</div>
        ))}
        <div className="mt-2.5 flex items-center gap-2 text-[10px]" style={{ color: MUTED }}>
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded bg-[#087A47] text-white"><Check size={9} strokeWidth={3} /></span>
          Acepto el tratamiento de mis datos
        </div>
        <div className="relative mt-3">
          <div className="flex h-11 items-center justify-center rounded-full bg-[#087A47] text-[13px] font-extrabold text-white">
            Activar mi tarjeta
          </div>
          <span className="ft-tap pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/50" />
        </div>
      </div>
    </div>
  )
}
