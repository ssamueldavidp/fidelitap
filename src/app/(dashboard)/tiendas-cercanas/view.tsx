import Link from 'next/link'
import type { ComponentProps } from 'react'
import type { getDirectoryStatus } from '@/lib/directory-status'
import { DirectoryShowcase } from './directory-showcase'
import { Check, Sparkles, Users, Gift } from '@/components/ui/icons'

// Diseño sobrio (Claude Design, "Web · Tiendas cercanas"): sin bloques de color grandes;
// el verde solo marca lo que está listo o lo que se puede tocar.
const panel = 'rounded-3xl border border-border bg-card'

const BENEFITS = [
  { icon: Sparkles, title: 'Publicidad incluida', body: 'Sin pagar anuncios aparte.' },
  { icon: Users, title: 'Clientes que no te conocían', body: 'Te encuentra quien pasa cerca o busca en tu ciudad.' },
  { icon: Gift, title: 'Tu premio como gancho', body: 'Ven lo que ganan antes de entrar.' },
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
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 p-5 md:p-10">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[30px] font-bold leading-tight tracking-tight md:text-[32px]">Tiendas cercanas</h1>
          <StatusChip listed={status.listed} />
        </div>
        <p className="mt-2 max-w-[620px] text-[15px] text-muted-foreground md:text-base">
          Tu negocio aparece en la app de Fidelitap y en fidelitap.co/tiendas para quienes están cerca o buscan en tu ciudad.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <section className={`${panel} p-6 md:p-7`}>
          <DirectoryShowcase {...demo} />
        </section>

        <aside className="flex flex-col gap-5">
          <section className={`${panel} px-6 pb-3 pt-5`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-[17px] font-bold tracking-tight">Tu tienda en el directorio</h2>
              <span className="text-[13px] font-bold text-muted-foreground">
                {status.doneCount} de {status.total}
              </span>
            </div>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pct}% completo`}>
              <div className="h-full rounded-full bg-[#087A47] transition-all duration-700" style={{ width: `${pct}%` }} />
            </div>
            <ul className="mt-2">
              {status.checks.map((c) => (
                <li key={c.key} className="flex items-center gap-3 border-t border-border py-3 first:border-t-0">
                  {c.done ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#087A47] text-white">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : (
                    <span className="h-5 w-5 shrink-0 rounded-full border-[1.5px] border-muted-foreground/40" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold" title={c.hint}>{c.label}</p>
                    {c.required && !c.done && <p className="text-xs text-muted-foreground">Obligatorio</p>}
                  </div>
                  {!c.done && (
                    <Link href={c.href} className="shrink-0 whitespace-nowrap text-[13px] font-bold text-primary hover:underline">
                      {c.key === 'plan' ? 'Ver planes' : 'Completar'} →
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className={`${panel} px-6 py-2`}>
            {BENEFITS.map((b) => (
              <div key={b.title} className="flex items-start gap-3 py-3">
                <b.icon size={22} className="mt-0.5 shrink-0 text-primary" />
                <div>
                  <p className="text-[14.5px] font-bold">{b.title}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{b.body}</p>
                </div>
              </div>
            ))}
          </section>

          <p className="px-1 text-sm text-muted-foreground">
            {status.listed ? (
              <a href={publicHref} target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">
                Ver mi tienda en el directorio ↗
              </a>
            ) : !status.planOk ? (
              <>
                Incluido desde el plan Pro.{' '}
                <Link href="/settings?tab=suscripcion" className="font-bold text-primary hover:underline">
                  Ver planes →
                </Link>
              </>
            ) : (
              <>
                Activa una tarjeta para empezar a aparecer.{' '}
                <Link href="/cards" className="font-bold text-primary hover:underline">
                  Mis tarjetas →
                </Link>
              </>
            )}
          </p>
        </aside>
      </div>
    </div>
  )
}

function StatusChip({ listed }: { listed: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-bold ${
        listed ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'
      }`}
    >
      <span className={`h-[7px] w-[7px] rounded-full ${listed ? 'bg-[#087A47]' : 'bg-muted-foreground/40'}`} />
      {listed ? 'Ya apareces' : 'Aún no apareces'}
    </span>
  )
}
