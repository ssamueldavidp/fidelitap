// Avisos por correo de cobros y fin de plan. Sin 'server-only': recibe el cliente de Supabase y
// la función que envía el correo, así se prueba contra la base local sin enviar nada.
// Cada aviso queda en payment_events ('notice_<tipo>') y no se repite en NOTICE_COOLDOWN_DAYS.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { PAST_DUE_GRACE_DAYS } from './apply'

type Db = SupabaseClient<Database>
export type NoticeKind = 'payment_failed' | 'downgrade_soon' | 'downgraded' | 'cancel_ending'
export type NoticeTarget = { email: string; businessName: string; plan: string; endDate: string | null }
export type SendNotice = (kind: NoticeKind, to: NoticeTarget) => Promise<void>

const DAY_MS = 86_400_000
export const NOTICE_COOLDOWN_DAYS = 5
// Quien canceló recibe el recordatorio cuando le quedan entre 2 y 3 días de plan.
export const CANCEL_REMINDER_DAYS = 3

/** Envía un aviso si no se envió el mismo hace poco. Devuelve si lo envió. */
export async function notifyBusiness(
  db: Db, businessId: string, kind: NoticeKind, send: SendNotice,
  opts: { now?: Date; plan?: string } = {},
): Promise<boolean> {
  const now = opts.now ?? new Date()
  const since = new Date(now.getTime() - NOTICE_COOLDOWN_DAYS * DAY_MS).toISOString()
  const { count } = await db.from('payment_events').select('id', { count: 'exact', head: true })
    .eq('business_id', businessId).eq('event_type', `notice_${kind}`).gte('created_at', since)
  if ((count ?? 0) > 0) return false

  const { data: biz } = await db.from('businesses')
    .select('name, email, plan, subscription_end_date').eq('id', businessId).maybeSingle()
  if (!biz?.email) return false

  // Se registra antes de enviar: si el envío falla no se reintenta en bucle en el mismo día.
  await db.from('payment_events').insert({
    business_id: businessId, event_type: `notice_${kind}`, plan_slug: opts.plan ?? biz.plan, status: 'sent',
  })
  try {
    await send(kind, { email: biz.email, businessName: biz.name, plan: opts.plan ?? biz.plan, endDate: biz.subscription_end_date })
  } catch (err) {
    console.error('[notices] no se pudo enviar', kind, businessId, err)
  }
  return true
}

/**
 * Avisos programados del día (los llama el cron diario):
 *  - downgrade_soon: cobro fallido y mañana se acaban los días de gracia.
 *  - cancel_ending: canceló y a su plan le quedan CANCEL_REMINDER_DAYS días o menos.
 */
export async function findScheduledNotices(db: Db, now = new Date()): Promise<{ businessId: string; kind: NoticeKind }[]> {
  const grace = PAST_DUE_GRACE_DAYS * DAY_MS
  // past_due baja a Free cuando end_date + gracia < ahora; avisar si eso pasa en las próximas 24 h.
  const soonFrom = new Date(now.getTime() - grace).toISOString()
  const soonTo = new Date(now.getTime() - grace + DAY_MS).toISOString()
  const endingFrom = new Date(now.getTime() + (CANCEL_REMINDER_DAYS - 1) * DAY_MS).toISOString()
  const endingTo = new Date(now.getTime() + CANCEL_REMINDER_DAYS * DAY_MS).toISOString()

  const [soon, ending] = await Promise.all([
    db.from('businesses').select('id').eq('subscription_status', 'past_due')
      .gte('subscription_end_date', soonFrom).lt('subscription_end_date', soonTo),
    db.from('businesses').select('id').eq('subscription_status', 'pending_cancel')
      .gte('subscription_end_date', endingFrom).lt('subscription_end_date', endingTo),
  ])
  return [
    ...(soon.data ?? []).map((b) => ({ businessId: b.id, kind: 'downgrade_soon' as const })),
    ...(ending.data ?? []).map((b) => ({ businessId: b.id, kind: 'cancel_ending' as const })),
  ]
}
