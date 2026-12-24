// Pruebas de la lógica de suscripciones contra la base de Supabase local.
// Correr: pnpm test:subscriptions  (requiere `supabase start` y .env.local)
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import {
  applyPreapproval, applyAuthorizedPayment, applyRefund, annualTrialAvailable, computePeriodEnd, findExpiredBusinessIds, parseExternalReference,
} from './apply'
import { findScheduledNotices, notifyBusiness, type NoticeKind } from './notices'

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
type Biz = Database['public']['Tables']['businesses']['Row']
type Event = Database['public']['Tables']['payment_events']['Row']

const DAY = 86_400_000
const BIZ_EMAIL = 'owner-free@demo.co'
let bizId = ''
let original: Pick<Biz, 'plan' | 'subscription_status' | 'subscription_end_date' | 'mp_preapproval_id'>
const cancelled: string[] = []
const sent: { kind: NoticeKind; email: string; plan: string }[] = []
const send = async (kind: NoticeKind, to: { email: string; plan: string }) => { sent.push({ kind, email: to.email, plan: to.plan }) }
const deps = {
  cancelOldSubscription: async (id: string) => { cancelled.push(id) },
  notifyPaymentFailed: async (id: string) => { await notifyBusiness(db, id, 'payment_failed', send) },
}

const ref = () => `${bizId}:pro`
const pre = (over: Record<string, unknown> = {}) => ({ id: 'pre-A', status: 'authorized', external_reference: ref(), next_payment_date: null, ...over })
async function biz(): Promise<Biz> {
  const { data } = await db.from('businesses').select('*').eq('id', bizId).single()
  assert.ok(data)
  return data
}
async function events(type: string): Promise<Event[]> {
  const { data } = await db.from('payment_events').select('*').eq('business_id', bizId).eq('event_type', type)
  return data ?? []
}

before(async () => {
  const { data } = await db.from('businesses').select('*').eq('email', BIZ_EMAIL).single()
  assert.ok(data, 'falta el negocio semilla owner-free@demo.co (supabase db reset)')
  bizId = data.id
  original = {
    plan: data.plan, subscription_status: data.subscription_status,
    subscription_end_date: data.subscription_end_date, mp_preapproval_id: data.mp_preapproval_id,
  }
})

beforeEach(async () => {
  cancelled.length = 0
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update({ plan: 'free', subscription_status: 'active', subscription_end_date: null, mp_preapproval_id: null }).eq('id', bizId)
  sent.length = 0
})

after(async () => {
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update(original).eq('id', bizId)
})

test('parseExternalReference solo acepta planes pagos', () => {
  assert.deepEqual(parseExternalReference('abc:pro'), { businessId: 'abc', plan: 'pro', billing: 'monthly' })
  assert.deepEqual(parseExternalReference('abc:pro:annual'), { businessId: 'abc', plan: 'pro', billing: 'annual' })
  assert.equal(parseExternalReference('abc:free'), null)
  assert.equal(parseExternalReference('sin-dos-puntos'), null)
  assert.equal(parseExternalReference(null), null)
})

test('computePeriodEnd: usa el próximo cobro si está lejos, si no un ciclo de 30 días', () => {
  const now = new Date('2026-10-11T12:00:00Z')
  assert.equal(computePeriodEnd('2026-11-10T12:00:00Z', now).toISOString(), '2026-11-10T12:00:00.000Z')
  assert.equal(computePeriodEnd('2026-10-11T13:00:00Z', now).toISOString(), new Date(now.getTime() + 30 * DAY).toISOString())
  assert.equal(computePeriodEnd(null, now).toISOString(), new Date(now.getTime() + 30 * DAY).toISOString())
  assert.equal(computePeriodEnd(null, now, 'annual').toISOString(), new Date(now.getTime() + 365 * DAY).toISOString())
  assert.equal(computePeriodEnd('2027-10-11T12:00:00Z', now, 'annual').toISOString(), '2027-10-11T12:00:00.000Z')
})

test('suscripción autorizada activa el plan con fecha de corte y registra el evento una vez', async () => {
  const next = new Date(Date.now() + 29 * DAY).toISOString()
  assert.equal(await applyPreapproval(db, pre({ next_payment_date: next }), deps), 'activated')
  const b = await biz()
  assert.equal(b.plan, 'pro')
  assert.equal(b.subscription_status, 'active')
  assert.equal(b.mp_preapproval_id, 'pre-A')
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), new Date(next).toISOString())
  await applyPreapproval(db, pre({ next_payment_date: next }), deps)
  assert.equal((await events('subscription_created')).length, 1)
})

test('renovación mensual aprobada extiende la fecha de corte y no se duplica', async () => {
  await applyPreapproval(db, pre(), deps)
  const next = new Date(Date.now() + 30 * DAY).toISOString()
  const ap = { id: 1, preapproval_id: 'pre-A', status: 'processed', transaction_amount: 99900, payment: { id: 777, status: 'approved' } }
  assert.equal(await applyAuthorizedPayment(db, ap, pre({ next_payment_date: next })), 'renewed')
  const b = await biz()
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), new Date(next).toISOString())
  const ev = await events('payment_success')
  assert.equal(ev.length, 1)
  assert.equal(ev[0].amount_cop, 99900)
  assert.equal(await applyAuthorizedPayment(db, ap, pre({ next_payment_date: next })), 'duplicate')
  assert.equal((await events('payment_success')).length, 1)
})

test('cobro rechazado pasa a past_due y un cobro posterior aprobado lo recupera', async () => {
  await applyPreapproval(db, pre(), deps)
  const bad = { id: 2, preapproval_id: 'pre-A', status: 'recycling', transaction_amount: 99900, payment: { id: 800, status: 'rejected' } }
  assert.equal(await applyAuthorizedPayment(db, bad, pre()), 'payment-failed')
  assert.equal((await biz()).subscription_status, 'past_due')
  assert.equal((await events('payment_failed')).length, 1)
  const good = { id: 2, preapproval_id: 'pre-A', status: 'processed', transaction_amount: 99900, payment: { id: 801, status: 'approved' } }
  await applyAuthorizedPayment(db, good, pre({ next_payment_date: new Date(Date.now() + 30 * DAY).toISOString() }))
  assert.equal((await biz()).subscription_status, 'active')
})

test('cambio de plan cancela la suscripción anterior y deja la nueva', async () => {
  await applyPreapproval(db, pre(), deps)
  const upgraded = pre({ id: 'pre-B', external_reference: `${bizId}:premium` })
  assert.equal(await applyPreapproval(db, upgraded, deps), 'activated')
  assert.deepEqual(cancelled, ['pre-A'])
  const b = await biz()
  assert.equal(b.plan, 'premium')
  assert.equal(b.mp_preapproval_id, 'pre-B')
  // El aviso de "cancelada" de la suscripción vieja no debe tocar el plan nuevo.
  assert.equal(await applyPreapproval(db, pre({ status: 'cancelled' }), deps), 'ignored-other-subscription')
  assert.equal((await biz()).subscription_status, 'active')
})

test('pasar de mensual a anual del mismo plan cancela la mensual y deja un año pagado', async () => {
  await applyPreapproval(db, pre(), deps)
  const annual = pre({ id: 'pre-Y', external_reference: `${bizId}:pro:annual` })
  assert.equal(await applyPreapproval(db, annual, deps), 'activated')
  assert.deepEqual(cancelled, ['pre-A'])
  const b = await biz()
  assert.equal(b.mp_preapproval_id, 'pre-Y')
  const days = (new Date(b.subscription_end_date!).getTime() - Date.now()) / DAY
  assert.ok(days > 364 && days < 366, `fecha de corte a ${days} días`)
})

test('cancelar deja el plan hasta la fecha de corte; un cobro tardío no lo reactiva', async () => {
  const next = new Date(Date.now() + 20 * DAY).toISOString()
  await applyPreapproval(db, pre({ next_payment_date: next }), deps)
  assert.equal(await applyPreapproval(db, pre({ status: 'cancelled' }), deps), 'cancelled')
  const b = await biz()
  assert.equal(b.subscription_status, 'pending_cancel')
  assert.equal(b.plan, 'pro')
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), new Date(next).toISOString())
  assert.equal(await applyPreapproval(db, pre({ status: 'cancelled' }), deps), 'already-cancelled')
  const late = { id: 3, preapproval_id: 'pre-A', status: 'processed', payment: { id: 900, status: 'approved' } }
  assert.equal(await applyAuthorizedPayment(db, late, pre()), 'approved-after-cancel')
  assert.equal((await biz()).subscription_status, 'pending_cancel')
})

test('anual con 5 días de prueba: plan activo sin cobro, una sola vez por negocio', async () => {
  const trialEnd = new Date(Date.now() + 5 * DAY).toISOString()
  const annual = (over: Record<string, unknown> = {}) => pre({
    external_reference: `${bizId}:pro:annual`, next_payment_date: trialEnd,
    auto_recurring: { free_trial: { frequency: 5, frequency_type: 'days' } }, ...over,
  })
  assert.equal(await annualTrialAvailable(db, bizId), true)
  assert.equal(await applyPreapproval(db, annual(), deps), 'trial-started')
  let b = await biz()
  assert.equal(b.plan, 'pro')
  assert.equal(b.subscription_status, 'active')
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), trialEnd)
  assert.equal((await events('annual_trial_started')).length, 1)
  assert.equal(await annualTrialAvailable(db, bizId), false)
  // Repetir el aviso no abre otra prueba.
  assert.equal(await applyPreapproval(db, annual(), deps), 'activated')
  assert.equal((await events('annual_trial_started')).length, 1)
  // Termina la prueba y MercadoPago cobra el año: la fecha de corte pasa a un año.
  const yearLater = new Date(Date.now() + 365 * DAY).toISOString()
  const charge = { id: 20, preapproval_id: 'pre-A', status: 'processed', transaction_amount: 1099000, payment: { id: 960, status: 'approved' } }
  assert.equal(await applyAuthorizedPayment(db, charge, annual({ next_payment_date: yearLater })), 'renewed')
  b = await biz()
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), yearLater)
})

test('cancelar durante la prueba: no hay cobro y pasa a Gratis al terminar los 5 días', async () => {
  const trialEnd = new Date(Date.now() + 5 * DAY).toISOString()
  const annual = (over: Record<string, unknown> = {}) => pre({ external_reference: `${bizId}:basic:annual`, next_payment_date: trialEnd, ...over })
  assert.equal(await applyPreapproval(db, annual(), deps), 'trial-started')
  assert.equal(await applyPreapproval(db, annual({ status: 'cancelled' }), deps), 'cancelled')
  const b = await biz()
  assert.equal(b.subscription_status, 'pending_cancel')
  assert.equal(new Date(b.subscription_end_date ?? 0).toISOString(), trialEnd)
  assert.equal((await findExpiredBusinessIds(db, new Date(Date.now() + 4 * DAY))).ids.includes(bizId), false)
  assert.equal((await findExpiredBusinessIds(db, new Date(Date.now() + 6 * DAY))).ids.includes(bizId), true)
  assert.equal((await events('payment_success')).length, 0)
})

test('mensual con primer cobro cercano no cuenta como prueba', async () => {
  const soon = new Date(Date.now() + 5 * DAY).toISOString()
  assert.equal(await applyPreapproval(db, pre({ next_payment_date: soon }), deps), 'activated')
  assert.equal((await events('annual_trial_started')).length, 0)
})

test('reembolso total del anual: pasa a Free ya, cancela la suscripción y no se repite', async () => {
  const annual = (over: Record<string, unknown> = {}) => pre({ external_reference: `${bizId}:pro:annual`, ...over })
  await applyPreapproval(db, annual({ next_payment_date: new Date(Date.now() + 365 * DAY).toISOString() }), deps)
  // El cliente cancela dentro de los 5 días hábiles y Samuel devuelve el cobro en MercadoPago.
  await applyPreapproval(db, annual({ status: 'cancelled' }), deps)
  assert.equal((await biz()).subscription_status, 'pending_cancel')
  cancelled.length = 0
  const refund = { id: 950, status: 'refunded', preapproval_id: 'pre-A', external_reference: `${bizId}:pro:annual`, transaction_amount: 1099000 }
  assert.equal(await applyRefund(db, refund, deps), 'refunded-downgraded')
  const b = await biz()
  assert.equal(b.plan, 'free')
  assert.equal(b.subscription_status, 'canceled')
  assert.deepEqual(cancelled, ['pre-A'])
  assert.equal((await events('payment_refunded')).length, 1)
  assert.equal(await applyRefund(db, refund, deps), 'duplicate')
  // Un aviso tardío de la suscripción cancelada no le devuelve el plan.
  assert.equal(await applyPreapproval(db, annual({ status: 'cancelled' }), deps), 'already-cancelled')
  assert.equal((await biz()).plan, 'free')
})

test('reembolso que llega como cobro de la suscripción (authorized_payment) también baja a Free', async () => {
  await applyPreapproval(db, pre({ external_reference: `${bizId}:pro:annual` }), deps)
  const ap = { id: 7, preapproval_id: 'pre-A', status: 'processed', transaction_amount: 1099000, payment: { id: 951, status: 'refunded' } }
  assert.equal(await applyAuthorizedPayment(db, ap, pre({ external_reference: `${bizId}:pro:annual` }), deps), 'refunded-downgraded')
  assert.equal((await biz()).plan, 'free')
})

test('devolver un cobro de una suscripción vieja no quita el plan actual', async () => {
  await applyPreapproval(db, pre({ id: 'pre-B', external_reference: `${bizId}:premium:annual` }), deps)
  const old = { id: 952, status: 'refunded', preapproval_id: 'pre-A', external_reference: ref(), transaction_amount: 99900 }
  assert.equal(await applyRefund(db, old, deps), 'refunded-old-subscription')
  const b = await biz()
  assert.equal(b.plan, 'premium')
  assert.equal(b.subscription_status, 'active')
})

test('pagos que no son reembolsos se ignoran', async () => {
  await applyPreapproval(db, pre(), deps)
  assert.equal(await applyRefund(db, { id: 953, status: 'approved', preapproval_id: 'pre-A', external_reference: ref() }, deps), 'ignored')
  assert.equal((await biz()).plan, 'pro')
})

test('aviso de cobro fallido: un correo al negocio y no se repite en 5 días', async () => {
  await applyPreapproval(db, pre(), deps)
  const fail = (n: number) => ({ id: n, preapproval_id: 'pre-A', status: 'processed', payment: { id: 970 + n, status: 'rejected' } })
  assert.equal(await applyAuthorizedPayment(db, fail(1), pre(), deps), 'payment-failed')
  assert.equal(await applyAuthorizedPayment(db, fail(2), pre(), deps), 'payment-failed')
  assert.deepEqual(sent.map((m) => [m.kind, m.email]), [['payment_failed', BIZ_EMAIL]])
  assert.equal((await events('notice_payment_failed')).length, 1)
})

test('avisos del día: mañana pasa a Gratis (impago) y su plan termina en 3 días (canceló)', async () => {
  const set = (status: string, endInDays: number) =>
    db.from('businesses').update({ plan: 'pro', subscription_status: status, subscription_end_date: new Date(Date.now() + endInDays * DAY).toISOString() }).eq('id', bizId)
  const due = async () => (await findScheduledNotices(db)).filter((n) => n.businessId === bizId).map((n) => n.kind)

  await set('past_due', -2.5); assert.deepEqual(await due(), ['downgrade_soon'])  // le queda medio día de gracia
  await set('past_due', -1); assert.deepEqual(await due(), [])                  // aún le quedan 2 días
  await set('pending_cancel', 2.5); assert.deepEqual(await due(), ['cancel_ending'])
  await set('pending_cancel', 10); assert.deepEqual(await due(), [])
  await set('active', 2.5); assert.deepEqual(await due(), [])

  await set('pending_cancel', 2.5)
  assert.equal(await notifyBusiness(db, bizId, 'cancel_ending', send), true)
  assert.equal(await notifyBusiness(db, bizId, 'cancel_ending', send), false)
  assert.equal(await notifyBusiness(db, bizId, 'downgraded', send, { plan: 'pro' }), true)
  assert.deepEqual(sent.map((m) => [m.kind, m.plan]), [['cancel_ending', 'pro'], ['downgraded', 'pro']])
})

test('vencimiento: cancelados al llegar la fecha de corte, impagos tras 3 días de gracia', async () => {
  const set = (status: string, daysAgo: number) =>
    db.from('businesses').update({ plan: 'pro', subscription_status: status, subscription_end_date: new Date(Date.now() - daysAgo * DAY).toISOString() }).eq('id', bizId)
  const isExpired = async () => (await findExpiredBusinessIds(db)).ids.includes(bizId)

  await set('pending_cancel', 1); assert.equal(await isExpired(), true)
  await set('pending_cancel', -5); assert.equal(await isExpired(), false)
  await set('past_due', 1); assert.equal(await isExpired(), false)
  await set('past_due', 4); assert.equal(await isExpired(), true)
  await set('active', 10); assert.equal(await isExpired(), false)
})
