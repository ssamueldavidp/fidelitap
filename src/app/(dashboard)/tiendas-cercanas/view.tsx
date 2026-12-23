import Link from 'next/link'
import type { ComponentProps } from 'react'
import type { getDirectoryStatus } from '@/lib/directory-status'
import { DirectoryShowcase } from './directory-showcase'
import { Check, ExternalLink, Megaphone, MapPin, Sparkles, UserPlus, Gift, ArrowRight } from '@/components/ui/icons'

const card = 'rounded-[28px] border border-border bg-card shadow-card'
const rise = 'animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both'

const BENEFITS = [
  {
    icon: Megaphone,
    title: 'Publicidad incluida',
    body: 'Tu negocio se muestra a clientes de Fidelitap sin pagar anuncios aparte.',
    tone: 'bg-accent text-accent-foreground',
  },
  {
    icon: UserPlus,
    title: 'Clientes que no te conocían',
    body: 'Te encuentran personas que pasan cerca o buscan en tu ciudad.',
    tone: 'bg-tone-sky-soft text-tone-sky',
  },
  {
    icon: Gift,
    title: 'Tu premio como gancho',
    body: 'Ven lo que pueden ganar antes de entrar. Eso los anima a venir.',
    tone: 'bg-tone-sun-soft text-tone-sun',
  },
]

export function TiendasCercanasView({
  status,
  city,
  demo,
}: {
  status: ReturnType<typeof getDirectoryStatus>
  city: string | null
  demo: ComponentProps<typeof DirectoryShowcase>
}) {
  const pct = Math.round((status.doneCount / status.total) * 100)
  const publicHref = city ? `/tiendas?city=${encodeURIComponent(city)}` : '/tiendas'

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 p-5 md:p-8">
      {/* Encabezado */}
      <section
        className={`${rise} relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0FB36A] via-[#087A47] to-[#055B35] p-7 text-white shadow-[0_24px_50px_rgba(8,122,71,0.28)] md:p-10`}
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-28 right-24 h-64 w-64 rounded-full bg-white/[0.07]" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-[620px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold uppercase tracking-widest">
              <MapPin size={14} strokeWidth={2.4} /> Beneficio Fidelitap
            </span>
            <h1 className="mt-4 font-display text-[32px] font-bold leading-[1.05] tracking-tight md:text-[44px]">
              Que nuevos clientes te encuentren
            </h1>
            <p className="mt-3 text-[17px] leading-relaxed text-white/90">
              Con Tiendas cercanas, tu negocio aparece en la app de Fidelitap y en fidelitap.co/tiendas
              para las personas que están cerca de ti o buscan en tu ciudad.
            </p>
          </div>
          <StatusPill listed={status.listed} />
        </div>
      </section>

      {/* Demo interactiva */}
      <section className={`${card} ${rise} p-6 md:p-10`} style={{ animationDelay: '80ms' }}>
        <div className="mb-8 max-w-[560px]">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Así funciona</p>
          <h2 className="mt-1 font-display text-[26px] font-bold leading-tight tracking-tight md:text-[30px]">
            Así te ven tus futuros clientes
          </h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Esta vista usa el nombre, el logo y el premio de tu tarjeta. Toca cada paso para verlo.
          </p>
        </div>
        <DirectoryShowcase {...demo} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Lista de requisitos */}
        <section className={`${card} ${rise} p-6 md:p-8`} style={{ animationDelay: '140ms' }}>
          <div className="flex items-center gap-5">
            <Ring pct={pct} />
            <div>
              <h2 className="font-display text-[22px] font-bold tracking-tight">Tu tienda en el directorio</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {status.listed
                  ? status.doneCount === status.total
                    ? 'Todo listo. Ya te pueden encontrar.'
                    : 'Ya apareces. Completa lo demás para que te encuentren más.'
                  : 'Cumple lo obligatorio para empezar a aparecer.'}
              </p>
            </div>
          </div>

          <ul className="mt-6 flex flex-col gap-2">
            {status.checks.map((c) => (
              <li
                key={c.key}
                className={`flex items-center gap-4 rounded-2xl p-3.5 transition-colors ${c.done ? '' : 'bg-muted/60'}`}
              >
                {c.done ? (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#087A47] text-white">
                    <Check size={16} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="h-8 w-8 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/40" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
                    {c.label}
                    {c.required && !c.done && (
                      <span className="rounded-full bg-tone-coral-soft px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-tone-coral">
                        Obligatorio
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{c.hint}</p>
                </div>
                {!c.done && (
                  <Link
                    href={c.href}
                    className="shrink-0 whitespace-nowrap rounded-full bg-[#087A47] px-4 py-2 text-[13px] font-extrabold text-white transition-colors hover:bg-[#07643A]"
                  >
                    {c.cta}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>

        {/* Beneficios + acción */}
        <section className={`${rise} flex flex-col gap-4`} style={{ animationDelay: '200ms' }}>
          {BENEFITS.map((b) => (
            <div key={b.title} className={`${card} flex items-start gap-4 p-5 transition-transform hover:-translate-y-0.5`}>
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${b.tone}`}>
                <b.icon size={22} />
              </span>
              <div>
                <p className="font-display text-[17px] font-bold tracking-tight">{b.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.body}</p>
              </div>
            </div>
          ))}

          {status.listed ? (
            <a
              href={publicHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[#087A47] px-6 text-[15px] font-extrabold text-white shadow-[0_12px_26px_rgba(8,122,71,0.35)] transition-colors hover:bg-[#07643A]"
            >
              Ver mi tienda en el directorio <ExternalLink size={18} strokeWidth={2.2} />
            </a>
          ) : !status.planOk ? (
            <div className="rounded-[28px] bg-[#0B1F16] p-6 text-white">
              <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-[#34D399]">
                <Sparkles size={14} strokeWidth={2.4} /> Incluido desde el plan Pro
              </p>
              <p className="mt-2 font-display text-[20px] font-bold leading-snug">
                Activa Tiendas cercanas y empieza a recibir clientes nuevos.
              </p>
              <Link
                href="/settings?tab=suscripcion"
                className="mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-extrabold text-[#087A47] transition-transform hover:-translate-y-0.5"
              >
                Ver planes <ArrowRight size={18} strokeWidth={2.2} />
              </Link>
            </div>
          ) : (
            <Link
              href="/cards"
              className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[#087A47] px-6 text-[15px] font-extrabold text-white transition-colors hover:bg-[#07643A]"
            >
              Activar una tarjeta <ArrowRight size={18} strokeWidth={2.2} />
            </Link>
          )}
        </section>
      </div>
    </div>
  )
}

function StatusPill({ listed }: { listed: boolean }) {
  return listed ? (
    <span className="inline-flex items-center gap-2.5 rounded-full bg-white px-5 py-3 text-[15px] font-extrabold text-[#087A47] shadow-[0_10px_24px_rgba(0,0,0,0.15)]">
      <span className="relative flex h-2.5 w-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0FB36A] opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#0FB36A]" />
      </span>
      Ya apareces
    </span>
  ) : (
    <span className="inline-flex items-center gap-2.5 rounded-full bg-white/15 px-5 py-3 text-[15px] font-extrabold text-white ring-1 ring-white/30">
      <span className="h-2.5 w-2.5 rounded-full bg-white/60" />
      Aún no apareces
    </span>
  )
}

function Ring({ pct }: { pct: number }) {
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-[68px] w-[68px] shrink-0" role="img" aria-label={`${pct}% completo`}>
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          stroke="#087A47"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[15px] font-bold">{pct}%</span>
    </div>
  )
}
