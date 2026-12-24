// Prueba gratis del plan anual: al autorizar el pago anual en MercadoPago el primer cobro se
// programa ANNUAL_TRIAL_DAYS días después (auto_recurring.start_date). Durante esos días el
// negocio tiene el plan activo y puede cancelar sin pagar nada; si no cancela, MercadoPago
// cobra el año ese día. Una sola prueba por negocio.
// Sin 'server-only' ni llamadas a MercadoPago, para probarlo contra la base local (trial.test.ts).
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type Db = SupabaseClient<Database>

export const ANNUAL_TRIAL_DAYS = 5
const DAY_MS = 86_400_000

/** Fecha del primer cobro de una suscripción anual con prueba. */
export function trialChargeDate(now = new Date()): Date {
  return new Date(now.getTime() + ANNUAL_TRIAL_DAYS * DAY_MS)
}

/**
 * ¿La suscripción anual recién autorizada está en prueba? Lo está si MercadoPago programó el
 * primer cobro en los próximos días (más de 2 y menos de 30) y todavía no hay cobros
 * aprobados de esa suscripción.
 */
export function looksLikeTrial(nextPaymentDate: string | null | undefined, now = new Date()): boolean {
  if (!nextPaymentDate) return false
  const t = new Date(nextPaymentDate).getTime()
  if (Number.isNaN(t)) return false
  return t > now.getTime() + 2 * DAY_MS && t < now.getTime() + 30 * DAY_MS
}

/** ¿Este negocio ya usó (o tiene en curso) su prueba del plan anual? */
export async function hasUsedAnnualTrial(db: Db, businessId: string): Promise<boolean> {
  const { data } = await db
    .from('payment_events')
    .select('id')
    .eq('business_id', businessId)
    .eq('event_type', 'trial_started')
    .limit(1)
  return (data?.length ?? 0) > 0
}

/**
 * Prueba en curso: la última prueba del negocio, si es del plan actual y todavía no hubo un
 * cobro aprobado después de empezarla. Devuelve cuándo se cobra (o termina, si canceló).
 */
export async function getActiveTrial(
  db: Db,
  businessId: string,
  plan: string,
  subscriptionEndDate: string | null,
): Promise<{ chargeDate: string } | null> {
  const { data: trial } = await db
    .from('payment_events')
    .select('created_at, plan_slug, mp_preapproval_id')
    .eq('business_id', businessId)
    .eq('event_type', 'trial_started')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!trial || trial.plan_slug !== plan || !subscriptionEndDate) return null

  const { data: paid } = await db
    .from('payment_events')
    .select('id')
    .eq('business_id', businessId)
    .eq('event_type', 'payment_success')
    .eq('status', 'approved')
    .gt('created_at', trial.created_at)
    .limit(1)
  if ((paid?.length ?? 0) > 0) return null
  if (new Date(subscriptionEndDate).getTime() < Date.now()) return null
  return { chargeDate: subscriptionEndDate }
}
