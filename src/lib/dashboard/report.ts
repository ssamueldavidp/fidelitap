import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import type { PlanSlug } from '@/lib/plan-limits'

// Reporte del negocio: solo agregados (sin nombres, emails ni teléfonos de clientes).
// Se calcula en la base con get_business_report (service role) después de comprobar que el
// usuario autenticado es el dueño del negocio.

export const REPORT_PERIODS = [7, 30, 90, 365] as const
export type ReportPeriod = (typeof REPORT_PERIODS)[number]

/** Partes del reporte que se habilitan por plan. */
export type ReportSection = 'summary' | 'daily' | 'weekday' | 'hours' | 'segments' | 'insights' | 'progress' | 'cards'

const PLAN_ORDER: PlanSlug[] = ['free', 'basic', 'pro', 'premium']
export const PLAN_LABEL: Record<PlanSlug, string> = { free: 'Gratis', basic: 'Básico', pro: 'Pro', premium: 'Premium' }

// Qué ve cada plan. Cada plan incluye todo lo del anterior.
const SECTION_MIN_PLAN: Record<ReportSection, PlanSlug> = {
  summary: 'free',
  daily: 'free',
  weekday: 'basic',
  hours: 'basic',
  segments: 'basic',
  insights: 'pro',
  progress: 'pro',
  cards: 'pro',
}
const PERIOD_MIN_PLAN: Record<ReportPeriod, PlanSlug> = { 7: 'free', 30: 'basic', 90: 'pro', 365: 'premium' }
const EXPORT_MIN_PLAN: PlanSlug = 'pro'

function normPlan(plan: string): PlanSlug {
  const p = (plan ?? '').toLowerCase().trim() as PlanSlug
  return PLAN_ORDER.includes(p) ? p : 'free'
}
const atLeast = (plan: PlanSlug, min: PlanSlug) => PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(min)

/** Lo que el plan permite ver en los reportes, y desde qué plan se desbloquea cada cosa. */
export function reportAccess(rawPlan: string) {
  const plan = normPlan(rawPlan)
  return {
    plan,
    planLabel: PLAN_LABEL[plan],
    periods: REPORT_PERIODS.filter((d) => atLeast(plan, PERIOD_MIN_PLAN[d])) as ReportPeriod[],
    sections: (Object.keys(SECTION_MIN_PLAN) as ReportSection[]).filter((k) => atLeast(plan, SECTION_MIN_PLAN[k])),
    canExport: atLeast(plan, EXPORT_MIN_PLAN),
    /** Plan mínimo de cada periodo / sección / exportar, para mostrar el candado con su nombre. */
    unlocks: {
      periods: Object.fromEntries(REPORT_PERIODS.map((d) => [d, PERIOD_MIN_PLAN[d]])) as Record<ReportPeriod, PlanSlug>,
      sections: SECTION_MIN_PLAN,
      export: EXPORT_MIN_PLAN,
    },
  }
}
export type ReportAccess = ReturnType<typeof reportAccess>

/** Qué incluyen los reportes en cada plan (para la tabla "Reportes por plan"). */
export const PLAN_REPORT_FEATURES: { plan: PlanSlug; label: string; items: string[] }[] = [
  { plan: 'free', label: 'Gratis', items: ['Últimos 7 días', 'Sellos, clientes nuevos, premios y retorno', 'Sellos por día'] },
  { plan: 'basic', label: 'Básico', items: ['Hasta 30 días', 'Días y horas con más visitas', 'Clientes activos, en riesgo e inactivos'] },
  { plan: 'pro', label: 'Pro', items: ['Hasta 90 días', 'Recomendaciones automáticas', 'Progreso hacia el premio y tarjetas más usadas', 'Exportar CSV'] },
  { plan: 'premium', label: 'Premium', items: ['Último año completo (por mes)', 'Todo lo de Pro'] },
]

/** Periodo pedido si el plan lo permite; si no, el más largo que tenga (máx. 30 por defecto). */
export function parsePeriod(raw: string | string[] | undefined, plan: string): ReportPeriod {
  const n = Number(Array.isArray(raw) ? raw[0] : raw)
  const { periods } = reportAccess(plan)
  if ((periods as number[]).includes(n)) return n as ReportPeriod
  return periods.includes(30) ? 30 : periods[periods.length - 1]
}

/** Quita del reporte lo que el plan no incluye: el servidor nunca manda datos bloqueados. */
export function redactReport(r: BusinessReport, access: ReportAccess): BusinessReport {
  const has = (k: ReportSection) => access.sections.includes(k)
  return {
    ...r,
    by_weekday: has('weekday') ? r.by_weekday : [],
    by_hour: has('hours') ? r.by_hour : [],
    segments: has('segments') ? r.segments : { active: 0, at_risk: 0, inactive: 0 },
    by_card: has('cards') ? r.by_card : [],
    progress: has('progress') ? r.progress : { p0_25: 0, p25_50: 0, p50_75: 0, p75_100: 0, ready: 0, closed: 0 },
  }
}

type Counts = {
  stamps: number
  rewards: number
  new_customers: number
  active_customers: number
  returning_customers: number
}

export interface BusinessReport {
  days: number
  generated_at: string
  summary: Counts & { total_customers: number; avg_visits: number }
  previous: Counts
  segments: { active: number; at_risk: number; inactive: number }
  daily: { date: string; stamps: number; rewards: number; new_customers: number }[]
  by_weekday: { dow: number; stamps: number }[]
  by_hour: { hour: number; stamps: number }[]
  by_card: {
    id: string
    name: string
    stamps_required: number
    is_active: boolean
    customers: number
    stamps: number
    rewards: number
    ready_to_claim: number
    near_reward: number
    avg_progress_pct: number
  }[]
  progress: { p0_25: number; p25_50: number; p50_75: number; p75_100: number; ready: number; closed: number }
}

/** Negocio del usuario autenticado, o null si no hay sesión o no tiene negocio. */
export async function getOwnBusiness() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data: business } = await supabase
    .from('businesses')
    .select('id, name, plan')
    .eq('owner_id', user.id)
    .single()
  return business ?? null
}

/** businessId debe venir de getOwnBusiness(), nunca del cliente. */
export async function getBusinessReport(businessId: string, days: ReportPeriod): Promise<BusinessReport | null> {
  const service = createServiceClient()
  const { data, error } = await service.rpc('get_business_report', { p_business_id: businessId, p_days: days })
  if (error) {
    console.error('[get_business_report]', error.message)
    return null
  }
  return data as unknown as BusinessReport
}

/** Variación % frente al periodo anterior; null si antes era 0 (no hay con qué comparar). */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

export function returnRate(c: Pick<Counts, 'active_customers' | 'returning_customers'>): number {
  return c.active_customers > 0 ? Math.round((c.returning_customers / c.active_customers) * 100) : 0
}

/** CSV con separador ";" (Excel en español) y BOM para que abra bien las tildes. */
export function reportToCsv(r: BusinessReport, businessName: string): string {
  const esc = (v: string | number | boolean) => {
    const s = String(v)
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  // Evita que un nombre que empiece por =, +, - o @ se interprete como fórmula en Excel.
  const safeText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s)
  const line = (...cells: (string | number | boolean)[]) => cells.map(esc).join(';')
  const DOW = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

  const rows: string[] = [
    line('Reporte Fidelitap', safeText(businessName)),
    line('Periodo (días)', r.days),
    line('Generado', r.generated_at),
    '',
    line('Resumen', 'Periodo actual', 'Periodo anterior'),
    line('Sellos', r.summary.stamps, r.previous.stamps),
    line('Premios canjeados', r.summary.rewards, r.previous.rewards),
    line('Clientes nuevos', r.summary.new_customers, r.previous.new_customers),
    line('Clientes que visitaron', r.summary.active_customers, r.previous.active_customers),
    line('Clientes que regresaron (2+ días)', r.summary.returning_customers, r.previous.returning_customers),
    line('Tasa de retorno %', returnRate(r.summary), returnRate(r.previous)),
    line('Clientes en total', r.summary.total_customers, ''),
    '',
    line('Segmento', 'Clientes'),
    line('Activos (≤30 días)', r.segments.active),
    line('En riesgo (31-60 días)', r.segments.at_risk),
    line('Inactivos (>60 días)', r.segments.inactive),
    '',
    line('Fecha', 'Sellos', 'Premios', 'Clientes nuevos'),
    ...r.daily.map((d) => line(d.date, d.stamps, d.rewards, d.new_customers)),
    '',
    line('Día de la semana', 'Sellos'),
    ...r.by_weekday.map((d) => line(DOW[d.dow], d.stamps)),
    '',
    line('Hora', 'Sellos'),
    ...r.by_hour.map((h) => line(`${String(h.hour).padStart(2, '0')}:00`, h.stamps)),
    '',
    line('Tarjeta', 'Sellos requeridos', 'Activa', 'Clientes', 'Sellos', 'Premios', 'Listos para canjear', 'A 1-2 sellos', 'Progreso promedio %'),
    ...r.by_card.map((c) =>
      line(safeText(c.name), c.stamps_required, c.is_active ? 'Sí' : 'No', c.customers, c.stamps, c.rewards, c.ready_to_claim, c.near_reward, c.avg_progress_pct)
    ),
  ]
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}
