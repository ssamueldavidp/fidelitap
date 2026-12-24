// Avisos de cobro al dueño: uno cuando falla el cobro y otro cuando la cuenta pasa a Gratis.
// Sin 'server-only': decide a quién avisar con la base (probado en notices.test.ts) y deja
// el envío del correo a quien lo llama.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { PAST_DUE_GRACE_DAYS } from './apply'

type Db = SupabaseClient<Database>
const DAY_MS = 86_400_000

export type BillingContact = { email: string; name: string }

/**
 * Cobro fallido: avisa una sola vez por episodio. Si ya se avisó después del último cobro
 * aprobado, no repite (MercadoPago reintenta varias veces y cada intento llega como un fallo).
 * Devuelve a quién avisar y hasta cuándo tiene para pagar, o null si no hay que avisar.
 */
export async function claimPaymentFailedNotice(
  db: Db,
  businessId: string,
): Promise<(BillingContact & { graceUntil: Date }) | null> {
  const { data: biz } = await db
    .from('businesses')
    .select('email, name, subscription_status, subscription_end_date')
    .eq('id', businessId)
    .maybeSingle()
  if (!biz?.email || biz.subscription_status !== 'past_due') return null

  const { data: lastPaid } = await db
    .from('payment_events')
    .select('created_at')
    .eq('business_id', businessId)
    .eq('event_type', 'payment_success')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  let q = db.from('payment_events').select('id').eq('business_id', businessId).eq('event_type', 'notice_payment_failed')
  if (lastPaid) q = q.gt('created_at', lastPaid.created_at)
  const { data: sent } = await q.limit(1)
  if ((sent?.length ?? 0) > 0) return null

  await db.from('payment_events').insert({ business_id: businessId, event_type: 'notice_payment_failed', status: 'sent' })
  const end = biz.subscription_end_date ? new Date(biz.subscription_end_date) : new Date()
  return { email: biz.email, name: biz.name, graceUntil: new Date(end.getTime() + PAST_DUE_GRACE_DAYS * DAY_MS) }
}

/** Datos para el aviso de paso a Gratis: a quién y qué quedó en pausa. */
export async function movedToFreeNotice(
  db: Db,
  businessId: string,
): Promise<(BillingContact & { pausedCards: number; pausedCustomers: number }) | null> {
  const { data: biz } = await db.from('businesses').select('email, name').eq('id', businessId).maybeSingle()
  if (!biz?.email) return null
  const { data: overage } = await db.rpc('plan_overage', { p_business: businessId })
  const o = (overage ?? {}) as { paused_cards?: number; paused_customers?: number }
  return { email: biz.email, name: biz.name, pausedCards: o.paused_cards ?? 0, pausedCustomers: o.paused_customers ?? 0 }
}
