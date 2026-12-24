// Lógica de estado de las suscripciones automáticas. Sin 'server-only' ni llamadas a
// MercadoPago a propósito: recibe los objetos ya consultados y el cliente de Supabase,
// así se puede probar contra la base local sin tocar la API de MercadoPago.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type Db = SupabaseClient<Database>

export const PAID_PLANS = ['basic', 'pro', 'premium'] as const
export type PaidPlan = typeof PAID_PLANS[number]

// Días extra tras la fecha de corte mientras MercadoPago reintenta un cobro fallido.
export const PAST_DUE_GRACE_DAYS = 3
const DAY_MS = 86_400_000

export type MpPreapproval = {
  id: string
  status: string
  external_reference?: string | null
  next_payment_date?: string | null
  auto_recurring?: { free_trial?: { frequency?: number; frequency_type?: string } | null } | null
}

export type MpAuthorizedPayment = {
  id: number | string
  preapproval_id: string
  status?: string
  transaction_amount?: number
  payment?: { id?: number | string; status?: string } | null
}

export type Billing = 'monthly' | 'annual'

// Prueba gratis del plan anual: MercadoPago no cobra hasta pasados estos días, y quien cancela
// antes no paga nada. Una sola vez por negocio (evento 'annual_trial_started').
export const ANNUAL_TRIAL_DAYS = 5

export async function annualTrialAvailable(db: Db, businessId: string): Promise<boolean> {
  const { count, error } = await db.from('payment_events').select('id', { count: 'exact', head: true })
    .eq('business_id', businessId).eq('event_type', 'annual_trial_started')
  if (error) return false
  return (count ?? 0) === 0
}

// ¿Esta suscripción anual empezó con prueba gratis? MercadoPago lo dice en auto_recurring;
// por si no lo devuelve, también cuenta un primer cobro programado a menos de 10 días.
function startsWithTrial(pre: MpPreapproval, billing: Billing, now: Date): boolean {
  if (billing !== 'annual') return false
  if (pre.auto_recurring?.free_trial?.frequency) return true
  const next = pre.next_payment_date ? new Date(pre.next_payment_date).getTime() : NaN
  return Number.isFinite(next) && next - now.getTime() < 10 * DAY_MS
}

// `${businessId}:${plan}` (mensual) o `${businessId}:${plan}:annual`.
export function parseExternalReference(ref?: string | null): { businessId: string; plan: PaidPlan; billing: Billing } | null {
  if (!ref?.includes(':')) return null
  const [businessId, plan, period] = ref.split(':')
  if (!businessId || !PAID_PLANS.includes(plan as PaidPlan)) return null
  return { businessId, plan: plan as PaidPlan, billing: period === 'annual' ? 'annual' : 'monthly' }
}

// Fecha hasta la que el plan queda pagado. Si MercadoPago ya programó el próximo cobro
// (más de 2 días adelante) esa es la fecha de corte; si no (primer cobro en curso) se
// asume un ciclo completo: 30 días, o 365 si la suscripción es anual.
export function computePeriodEnd(nextPaymentDate: string | null | undefined, now = new Date(), billing: Billing = 'monthly'): Date {
  const next = nextPaymentDate ? new Date(nextPaymentDate) : null
  if (next && !Number.isNaN(next.getTime()) && next.getTime() > now.getTime() + 2 * DAY_MS) return next
  return new Date(now.getTime() + (billing === 'annual' ? 365 : 30) * DAY_MS)
}

const BIZ_COLUMNS = 'id, plan, subscription_status, subscription_end_date, mp_preapproval_id'

async function findBusiness(db: Db, preapprovalId: string, externalReference?: string | null) {
  const { data: bySub } = await db.from('businesses').select(BIZ_COLUMNS).eq('mp_preapproval_id', preapprovalId).maybeSingle()
  if (bySub) return bySub
  const ref = parseExternalReference(externalReference)
  if (!ref) return null
  const { data: byRef } = await db.from('businesses').select(BIZ_COLUMNS).eq('id', ref.businessId).maybeSingle()
  return byRef
}

type Deps = {
  cancelOldSubscription: (preapprovalId: string) => Promise<void>
  now?: Date
}

// Notificación "subscription_preapproval": cambió el estado de la suscripción.
export async function applyPreapproval(db: Db, pre: MpPreapproval, deps: Deps): Promise<string> {
  const now = deps.now ?? new Date()
  const biz = await findBusiness(db, pre.id, pre.external_reference)
  if (!biz) return 'no-business'
  const ref = parseExternalReference(pre.external_reference)

  if (pre.status === 'authorized') {
    if (!ref) return 'no-plan'
    const changed = biz.mp_preapproval_id !== pre.id

    // Cambio de plan: la suscripción anterior deja de cobrar para no cobrar doble.
    if (biz.mp_preapproval_id && biz.mp_preapproval_id !== pre.id) {
      try {
        await deps.cancelOldSubscription(biz.mp_preapproval_id)
      } catch (err) {
        console.error('[subscriptions] no se pudo cancelar la suscripción anterior', biz.mp_preapproval_id, err)
      }
    }

    await db.from('businesses').update({
      plan: ref.plan,
      subscription_status: 'active',
      mp_preapproval_id: pre.id,
      subscription_end_date: computePeriodEnd(pre.next_payment_date, now, ref.billing).toISOString(),
    }).eq('id', biz.id)

    if (changed) {
      await db.from('payment_events').insert({
        business_id: biz.id, mp_preapproval_id: pre.id, event_type: 'subscription_created',
        plan_slug: ref.plan, status: 'authorized',
      })
      if (startsWithTrial(pre, ref.billing, now)) {
        await db.from('payment_events').insert({
          business_id: biz.id, mp_preapproval_id: pre.id, event_type: 'annual_trial_started',
          plan_slug: ref.plan, status: 'trial',
        })
        return 'trial-started'
      }
    }
    return 'activated'
  }

  // Cancelada/pausada: solo importa si es la suscripción vigente del negocio (no una
  // anterior que reemplazamos nosotros).
  if (biz.mp_preapproval_id !== pre.id) return 'ignored-other-subscription'

  if (pre.status === 'cancelled') {
    if (biz.subscription_status === 'pending_cancel' || biz.subscription_status === 'canceled') return 'already-cancelled'
    const end = biz.subscription_end_date && new Date(biz.subscription_end_date) > now ? biz.subscription_end_date : now.toISOString()
    await db.from('businesses').update({ subscription_status: 'pending_cancel', subscription_end_date: end }).eq('id', biz.id)
    await db.from('payment_events').insert({
      business_id: biz.id, mp_preapproval_id: pre.id, event_type: 'subscription_cancelled',
      plan_slug: biz.plan, status: 'pending_cancel',
    })
    return 'cancelled'
  }

  if (pre.status === 'paused') {
    await db.from('businesses').update({ subscription_status: 'past_due' }).eq('id', biz.id)
    return 'paused'
  }

  return 'ignored'
}

// Notificación "subscription_authorized_payment": se intentó un cobro (mensual o anual).
export async function applyAuthorizedPayment(
  db: Db,
  ap: MpAuthorizedPayment,
  pre: MpPreapproval,
  deps: {
    now?: Date
    cancelOldSubscription?: (preapprovalId: string) => Promise<void>
    /** Aviso por correo al negocio (cobro fallido). */
    notifyPaymentFailed?: (businessId: string) => Promise<void>
  } = {},
): Promise<string> {
  const now = deps.now ?? new Date()
  const biz = await findBusiness(db, ap.preapproval_id, pre.external_reference)
  if (!biz) return 'no-business'
  const ref = parseExternalReference(pre.external_reference)
  const paymentId = ap.payment?.id != null ? String(ap.payment.id) : null
  const paymentStatus = ap.payment?.status
  const amount = ap.transaction_amount != null ? Math.round(ap.transaction_amount) : null

  const alreadyLogged = async (status: string) => {
    if (!paymentId) return false
    const { data } = await db.from('payment_events').select('id').eq('mp_payment_id', paymentId).eq('status', status).maybeSingle()
    return !!data
  }

  if (paymentStatus === 'approved') {
    if (await alreadyLogged('approved')) return 'duplicate'
    // Si el cliente ya canceló, un cobro que se procesó tarde no debe reactivar el plan.
    const cancelled = biz.subscription_status === 'pending_cancel' || biz.subscription_status === 'canceled'
    if (!cancelled) {
      await db.from('businesses').update({
        ...(ref ? { plan: ref.plan } : {}),
        subscription_status: 'active',
        mp_preapproval_id: ap.preapproval_id,
        subscription_end_date: computePeriodEnd(pre.next_payment_date, now, ref?.billing).toISOString(),
      }).eq('id', biz.id)
    }
    await db.from('payment_events').insert({
      business_id: biz.id, mp_payment_id: paymentId, mp_preapproval_id: ap.preapproval_id,
      event_type: 'payment_success', plan_slug: ref?.plan ?? biz.plan, amount_cop: amount, status: 'approved',
    })
    return cancelled ? 'approved-after-cancel' : 'renewed'
  }

  if (paymentStatus === 'refunded' || paymentStatus === 'charged_back') {
    if (!paymentId) return 'ignored'
    return applyRefund(db, {
      id: paymentId, status: paymentStatus, preapproval_id: ap.preapproval_id,
      external_reference: pre.external_reference, transaction_amount: ap.transaction_amount,
    }, { cancelOldSubscription: deps.cancelOldSubscription ?? (async () => {}), now })
  }

  if (paymentStatus === 'rejected' || paymentStatus === 'cancelled' || ap.status === 'recycling') {
    const status = paymentStatus ?? 'recycling'
    if (await alreadyLogged(status)) return 'duplicate'
    if (biz.subscription_status === 'active') {
      await db.from('businesses').update({ subscription_status: 'past_due' }).eq('id', biz.id)
    }
    await db.from('payment_events').insert({
      business_id: biz.id, mp_payment_id: paymentId, mp_preapproval_id: ap.preapproval_id,
      event_type: 'payment_failed', plan_slug: ref?.plan ?? biz.plan, amount_cop: amount, status,
    })
    if (biz.subscription_status !== 'pending_cancel' && biz.subscription_status !== 'canceled') {
      await deps.notifyPaymentFailed?.(biz.id)
    }
    return 'payment-failed'
  }

  return 'ignored'
}

export type MpRefundedPayment = {
  id: number | string
  status?: string
  preapproval_id?: string | null
  external_reference?: string | null
  transaction_amount?: number
}

// Un cobro devuelto por completo (reembolso de los 5 días hábiles del anual, o contracargo):
// el negocio pasa a Free de inmediato y se cancela la suscripción para que no vuelva a cobrar.
// Solo si el cobro es de la suscripción vigente: devolver un cobro de una suscripción vieja
// (por ejemplo, la mensual que se cambió a anual) no le quita el plan que tiene ahora.
// Un reembolso parcial deja el pago en 'approved' y no llega aquí.
export async function applyRefund(db: Db, payment: MpRefundedPayment, deps: Deps): Promise<string> {
  if (payment.status !== 'refunded' && payment.status !== 'charged_back') return 'ignored'
  const ref = parseExternalReference(payment.external_reference)
  const biz = await findBusiness(db, payment.preapproval_id ?? '', payment.external_reference)
  if (!biz) return 'no-business'
  const paymentId = String(payment.id)
  const { data: logged } = await db.from('payment_events').select('id')
    .eq('mp_payment_id', paymentId).eq('status', payment.status).maybeSingle()
  if (logged) return 'duplicate'

  const current = !payment.preapproval_id || !biz.mp_preapproval_id || payment.preapproval_id === biz.mp_preapproval_id
  if (current) {
    if (biz.mp_preapproval_id) {
      try { await deps.cancelOldSubscription(biz.mp_preapproval_id) } catch (err) {
        console.error('[subscriptions] no se pudo cancelar tras el reembolso', biz.mp_preapproval_id, err)
      }
    }
    await db.from('businesses').update({
      plan: 'free', subscription_status: 'canceled', subscription_end_date: new Date(deps.now ?? Date.now()).toISOString(),
    }).eq('id', biz.id)
  }
  await db.from('payment_events').insert({
    business_id: biz.id, mp_payment_id: paymentId, mp_preapproval_id: payment.preapproval_id ?? null,
    event_type: 'payment_refunded', plan_slug: ref?.plan ?? biz.plan,
    amount_cop: payment.transaction_amount != null ? Math.round(payment.transaction_amount) : null,
    status: payment.status,
  })
  return current ? 'refunded-downgraded' : 'refunded-old-subscription'
}

// Cron: baja a Free los negocios cuyo periodo pagado ya terminó.
//  - pending_cancel: el cliente canceló; pierde el plan al llegar la fecha de corte.
//  - past_due: el cobro falló; se le da PAST_DUE_GRACE_DAYS días extra mientras MP reintenta.
export async function findExpiredBusinessIds(db: Db, now = new Date()): Promise<{ ids: string[]; error: boolean }> {
  const pastDueCutoff = new Date(now.getTime() - PAST_DUE_GRACE_DAYS * DAY_MS).toISOString()
  const [cancelled, pastDue] = await Promise.all([
    db.from('businesses').select('id').eq('subscription_status', 'pending_cancel').lt('subscription_end_date', now.toISOString()),
    db.from('businesses').select('id').eq('subscription_status', 'past_due').lt('subscription_end_date', pastDueCutoff),
  ])
  if (cancelled.error || pastDue.error) return { ids: [], error: true }
  return { ids: [...(cancelled.data ?? []), ...(pastDue.data ?? [])].map((b) => b.id), error: false }
}
