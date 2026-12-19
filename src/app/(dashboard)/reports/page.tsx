import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  getBusinessReport,
  getOwnBusiness,
  parsePeriod,
  pctChange,
  PLAN_LABEL,
  PLAN_REPORT_FEATURES,
  redactReport,
  reportAccess,
  returnRate,
  REPORT_PERIODS,
  type BusinessReport,
  type ReportAccess,
  type ReportSection,
} from '@/lib/dashboard/report'
import { CheckCircle2, Clock, Download, Gift, Lock, TrendingUp, Users, Sparkles } from '@/components/ui/icons'

export const dynamic = 'force-dynamic'

const card = 'rounded-[28px] border border-border bg-card shadow-card'
const DOW_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const DOW_LONG = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados']
const DOW_ONE = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

function fmt(n: number) {
  return n.toLocaleString('es-CO')
}

function Delta({ current, previous, suffix = '' }: { current: number; previous: number; suffix?: string }) {
  const pct = pctChange(current, previous)
  if (pct === null) {
    return <span className="text-xs font-bold text-muted-foreground">{previous === 0 && current > 0 ? 'nuevo' : 'sin datos antes'}</span>
  }
  const up = pct >= 0
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${up ? 'bg-accent text-accent-foreground' : 'bg-destructive/10 text-destructive'}`}>
      {up ? '▲' : '▼'} {Math.abs(pct)}%{suffix}
    </span>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  delta,
}: {
  icon: typeof Users
  label: string
  value: string
  hint: string
  delta: React.ReactNode
}) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <Icon size={20} strokeWidth={1.9} />
        </span>
        {delta}
      </div>
      <p className="mt-3 text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-[34px] font-bold leading-none tracking-tight">{value}</p>
      <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}

function Bars({
  data,
  label,
  highlight,
  height = 160,
}: {
  data: { key: string; label: string; value: number; title: string }[]
  label: string
  highlight?: string
  height?: number
}) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex items-end gap-1" style={{ height: height + 24 }} role="img" aria-label={label}>
      {data.map((d) => (
        <div key={d.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={d.title}>
          <div
            className={`w-full max-w-[40px] rounded-t-lg rounded-b-sm ${
              d.value === 0 ? 'bg-border' : d.key === highlight ? 'bg-gradient-to-b from-[#34D399] to-[#087A47]' : 'bg-accent'
            }`}
            style={{ height: d.value === 0 ? 4 : Math.max(8, Math.round((d.value / max) * height)) }}
          />
          <span className="truncate text-[10px] font-bold text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

function periodLabel(d: number) {
  return d === 365 ? '1 año' : `${d} días`
}

/** Sección que el plan no incluye: se ve el título y desde qué plan se abre, nunca los datos. */
function Locked({ title, section, access, className = '' }: { title: string; section: ReportSection; access: ReportAccess; className?: string }) {
  const plan = PLAN_LABEL[access.unlocks.sections[section]]
  return (
    <section className={`${card} ${className} flex flex-col items-start justify-center gap-2 p-6`}>
      <h2 className="font-display text-[20px] font-bold tracking-tight text-muted-foreground">{title}</h2>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Lock size={14} /> Disponible desde el plan {plan}.</p>
      <Link href="/settings#plan" className="mt-1 rounded-full bg-accent px-4 py-2 text-sm font-extrabold text-accent-foreground">Ver planes</Link>
    </section>
  )
}

function insights(r: BusinessReport): string[] {
  const out: string[] = []
  const topDow = [...r.by_weekday].sort((a, b) => b.stamps - a.stamps)[0]
  if (topDow && topDow.stamps > 0) out.push(`Tus clientes vienen más los ${DOW_LONG[topDow.dow]}.`)
  const topHour = [...r.by_hour].sort((a, b) => b.stamps - a.stamps)[0]
  if (topHour && topHour.stamps > 0) out.push(`La hora con más visitas es entre las ${topHour.hour}:00 y las ${topHour.hour + 1}:00.`)
  const near = r.by_card.reduce((s, c) => s + c.near_reward, 0)
  if (near > 0) out.push(`${near} ${near === 1 ? 'cliente está' : 'clientes están'} a 1 o 2 sellos de su premio: una campaña puede traerlos de vuelta.`)
  if (r.segments.at_risk > 0) out.push(`${r.segments.at_risk} ${r.segments.at_risk === 1 ? 'cliente no viene' : 'clientes no vienen'} hace más de un mes. Están en riesgo de perderse.`)
  const ready = r.progress.ready
  if (ready > 0) out.push(`${ready} ${ready === 1 ? 'premio está listo' : 'premios están listos'} para entregar.`)
  return out
}

export default async function ReportsPage({ searchParams }: { searchParams: { days?: string } }) {
  const business = await getOwnBusiness()
  if (!business) redirect('/login')

  const access = reportAccess(business.plan)
  const days = parsePeriod(searchParams.days, business.plan)
  const raw = await getBusinessReport(business.id, days)
  const r = raw ? redactReport(raw, access) : null
  const has = (k: ReportSection) => access.sections.includes(k)

  if (!r) {
    return (
      <div className="mx-auto w-full max-w-[1280px] p-5 md:p-8">
        <div className={`${card} p-8 text-center`}>
          <p className="font-bold">No pudimos cargar tus reportes.</p>
          <p className="mt-1 text-sm text-muted-foreground">Intenta de nuevo en un momento.</p>
        </div>
      </div>
    )
  }

  const s = r.summary
  const p = r.previous
  const rate = returnRate(s)
  const prevRate = returnRate(p)
  const tips = has('insights') ? insights(r) : []
  const segTotal = Math.max(1, r.segments.active + r.segments.at_risk + r.segments.inactive)
  const progTotal = Math.max(1, r.progress.p0_25 + r.progress.p25_50 + r.progress.p50_75 + r.progress.p75_100 + r.progress.ready)
  const topDow = [...r.by_weekday].sort((a, b) => b.stamps - a.stamps)[0]
  const topHour = [...r.by_hour].sort((a, b) => b.stamps - a.stamps)[0]
  // Con 90 días se agrupa por semana y con 1 año por mes, para que las barras se lean.
  const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
  const byMonth = new Map<string, number>()
  if (days === 365) for (const d of r.daily) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + d.stamps)
  const series =
    days === 365
      ? Array.from(byMonth.entries()).map(([k, v]) => ({ key: k, label: `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`, value: v, title: `${k}: ${v} sellos` }))
      : days === 90
      ? Array.from({ length: Math.ceil(r.daily.length / 7) }, (_, i) => {
          const chunk = r.daily.slice(i * 7, i * 7 + 7)
          const v = chunk.reduce((a, d) => a + d.stamps, 0)
          return { key: chunk[0].date, label: chunk[0].date.slice(5), value: v, title: `Semana del ${chunk[0].date}: ${v} sellos` }
        })
      : r.daily.map((d) => ({
          key: d.date,
          label: days === 7 ? DOW_SHORT[new Date(`${d.date}T12:00:00Z`).getUTCDay()] : d.date.slice(8),
          value: d.stamps,
          title: `${d.date}: ${d.stamps} sellos, ${d.rewards} premios, ${d.new_customers} clientes nuevos`,
        }))
  const empty = s.total_customers === 0

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-5 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">Reportes</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            Cómo te va {days === 365 ? 'en el último año, comparado con el año anterior' : `en los últimos ${days} días, comparado con los ${days} días anteriores`}. Hora de Colombia.
            <span className="ml-1 rounded-full bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-foreground">Plan {access.planLabel}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="Periodo" className="flex rounded-full border border-border bg-card p-1">
            {REPORT_PERIODS.map((d) => {
              const allowed = access.periods.includes(d)
              const active = d === days
              return allowed ? (
                <Link
                  key={d}
                  href={`/reports?days=${d}`}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-4 py-2 text-sm font-bold ${active ? 'bg-[#087A47] text-white' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {periodLabel(d)}
                </Link>
              ) : (
                <Link key={d} href="/settings#plan" title={`Disponible desde el plan ${PLAN_LABEL[access.unlocks.periods[d]]}`} className="flex items-center gap-1 rounded-full px-4 py-2 text-sm font-bold text-muted-foreground/60">
                  <Lock size={13} /> {periodLabel(d)}
                </Link>
              )
            })}
          </nav>
          {access.canExport ? (
            <a
              href={`/api/reports/csv?days=${days}`}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold shadow-card"
            >
              <Download size={16} /> Exportar CSV
            </a>
          ) : (
            <Link href="/settings#plan" className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-muted px-4 text-sm font-bold text-muted-foreground" title={`Disponible desde el plan ${PLAN_LABEL[access.unlocks.export]}`}>
              <Lock size={14} /> Exportar CSV
            </Link>
          )}
        </div>
      </div>

      {empty ? (
        <div className={`${card} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground"><Sparkles size={22} /></span>
          <p className="text-[17px] font-bold">Aún no hay datos para mostrar</p>
          <p className="max-w-[360px] text-sm text-muted-foreground">Cuando tus clientes activen su tarjeta y les des sellos, aquí verás cómo crece tu negocio.</p>
          <Link href="/poster" className="mt-2 rounded-full bg-[#087A47] px-5 py-2.5 text-sm font-extrabold text-white">Descargar cartel QR</Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
            <Kpi icon={CheckCircle2} label="Sellos dados" value={fmt(s.stamps)} hint={`${fmt(p.stamps)} el periodo anterior`} delta={<Delta current={s.stamps} previous={p.stamps} />} />
            <Kpi icon={Users} label="Clientes nuevos" value={fmt(s.new_customers)} hint={`${fmt(s.total_customers)} clientes en total`} delta={<Delta current={s.new_customers} previous={p.new_customers} />} />
            <Kpi icon={Gift} label="Premios canjeados" value={fmt(s.rewards)} hint={`${fmt(p.rewards)} el periodo anterior`} delta={<Delta current={s.rewards} previous={p.rewards} />} />
            <Kpi
              icon={TrendingUp}
              label="Tasa de retorno"
              value={`${rate}%`}
              hint={`${fmt(s.returning_customers)} de ${fmt(s.active_customers)} clientes volvieron 2+ días`}
              delta={<span className="text-xs font-bold text-muted-foreground">antes {prevRate}%</span>}
            />
          </div>

          {!has('insights') && <Locked title="Lo que dicen tus datos" section="insights" access={access} />}
          {tips.length > 0 && (
            <section className={`${card} p-6`}>
              <h2 className="flex items-center gap-2 font-display text-[20px] font-bold tracking-tight"><Sparkles size={18} /> Lo que dicen tus datos</h2>
              <ul className="mt-3 flex flex-col gap-2 text-[15px]">
                {tips.map((t) => (
                  <li key={t} className="flex gap-2"><span className="text-primary">•</span>{t}</li>
                ))}
              </ul>
            </section>
          )}

          <section className={`${card} p-6`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-[20px] font-bold tracking-tight">Sellos {days === 365 ? 'por mes' : days === 90 ? 'por semana' : 'por día'}</h2>
              <p className="text-sm text-muted-foreground">
                {fmt(s.stamps)} sellos · {fmt(s.active_customers)} clientes · {s.avg_visits} días de visita en promedio
              </p>
            </div>
            <div className="mt-5">
              <Bars data={series} label={`Sellos ${days === 365 ? 'por mes' : days === 90 ? 'por semana' : 'por día'} en ${periodLabel(days)}`} highlight={series[series.length - 1]?.key} />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {has('weekday') ? (
              <section className={`${card} p-6`}>
                <h2 className="font-display text-[20px] font-bold tracking-tight">Días con más visitas</h2>
                <p className="mt-1 text-sm text-muted-foreground">{topDow && topDow.stamps > 0 ? `El mejor día es el ${DOW_ONE[topDow.dow]}.` : 'Sin visitas en este periodo.'}</p>
                <div className="mt-5">
                  <Bars
                    data={r.by_weekday.map((d) => ({ key: String(d.dow), label: DOW_SHORT[d.dow], value: d.stamps, title: `${DOW_SHORT[d.dow]}: ${d.stamps} sellos` }))}
                    label="Sellos por día de la semana"
                    highlight={topDow && topDow.stamps > 0 ? String(topDow.dow) : undefined}
                    height={120}
                  />
                </div>
              </section>
            ) : (
              <Locked title="Días con más visitas" section="weekday" access={access} />
            )}
            {has('hours') ? (
              <section className={`${card} p-6`}>
                <h2 className="flex items-center gap-2 font-display text-[20px] font-bold tracking-tight"><Clock size={18} /> Horas con más visitas</h2>
                <p className="mt-1 text-sm text-muted-foreground">{topHour && topHour.stamps > 0 ? `La hora pico es a las ${topHour.hour}:00.` : 'Sin visitas en este periodo.'}</p>
                <div className="mt-5">
                  <Bars
                    data={r.by_hour.filter((h) => h.hour >= 6 && h.hour <= 23).map((h) => ({ key: String(h.hour), label: String(h.hour), value: h.stamps, title: `${h.hour}:00: ${h.stamps} sellos` }))}
                    label="Sellos por hora del día (6 a 23)"
                    highlight={topHour && topHour.stamps > 0 ? String(topHour.hour) : undefined}
                    height={120}
                  />
                </div>
              </section>
            ) : (
              <Locked title="Horas con más visitas" section="hours" access={access} />
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {has('segments') ? (
              <section className={`${card} p-6`}>
                <h2 className="font-display text-[20px] font-bold tracking-tight">Tus clientes</h2>
                <p className="mt-1 text-sm text-muted-foreground">Según su última visita.</p>
                <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-muted">
                  <div className="bg-[#087A47]" style={{ width: `${(r.segments.active / segTotal) * 100}%` }} />
                  <div className="bg-amber-400" style={{ width: `${(r.segments.at_risk / segTotal) * 100}%` }} />
                  <div className="bg-border" style={{ width: `${(r.segments.inactive / segTotal) * 100}%` }} />
                </div>
                <ul className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <li><span className="font-display text-2xl font-bold">{fmt(r.segments.active)}</span><p className="text-muted-foreground"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#087A47]" />Activos · 30 días</p></li>
                  <li><span className="font-display text-2xl font-bold">{fmt(r.segments.at_risk)}</span><p className="text-muted-foreground"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />En riesgo · 31–60</p></li>
                  <li><span className="font-display text-2xl font-bold">{fmt(r.segments.inactive)}</span><p className="text-muted-foreground"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-border" />Inactivos · +60</p></li>
                </ul>
                {r.segments.at_risk + r.segments.inactive > 0 && (
                  <Link href="/campaigns" className="mt-4 inline-flex rounded-full bg-accent px-4 py-2 text-sm font-extrabold text-accent-foreground">Crear campaña para que vuelvan</Link>
                )}
              </section>
            ) : (
              <Locked title="Tus clientes" section="segments" access={access} />
            )}
            {has('progress') ? (
              <section className={`${card} p-6`}>
                <h2 className="font-display text-[20px] font-bold tracking-tight">Progreso hacia el premio</h2>
                <p className="mt-1 text-sm text-muted-foreground">Tarjetas en uso, según cuántos sellos llevan.</p>
                <ul className="mt-4 flex flex-col gap-2.5">
                  {[
                    { k: 'Recién empiezan (0–25%)', v: r.progress.p0_25 },
                    { k: 'Van en camino (25–50%)', v: r.progress.p25_50 },
                    { k: 'Más de la mitad (50–75%)', v: r.progress.p50_75 },
                    { k: 'Casi lo logran (75–99%)', v: r.progress.p75_100 },
                    { k: 'Premio listo para entregar', v: r.progress.ready },
                  ].map((row) => (
                    <li key={row.k} className="flex items-center gap-3 text-sm">
                      <span className="w-[190px] shrink-0 text-muted-foreground">{row.k}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-[#087A47]" style={{ width: `${(row.v / progTotal) * 100}%` }} />
                      </div>
                      <span className="w-8 text-right font-bold tabular-nums">{fmt(row.v)}</span>
                    </li>
                  ))}
                </ul>
                {r.progress.closed > 0 && <p className="mt-3 text-xs text-muted-foreground">{fmt(r.progress.closed)} tarjetas ya alcanzaron su límite de premios.</p>}
              </section>
            ) : (
              <Locked title="Progreso hacia el premio" section="progress" access={access} />
            )}
          </div>

          {has('cards') ? (
            <section className={`${card} overflow-hidden`}>
              <div className="p-6 pb-3">
                <h2 className="font-display text-[20px] font-bold tracking-tight">Tarjetas más usadas</h2>
                <p className="mt-1 text-sm text-muted-foreground">Sellos y premios {days === 365 ? 'del último año' : `de los últimos ${days} días`}.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-y border-border bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="px-6 py-3 font-bold">Tarjeta</th>
                      <th className="px-3 py-3 text-right font-bold">Clientes</th>
                      <th className="px-3 py-3 text-right font-bold">Sellos</th>
                      <th className="px-3 py-3 text-right font-bold">Premios</th>
                      <th className="px-3 py-3 text-right font-bold">A 1–2 sellos</th>
                      <th className="px-6 py-3 font-bold">Progreso promedio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.by_card.map((c) => (
                      <tr key={c.id} className="border-b border-border last:border-0">
                        <td className="px-6 py-3">
                          <Link href={`/cards/${c.id}/editar`} className="font-bold hover:underline">{c.name}</Link>
                          <p className="text-xs text-muted-foreground">{c.stamps_required} sellos{c.is_active ? '' : ' · pausada'}</p>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{fmt(c.customers)}</td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums">{fmt(c.stamps)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{fmt(c.rewards)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{fmt(c.near_reward)}</td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full bg-[#087A47]" style={{ width: `${c.avg_progress_pct}%` }} />
                            </div>
                            <span className="tabular-nums text-muted-foreground">{c.avg_progress_pct}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <Locked title="Tarjetas más usadas" section="cards" access={access} />
          )}

          <section className={`${card} p-6`}>
            <h2 className="font-display text-[20px] font-bold tracking-tight">Reportes por plan</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {PLAN_REPORT_FEATURES.map((f) => {
                const current = f.plan === access.plan
                return (
                  <div key={f.plan} className={`rounded-2xl border p-4 ${current ? 'border-[#087A47] bg-accent/40' : 'border-border'}`}>
                    <p className="flex items-center justify-between font-bold">
                      {f.label}
                      {current && <span className="rounded-full bg-[#087A47] px-2 py-0.5 text-[11px] font-extrabold text-white">Tu plan</span>}
                    </p>
                    <ul className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
                      {f.items.map((i) => <li key={i}>• {i}</li>)}
                    </ul>
                  </div>
                )
              })}
            </div>
          </section>

          <p className="text-xs text-muted-foreground">
            Los reportes muestran solo totales de tu negocio; no incluyen datos personales de tus clientes. Una visita cuenta cuando el cliente recibe un sello.
          </p>
        </>
      )}
    </div>
  )
}
