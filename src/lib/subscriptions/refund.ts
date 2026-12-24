// Reembolso del pago anual dentro de los 5 días hábiles siguientes al cobro (Términos, sección
// 3, "Pago anual"). Sin 'server-only' ni llamadas directas a MercadoPago: recibe el cliente de
// Supabase y las funciones de MercadoPago, así se prueba contra la base local
// (refund.test.ts) sin cobrar ni devolver plata de verdad.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { billingFromAmount, isPaidPlan } from '@/lib/plan-pricing'

type Db = SupabaseClient<Database>

export const REFUND_BUSINESS_DAYS = 5

/**
 * Botón "Cancelar y recibir reembolso" en Ajustes → Suscripción. Apagado por decisión del
 * negocio: por ahora el reembolso se pide a soporte y se hace a mano
 * (docs/reembolso-anual.md). Con false, la pantalla muestra el plazo y el correo de soporte,
 * y POST /api/subscriptions/refund responde 403. Encenderlo no necesita nada más.
 */
export const SELF_SERVICE_REFUND = false
const TZ_OFFSET_MS = 5 * 3_600_000 // Colombia: UTC-5 todo el año (sin horario de verano).

// ---------- Días hábiles en Colombia ----------

/** Domingo de Pascua (algoritmo de Meeus/Butcher), como fecha UTC. */
function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(Date.UTC(year, month - 1, day))
}
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000)
const nextMonday = (d: Date) => addDays(d, (8 - d.getUTCDay()) % 7) // lunes se queda igual
const key = (d: Date) => d.toISOString().slice(0, 10)

/** Festivos de Colombia (Ley 51 de 1983, "Ley Emiliani") del año, como 'YYYY-MM-DD'. */
export function colombianHolidays(year: number): Set<string> {
  const fixed = [[1, 1], [5, 1], [7, 20], [8, 7], [12, 8], [12, 25]]
  const moved = [[1, 6], [3, 19], [6, 29], [8, 15], [10, 12], [11, 1], [11, 11]]
  const e = easter(year)
  const days = [
    ...fixed.map(([m, d]) => new Date(Date.UTC(year, m - 1, d))),
    ...moved.map(([m, d]) => nextMonday(new Date(Date.UTC(year, m - 1, d)))),
    addDays(e, -3), // Jueves Santo
    addDays(e, -2), // Viernes Santo
    nextMonday(addDays(e, 39)), // Ascensión
    nextMonday(addDays(e, 60)), // Corpus Christi
    nextMonday(addDays(e, 68)), // Sagrado Corazón
  ]
  return new Set(days.map(key))
}

function isBusinessDay(d: Date): boolean {
  const dow = d.getUTCDay()
  return dow !== 0 && dow !== 6 && !colombianHolidays(d.getUTCFullYear()).has(key(d))
}

/**
 * Último momento para pedir el reembolso: fin del 5.º día hábil (hora Colombia) después del día
 * del cobro. Ej.: un cobro del viernes 8 de enero de 2027 da hasta el lunes 18 a las 23:59:59
 * (el lunes 11 es festivo de Reyes y los fines de semana no cuentan).
 */
export function refundDeadline(chargedAt: Date): Date {
  // Día del cobro en Colombia, como fecha UTC a medianoche.
  const local = new Date(chargedAt.getTime() - TZ_OFFSET_MS)
  let day = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()))
  let counted = 0
  while (counted < REFUND_BUSINESS_DAYS) {
    day = addDays(day, 1)
    if (isBusinessDay(day)) counted++
  }
  // Fin de ese día en Colombia = medianoche del día siguiente en Colombia, en UTC.
  return new Date(addDays(day, 1).getTime() + TZ_OFFSET_MS - 1)
}

// ---------- Reembolso ----------

export type RefundDeps = {
  /** Devuelve el total de un cobro en MercadoPago. Debe ser idempotente por pago. */
  refundPayment: (paymentId: string) => Promise<void>
  /** Cancela la suscripción (renovación) en MercadoPago. */
  cancelSubscription: (preapprovalId: string) => Promise<void>
  now?: Date
  /** Cuándo lo pidió el negocio (reembolso manual por soporte); por defecto, ahora. */
  requestedAt?: Date
}

export type RefundCheck =
  | { eligible: true; paymentId: string; amount: number; plan: string; deadline: Date }
  | { eligible: false; reason: string; deadline?: Date }

/** ¿Este negocio puede pedir hoy el reembolso de su último cobro anual? */
export async function checkAnnualRefund(db: Db, businessId: string, now = new Date()): Promise<RefundCheck> {
  const { data: biz } = await db.from('businesses').select('plan').eq('id', businessId).maybeSingle()
  if (!biz || !isPaidPlan(biz.plan)) return { eligible: false, reason: 'No tienes un plan pago.' }

  const { data: pay } = await db
    .from('payment_events')
    .select('mp_payment_id, amount_cop, plan_slug, created_at')
    .eq('business_id', businessId)
    .eq('event_type', 'payment_success')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!pay?.mp_payment_id || !pay.amount_cop || !pay.plan_slug || !isPaidPlan(pay.plan_slug)) {
    return { eligible: false, reason: 'No encontramos un cobro para reembolsar.' }
  }
  if (billingFromAmount(pay.plan_slug, pay.amount_cop) !== 'annual') {
    return { eligible: false, reason: 'El reembolso aplica solo al pago anual.' }
  }

  const { data: done } = await db
    .from('payment_events')
    .select('id')
    .eq('business_id', businessId)
    .eq('event_type', 'payment_refunded')
    .eq('mp_payment_id', pay.mp_payment_id)
    .maybeSingle()
  if (done) return { eligible: false, reason: 'Este cobro ya fue reembolsado.' }

  const deadline = refundDeadline(new Date(pay.created_at))
  if (now > deadline) {
    return { eligible: false, reason: 'Ya pasaron los 5 días hábiles para pedir el reembolso.', deadline }
  }
  return { eligible: true, paymentId: pay.mp_payment_id, amount: pay.amount_cop, plan: pay.plan_slug, deadline }
}

export type RefundResult =
  | { ok: true; amount: number }
  | { ok: false; error: string; status: number }

/**
 * Cancela la renovación y devuelve el total del último cobro anual; la cuenta pasa a Gratis.
 * Orden pensado para que un fallo nunca deje al negocio sin plan y sin su plata:
 *  1. Cancelar la renovación en MercadoPago (si falla, no se toca nada).
 *  2. Devolver el cobro (si falla, la renovación ya quedó cancelada y el plan sigue hasta fin
 *     de año; puede volver a intentarlo).
 *  3. Solo entonces: plan Gratis y registro del reembolso.
 */
export async function requestAnnualRefund(db: Db, businessId: string, deps: RefundDeps): Promise<RefundResult> {
  const now = deps.now ?? new Date()
  const check = await checkAnnualRefund(db, businessId, deps.requestedAt ?? now)
  if (!check.eligible) return { ok: false, error: check.reason, status: 400 }

  const { data: biz } = await db
    .from('businesses')
    .select('subscription_status, subscription_end_date, mp_preapproval_id')
    .eq('id', businessId)
    .single()
  if (!biz) return { ok: false, error: 'Negocio no encontrado', status: 404 }

  const alreadyCancelled = biz.subscription_status === 'pending_cancel' || biz.subscription_status === 'canceled'
  if (!alreadyCancelled && biz.mp_preapproval_id) {
    try {
      await deps.cancelSubscription(biz.mp_preapproval_id)
    } catch (err) {
      console.error('[refund] no se pudo cancelar la suscripción', err)
      return { ok: false, error: 'No pudimos cancelar la renovación en MercadoPago. Intenta de nuevo en unos minutos.', status: 502 }
    }
    const end = biz.subscription_end_date && new Date(biz.subscription_end_date) > now ? biz.subscription_end_date : now.toISOString()
    await db.from('businesses').update({ subscription_status: 'pending_cancel', subscription_end_date: end }).eq('id', businessId)
    await db.from('payment_events').insert({
      business_id: businessId, mp_preapproval_id: biz.mp_preapproval_id, event_type: 'subscription_cancelled',
      plan_slug: check.plan, status: 'pending_cancel',
    })
  }

  try {
    await deps.refundPayment(check.paymentId)
  } catch (err) {
    console.error('[refund] MercadoPago no hizo el reembolso', err)
    return {
      ok: false,
      error: biz.mp_preapproval_id || alreadyCancelled
        ? 'Cancelamos la renovación, pero MercadoPago no hizo el reembolso. Intenta de nuevo en unos minutos o escríbenos.'
        : 'MercadoPago no hizo el reembolso. Intenta de nuevo en unos minutos o escríbenos.',
      status: 502,
    }
  }

  await db.from('businesses').update({
    plan: 'free', subscription_status: 'canceled', subscription_end_date: now.toISOString(),
  }).eq('id', businessId)
  await db.from('payment_events').insert({
    business_id: businessId, mp_payment_id: check.paymentId, mp_preapproval_id: biz.mp_preapproval_id,
    event_type: 'payment_refunded', plan_slug: check.plan, amount_cop: check.amount, status: 'refunded',
  })
  return { ok: true, amount: check.amount }
}
