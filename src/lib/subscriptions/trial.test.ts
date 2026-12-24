// Prueba gratis de 5 días del plan anual, contra la base local (MercadoPago simulado).
// Correr: pnpm test:trial  (requiere `supabase start` y .env.local)
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { applyAuthorizedPayment, applyPreapproval, findExpiredBusinessIds } from './apply'
import { getActiveTrial, hasUsedAnnualTrial, looksLikeTrial, trialChargeDate } from './trial'

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
type Biz = Database['public']['Tables']['businesses']['Row']
const DAY = 86_400_000
const BIZ_EMAIL = 'owner-free@demo.co'
let bizId = ''
let original: Pick<Biz, 'plan' | 'subscription_status' | 'subscription_end_date' | 'mp_preapproval_id'>
const deps = { cancelOldSubscription: async () => {} }

async function biz(): Promise<Biz> {
  const { data } = await db.from('businesses').select('*').eq('id', bizId).single()
  assert.ok(data)
  return data
}
const count = async (type: string) =>
  (await db.from('payment_events').select('id').eq('business_id', bizId).eq('event_type', type)).data?.length ?? 0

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
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update({ plan: 'free', subscription_status: 'active', subscription_end_date: null, mp_preapproval_id: null }).eq('id', bizId)
})
after(async () => {
  await db.from('payment_events').delete().eq('business_id', bizId)
  await db.from('businesses').update(original).eq('id', bizId)
})

test('el primer cobro con prueba es 5 días después', () => {
  const now = new Date('2027-02-01T15:00:00Z')
  assert.equal(trialChargeDate(now).toISOString(), '2027-02-06T15:00:00.000Z')
  assert.equal(looksLikeTrial('2027-02-06T15:00:00Z', now), true)
  assert.equal(looksLikeTrial('2027-02-01T16:00:00Z', now), false, 'cobro inmediato: no es prueba')
  assert.equal(looksLikeTrial('2028-02-01T15:00:00Z', now), false, 'próximo cobro en un año: no es prueba')
  assert.equal(looksLikeTrial(null, now), false)
})

test('anual con prueba: plan activo ya, sin cobro, y el cobro al 5.º día deja el plan por un año', async () => {
  const now = new Date()
  const charge = trialChargeDate(now).toISOString()
  const pre = { id: 'pre-trial', status: 'authorized', external_reference: `${bizId}:pro:annual`, next_payment_date: charge }

  assert.equal(await hasUsedAnnualTrial(db, bizId), false)
  assert.equal(await applyPreapproval(db, pre, { ...deps, now }), 'activated')
  let b = await biz()
  assert.equal(b.plan, 'pro')
  assert.equal(b.subscription_status, 'active')
  assert.equal(new Date(b.subscription_end_date!).toISOString(), charge, 'el plan dura la prueba')
  assert.equal(await count('trial_started'), 1)
  assert.equal(await hasUsedAnnualTrial(db, bizId), true)
  assert.deepEqual(await getActiveTrial(db, bizId, b.plan, b.subscription_end_date), { chargeDate: b.subscription_end_date })

  // Webhook repetido: no registra otra prueba.
  await applyPreapproval(db, pre, { ...deps, now })
  assert.equal(await count('trial_started'), 1)

  // Día 5: MercadoPago cobra el año.
  const nextYear = new Date(new Date(charge).getTime() + 365 * DAY).toISOString()
  const r = await applyAuthorizedPayment(db,
    { id: 'ap-1', preapproval_id: 'pre-trial', payment: { id: 'pay-anual', status: 'approved' }, transaction_amount: 1099000 },
    { ...pre, next_payment_date: nextYear }, { now: new Date(charge) })
  assert.equal(r, 'renewed')
  b = await biz()
  assert.equal(new Date(b.subscription_end_date!).toISOString(), nextYear)
  assert.equal(await getActiveTrial(db, bizId, b.plan, b.subscription_end_date), null, 'ya no está en prueba')
})

test('cancelar en la prueba: no se cobra y baja a Gratis al terminar los 5 días', async () => {
  const now = new Date()
  const charge = trialChargeDate(now)
  const pre = { id: 'pre-trial', status: 'authorized', external_reference: `${bizId}:basic:annual`, next_payment_date: charge.toISOString() }
  await applyPreapproval(db, pre, { ...deps, now })
  // El negocio cancela (lo mismo que hace /api/subscriptions/cancel al llegar el aviso de MercadoPago).
  assert.equal(await applyPreapproval(db, { ...pre, status: 'cancelled' }, { ...deps, now }), 'cancelled')
  const b = await biz()
  assert.equal(b.subscription_status, 'pending_cancel')
  assert.equal(new Date(b.subscription_end_date!).toISOString(), charge.toISOString())
  assert.ok(await getActiveTrial(db, bizId, b.plan, b.subscription_end_date), 'la pantalla sigue mostrando la prueba (cancelada)')

  assert.ok(!(await findExpiredBusinessIds(db, new Date(charge.getTime() - 60_000))).ids.includes(bizId), 'no antes del día 5')
  assert.ok((await findExpiredBusinessIds(db, new Date(charge.getTime() + 60_000))).ids.includes(bizId), 'sí después del día 5')
})

test('mensual y anual sin prueba: no registra prueba', async () => {
  const now = new Date()
  await applyPreapproval(db, { id: 'pre-m', status: 'authorized', external_reference: `${bizId}:pro`, next_payment_date: trialChargeDate(now).toISOString() }, { ...deps, now })
  assert.equal(await count('trial_started'), 0, 'mensual nunca tiene prueba')
  await applyPreapproval(db, { id: 'pre-a', status: 'authorized', external_reference: `${bizId}:pro:annual`, next_payment_date: new Date(now.getTime() + 365 * DAY).toISOString() }, { ...deps, now })
  assert.equal(await count('trial_started'), 0, 'anual cobrado de una vez (ya usó su prueba): sin prueba')
})
