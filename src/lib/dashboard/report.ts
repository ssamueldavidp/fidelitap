import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import type { PlanSlug } from '@/lib/plan-limits'

// Reporte del negocio: solo agregados (sin nombres, emails ni teléfonos de clientes).
// Se calcula en la base con get_business_report (service role) después de comprobar que el
// usuario autenticado es el dueño del negocio.

export const REPORT_PERIODS = [7, 30, 90] as const
export type ReportPeriod = (typeof REPORT_PERIODS)[number]

/** Periodos y exportación según el plan: el gratis ve 7 y 30 días; los pagos, todo. */
export function reportAccess(plan: string) {
  const paid = (['basic', 'pro', 'premium'] as PlanSlug[]).includes(plan as PlanSlug)
  return {
    periods: (paid ? REPORT_PERIODS : [7, 30]) as readonly ReportPeriod[],
    canExport: paid,
  }
}

export function parsePeriod(raw: string | string[] | undefined, plan: string): ReportPeriod {
  const n = Number(Array.isArray(raw) ? raw[0] : raw)
  const { periods } = reportAccess(plan)
  return (periods as readonly number[]).includes(n) ? (n as ReportPeriod) : 30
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
