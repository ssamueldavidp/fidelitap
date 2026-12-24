// Bajar a Gratis: lo que pasa del límite queda en pausa, y los avisos de cobro no se repiten.
// Contra la base local con el negocio de prueba Café Luna (pagopro@correo.com), que se deja
// como estaba al terminar. Correr: pnpm test:downgrade
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../types/database'
import { claimPaymentFailedNotice, movedToFreeNotice } from './notices'

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const EMAIL = process.env.E2E_TEST_EMAIL ?? 'pagopro@correo.com'
type Biz = Database['public']['Tables']['businesses']['Row']
let biz: Biz
let freeMaxCustomers: number | null = 20
const cleanup: string[] = []

const setPlan = (plan: string, extra: Partial<Biz> = {}) => db.from('businesses').update({ plan, ...extra }).eq('id', biz.id)
async function customerCards() {
  const { data } = await db
    .from('customer_cards')
    .select('id, customer_id, created_at, loyalty_cards!inner(id, created_at, business_id, deleted_at)')
    .eq('loyalty_cards.business_id', biz.id)
    .is('loyalty_cards.deleted_at', null)
    .order('created_at')
  return (data ?? []) as unknown as { id: string; customer_id: string; loyalty_cards: { id: string; created_at: string } }[]
}
async function cards() {
  const { data } = await db.from('loyalty_cards').select('id, created_at').eq('business_id', biz.id).is('deleted_at', null).order('created_at')
  return data ?? []
}
const block = async (id: string) => (await db.rpc('plan_stamp_block', { p_customer_card: id })).data

before(async () => {
  const { data } = await db.from('businesses').select('*').eq('email', EMAIL).single()
  assert.ok(data, `falta el negocio de prueba ${EMAIL}`)
  biz = data
  const { data: plan } = await db.from('subscription_plans').select('max_customers').eq('slug', 'free').single()
  freeMaxCustomers = plan?.max_customers ?? 20
  assert.ok((await cards()).length >= 2, 'el negocio de prueba necesita 2 tarjetas activas')
})

after(async () => {
  await db.from('subscription_plans').update({ max_customers: freeMaxCustomers }).eq('slug', 'free')
  for (const id of cleanup) await db.from('payment_events').delete().eq('id', id)
  await db.from('payment_events').delete().eq('business_id', biz.id).in('event_type', ['notice_payment_failed', 'payment_success', 'payment_failed'])
  await setPlan(biz.plan, { subscription_status: biz.subscription_status, subscription_end_date: biz.subscription_end_date })
})

test('en un plan pago nada está en pausa', async () => {
  await setPlan('pro')
  assert.deepEqual((await db.rpc('plan_overage', { p_business: biz.id })).data, { paused_cards: 0, paused_customers: 0 })
  for (const cc of await customerCards()) assert.equal(await block(cc.id), null)
})

test('en Gratis solo la tarjeta más antigua sigue; las demás quedan en pausa', async () => {
  await setPlan('free')
  const [first, ...rest] = await cards()
  const o = (await db.rpc('plan_overage', { p_business: biz.id })).data as { paused_cards: number }
  assert.equal(o.paused_cards, rest.length)
  for (const cc of await customerCards()) {
    assert.equal(await block(cc.id), cc.loyalty_cards.id === first.id ? null : 'card')
  }
})

test('una tarjeta en pausa no recibe clientes nuevos', async () => {
  await setPlan('free')
  const paused = (await cards())[1]
  const { data: anyCustomer } = await db.from('customers').select('id').limit(1).single()
  const { error } = await db.from('customer_cards').insert({ loyalty_card_id: paused.id, customer_id: anyCustomer!.id, unique_code: `TEST-PAUSA-${Date.now()}` })
  assert.ok(error?.message.includes('plan_card_paused'), `esperaba plan_card_paused, llegó: ${error?.message}`)
})

test('clientes por encima del límite quedan en pausa, por orden de llegada', async () => {
  const ccs = await customerCards()
  assert.ok(ccs.length >= 3, 'el negocio de prueba necesita 3 clientes')
  await setPlan('free')
  await db.from('subscription_plans').update({ max_customers: 2 }).eq('slug', 'free')
  const seen: string[] = []
  for (const cc of ccs.filter((c) => c.loyalty_cards.id === ccs[0].loyalty_cards.id)) {
    const b = await block(cc.id)
    if (!seen.includes(cc.customer_id)) seen.push(cc.customer_id)
    assert.equal(b, seen.indexOf(cc.customer_id) < 2 ? null : 'customer')
  }
  const notice = await movedToFreeNotice(db, biz.id)
  assert.equal(notice?.email, biz.email)
  assert.equal(notice?.pausedCustomers, new Set(ccs.map((c) => c.customer_id)).size - 2)
  assert.ok((notice?.pausedCards ?? 0) >= 1)
  await db.from('subscription_plans').update({ max_customers: freeMaxCustomers }).eq('slug', 'free')
})

test('volver a un plan pago reactiva todo', async () => {
  await setPlan('basic')
  for (const cc of await customerCards()) assert.equal(await block(cc.id), null)
})

test('cobro fallido: un solo aviso por episodio, y vuelve a avisar tras un pago bueno', async () => {
  await db.from('payment_events').delete().eq('business_id', biz.id).in('event_type', ['notice_payment_failed', 'payment_success'])
  await setPlan('pro', { subscription_status: 'active', subscription_end_date: '2027-01-10T15:00:00Z' })
  assert.equal(await claimPaymentFailedNotice(db, biz.id), null, 'activo: no avisa')

  await setPlan('pro', { subscription_status: 'past_due' })
  const first = await claimPaymentFailedNotice(db, biz.id)
  assert.equal(first?.email, biz.email)
  assert.equal(first?.graceUntil.toISOString(), '2027-01-13T15:00:00.000Z', '3 días de gracia')
  assert.equal(await claimPaymentFailedNotice(db, biz.id), null, 'reintentos de MercadoPago: no repite')
  assert.equal(await claimPaymentFailedNotice(db, biz.id), null)

  // Pagó, y un mes después vuelve a fallar: avisa de nuevo.
  await new Promise((r) => setTimeout(r, 20))
  await db.from('payment_events').insert({ business_id: biz.id, event_type: 'payment_success', status: 'approved', plan_slug: 'pro', amount_cop: 99900 })
  await new Promise((r) => setTimeout(r, 20))
  assert.ok(await claimPaymentFailedNotice(db, biz.id), 'nuevo episodio: avisa')
})
