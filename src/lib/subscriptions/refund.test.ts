// Pruebas del reembolso del pago anual contra la base de Supabase local. MercadoPago se
// reemplaza por funciones falsas: no se cobra ni se devuelve plata de verdad.
// Correr: pnpm test:refund  (requiere `supabase start` y .env.local)
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { checkAnnualRefund, colombianHolidays, refundDeadline, requestAnnualRefund } from './refund'
import { findExpiredBusinessIds } from './apply'

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
type Biz = Database['public']['Tables']['businesses']['Row']

const BIZ_EMAIL = 'owner-free@demo.co'
let bizId = ''
let original: Pick<Biz, 'plan' | 'subscription_status' | 'subscription_end_date' | 'mp_preapproval_id'>

// MercadoPago falso: registra las llamadas y puede fallar a pedido.
let calls: string[] = []
let failRefund = false
let failCancel = false
const deps = (now: Date) => ({
  now,
  refundPayment: async (id: string) => { calls.push(`refund:${id}`); if (failRefund) throw new Error('MP refund caído') },
  cancelSubscription: async (id: string) => { calls.push(`cancel:${id}`); if (failCancel) throw new Error('MP cancel caído') },
})

const CHARGED = new Date('2027-01-08T15:00:00Z') // viernes 8 de enero de 2027, 10:00 en Colombia
const YEAR_END = '2028-01-08T15:00:00.000Z'

async function biz(): Promise<Biz> {
  const { data } = await db.from('businesses').select('*').eq('id', bizId).single()
  assert.ok(data)
  return data
}
async function events(type: string) {
  const { data } = await db.from('payment_events').select('*').eq('business_id', bizId).eq('event_type', type)
  return data ?? []
}
/** Deja el negocio con un plan pagado y un cobro aprobado de `amount` en la fecha `at`. */
async function paid(plan: 'basic' | 'pro' | 'premium', amount: number, at = CHARGED, paymentId = 'pay-1') {
  await db.from('businesses').update({
    plan, subscription_status: 'active', subscription_end_date: YEAR_END, mp_preapproval_id: 'pre-anual',
  }).eq('id', bizId)
  await db.from('payment_events').insert({
    business_id: bizId, mp_payment_id: paymentId, mp_preapproval_id: 'pre-anual', event_type: 'payment_success',
    plan_slug: plan, amount_cop: amount, status: 'approved', created_at: at.toISOString(),
  })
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
  calls = []; failRefund = false; failCancel = false
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update({ plan: 'free', subscription_status: 'active', subscription_end_date: null, mp_preapproval_id: null }).eq('id', bizId)
})

after(async () => {
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update(original).eq('id', bizId)
})

// ---------- Plazo de 5 días hábiles ----------

test('festivos de Colombia 2027 (Ley Emiliani y Semana Santa)', () => {
  const h = colombianHolidays(2027)
  for (const d of ['2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01', '2027-05-10',
    '2027-05-31', '2027-06-07', '2027-07-05', '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01',
    '2027-11-15', '2027-12-08', '2027-12-25']) {
    assert.ok(h.has(d), `falta el festivo ${d}`)
  }
  assert.equal(h.size, 18)
  assert.ok(!h.has('2027-01-06'), 'Reyes se corre al lunes')
})

test('plazo: cuenta días hábiles, salta fines de semana y festivos, en hora de Colombia', () => {
  // Viernes 8 ene → hábiles: mar 12, mié 13, jue 14, vie 15, lun 18 (lun 11 es Reyes) → hasta el 18, 23:59:59 Colombia.
  assert.equal(refundDeadline(CHARGED).toISOString(), '2027-01-19T04:59:59.999Z')
  // Lunes 1 feb (sin festivos) → mar 2 … lun 8.
  assert.equal(refundDeadline(new Date('2027-02-01T15:00:00Z')).toISOString(), '2027-02-09T04:59:59.999Z')
  // Cobro el lunes 1 feb a las 22:00 Colombia (= martes 03:00 UTC): cuenta como lunes en Colombia.
  assert.equal(refundDeadline(new Date('2027-02-02T03:00:00Z')).toISOString(), '2027-02-09T04:59:59.999Z')
  // Cobro en Semana Santa: miércoles 24 mar → jue 25 y vie 26 festivos → lun 29, mar 30, mié 31, jue 1, vie 2 abr.
  assert.equal(refundDeadline(new Date('2027-03-24T15:00:00Z')).toISOString(), '2027-04-03T04:59:59.999Z')
})

// ---------- Quién puede pedirlo ----------

test('anual dentro del plazo: puede pedir el reembolso, con monto y fecha límite', async () => {
  await paid('pro', 1099000)
  const c = await checkAnnualRefund(db, bizId, new Date('2027-01-18T20:00:00Z'))
  assert.equal(c.eligible, true)
  if (c.eligible) {
    assert.equal(c.amount, 1099000)
    assert.equal(c.paymentId, 'pay-1')
    assert.equal(c.deadline.toISOString(), '2027-01-19T04:59:59.999Z')
  }
})

test('anual fuera del plazo: no aplica (un minuto después del fin del 5.º día hábil)', async () => {
  await paid('pro', 1099000)
  const c = await checkAnnualRefund(db, bizId, new Date('2027-01-19T05:00:00Z'))
  assert.equal(c.eligible, false)
  const r = await requestAnnualRefund(db, bizId, deps(new Date('2027-01-19T05:00:00Z')))
  assert.equal(r.ok, false)
  assert.deepEqual(calls, [], 'no debe llamar a MercadoPago')
  assert.equal((await biz()).plan, 'pro')
})

test('mensual: no aplica', async () => {
  await paid('pro', 99900)
  const c = await checkAnnualRefund(db, bizId, new Date('2027-01-09T15:00:00Z'))
  assert.deepEqual(c, { eligible: false, reason: 'El reembolso aplica solo al pago anual.' })
})

test('plan gratis o sin cobros: no aplica', async () => {
  assert.equal((await checkAnnualRefund(db, bizId)).eligible, false)
  await db.from('businesses').update({ plan: 'pro' }).eq('id', bizId)
  assert.equal((await checkAnnualRefund(db, bizId)).eligible, false)
})

test('renovación anual: el plazo cuenta desde el último cobro, no desde el primero', async () => {
  await paid('basic', 549000, new Date('2026-01-08T15:00:00Z'), 'pay-2026')
  await db.from('payment_events').insert({
    business_id: bizId, mp_payment_id: 'pay-2027', mp_preapproval_id: 'pre-anual', event_type: 'payment_success',
    plan_slug: 'basic', amount_cop: 549000, status: 'approved', created_at: CHARGED.toISOString(),
  })
  const c = await checkAnnualRefund(db, bizId, new Date('2027-01-12T15:00:00Z'))
  assert.equal(c.eligible, true)
  if (c.eligible) assert.equal(c.paymentId, 'pay-2027')
})

// ---------- Hacer el reembolso ----------

test('reembolso completo: cancela la renovación, devuelve el cobro y pasa a Gratis', async () => {
  await paid('premium', 1979000)
  const now = new Date('2027-01-12T15:00:00Z')
  const r = await requestAnnualRefund(db, bizId, deps(now))
  assert.deepEqual(r, { ok: true, amount: 1979000 })
  assert.deepEqual(calls, ['cancel:pre-anual', 'refund:pay-1'], 'primero cancela, luego devuelve')

  const b = await biz()
  assert.equal(b.plan, 'free')
  assert.equal(b.subscription_status, 'canceled')
  assert.equal(new Date(b.subscription_end_date!).toISOString(), now.toISOString())

  const refunds = await events('payment_refunded')
  assert.equal(refunds.length, 1)
  assert.equal(refunds[0].amount_cop, 1979000)
  assert.equal(refunds[0].mp_payment_id, 'pay-1')
  assert.equal(refunds[0].status, 'refunded')
  assert.equal((await events('subscription_cancelled')).length, 1)

  // Ya en Gratis y con el plazo vigente: el cron de vencimientos no lo toca, y no se puede repetir.
  assert.ok(!(await findExpiredBusinessIds(db, now)).ids.includes(bizId))
  const again = await requestAnnualRefund(db, bizId, deps(now))
  assert.equal(again.ok, false)
  assert.equal(calls.length, 2, 'el segundo intento no llama a MercadoPago')
})

test('reembolso manual: cuenta la fecha en que escribió, aunque se procese después del plazo', async () => {
  await paid('pro', 1099000)
  const late = new Date('2027-01-21T15:00:00Z') // después del plazo (18 ene)
  const sinFecha = await requestAnnualRefund(db, bizId, deps(late))
  assert.equal(sinFecha.ok, false)
  const r = await requestAnnualRefund(db, bizId, { ...deps(late), requestedAt: new Date('2027-01-18T17:00:00Z') })
  assert.equal(r.ok, true)
  assert.equal((await biz()).plan, 'free')
})

test('si ya había cancelado (pending_cancel), solo devuelve: no vuelve a cancelar', async () => {
  await paid('pro', 1099000)
  await db.from('businesses').update({ subscription_status: 'pending_cancel' }).eq('id', bizId)
  const r = await requestAnnualRefund(db, bizId, deps(new Date('2027-01-12T15:00:00Z')))
  assert.equal(r.ok, true)
  assert.deepEqual(calls, ['refund:pay-1'])
  assert.equal((await biz()).plan, 'free')
  assert.equal((await events('subscription_cancelled')).length, 0)
})

test('si MercadoPago no cancela la renovación: no toca nada', async () => {
  await paid('pro', 1099000)
  failCancel = true
  const r = await requestAnnualRefund(db, bizId, deps(new Date('2027-01-12T15:00:00Z')))
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.status, 502)
  assert.deepEqual(calls, ['cancel:pre-anual'], 'no intenta devolver')
  const b = await biz()
  assert.equal(b.plan, 'pro')
  assert.equal(b.subscription_status, 'active')
  assert.equal((await events('payment_refunded')).length, 0)
})

test('si MercadoPago no devuelve: conserva el plan hasta fin de año y puede reintentar', async () => {
  await paid('pro', 1099000)
  failRefund = true
  const now = new Date('2027-01-12T15:00:00Z')
  const r = await requestAnnualRefund(db, bizId, deps(now))
  assert.equal(r.ok, false)
  let b = await biz()
  assert.equal(b.plan, 'pro', 'no pierde el plan sin haber recibido la plata')
  assert.equal(b.subscription_status, 'pending_cancel', 'la renovación sí quedó cancelada')
  assert.equal(new Date(b.subscription_end_date!).toISOString(), YEAR_END)
  assert.equal((await events('payment_refunded')).length, 0)

  // Reintento con MercadoPago de vuelta: funciona y no cancela dos veces.
  failRefund = false
  calls = []
  const retry = await requestAnnualRefund(db, bizId, deps(now))
  assert.equal(retry.ok, true)
  assert.deepEqual(calls, ['refund:pay-1'])
  b = await biz()
  assert.equal(b.plan, 'free')
})
