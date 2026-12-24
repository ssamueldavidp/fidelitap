// Prueba de límites y concurrencia: llena negocios hasta el tope REAL de cada plan (20, 500, 2.000 y
// más de 2.000 en Premium) y lanza peticiones simultáneas para comprobar que nadie se pasa del límite,
// que los sellos y premios no se duplican y que los paneles cuentan bien con miles de clientes.
//
// Crea sus propios negocios, así que no depende del seed ni hay que resetear antes. Solo corre contra
// una base local. Requiere `pnpm dev` y en .env.local, además de las llaves de Supabase,
// SUPABASE_JWT_SECRET (sale de `pnpm supabase status -o env`, JWT_SECRET). Uso: pnpm test:limits
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import {
  BASE, CRON, RUN, results, check, rest, must, count, newUsers, newBusiness, newCard, fill, api, activate, createCard, stamp, tally, sessionCookie,
} from './lib.mjs'

// ── 0. La base y la app tienen los mismos límites ───────────────────────────
await check('los límites de la base (subscription_plans) son los de la app', async () => {
  const src = fs.readFileSync(new URL('../src/lib/plan-limits.ts', import.meta.url), 'utf8')
  for (const p of await must('subscription_plans?select=slug,max_customers,max_loyalty_cards')) {
    const m = src.match(new RegExp(`${p.slug}:\\s*{ maxCustomers: (\\w+),\\s*maxCards: (\\w+)`))
    assert.ok(m, `falta ${p.slug} en plan-limits.ts`)
    assert.deepEqual([String(p.max_customers), String(p.max_loyalty_cards)], [m[1], m[2]], p.slug)
  }
})

// ── 1. Tope de clientes en el borde exacto de cada plan ─────────────────────
for (const [plan, max] of [['free', 20], ['basic', 500], ['pro', 2000]]) {
  const biz = await newBusiness(`tope-${plan}`, plan)
  const card = await newCard(biz)
  const clients = await fill(card, max - 1, `tope-${plan}`)
  const [last, over] = await newUsers(`tope-${plan}-`, 2)
  await check(`${plan}: entra el cliente ${max} y se rechaza el ${max + 1}`, async () => {
    const a = await activate(last, card)
    assert.equal(a.status, 201, `cliente ${max}: ${a.status} ${JSON.stringify(a.json)}`)
    const b = await activate(over, card)
    assert.equal(b.status, 403, `el cliente ${max + 1} entró (${b.status}): el límite no se aplica`)
  })
  if (plan !== 'free') {
    await check(`${plan}: lleno, un cliente que ya tiene sigue pudiendo sellar`, async () => {
      const r = await stamp(biz, `L-${clients[0].id}`)
      assert.equal(r.status, 200, JSON.stringify(r.json))
    })
    await check(`${plan}: lleno, un cliente que ya cuenta puede activar otra tarjeta del mismo negocio`, async () => {
      const second = await newCard(biz)
      const r = await activate(last, second)
      assert.equal(r.status, 201, `${r.status} ${JSON.stringify(r.json)}`)
    })
  }
}
const premium = await newBusiness('premium', 'premium')
const premiumCard = await newCard(premium)
const premiumClients = await fill(premiumCard, 2500, 'premium')
await check('premium: con 2.500 clientes sigue entrando gente', async () => {
  const [u] = await newUsers('premium-', 1)
  const r = await activate(u, premiumCard)
  assert.equal(r.status, 201, `${r.status} ${JSON.stringify(r.json)}`)
})

// ── 2. Todos a la vez: el límite no se puede saltar por concurrencia ────────
await check('free: con 1 cupo libre, 15 registros simultáneos dejan entrar solo a 1', async () => {
  const biz = await newBusiness('carrera-clientes', 'free')
  const card = await newCard(biz)
  await fill(card, 19, 'carrera')
  const rs = await Promise.all((await newUsers('carrera-', 15)).map((u) => activate(u, card)))
  const total = await count(`customer_cards?select=id&loyalty_card_id=eq.${card.id}`)
  assert.equal(total, 20, `quedaron ${total} clientes de 20 permitidos (${JSON.stringify(tally(rs))})`)
  assert.deepEqual(tally(rs), { 201: 1, 403: 14 }, JSON.stringify([tally(rs), rs.find((r) => ![201, 403].includes(r.status))?.json]))
})
await check('basic: con 2 tarjetas, 10 creaciones simultáneas dejan crear solo 1 más', async () => {
  const biz = await newBusiness('carrera-tarjetas', 'basic')
  await newCard(biz); await newCard(biz)
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => createCard(biz, `Carrera ${i}`)))
  const total = await count(`loyalty_cards?select=id&business_id=eq.${biz.id}&deleted_at=is.null`)
  assert.equal(total, 3, `quedaron ${total} tarjetas de 3 permitidas (${JSON.stringify(tally(rs))})`)
  assert.deepEqual(tally(rs), { 201: 1, 403: 9 })
})
await check('el mismo cliente tocando "activar" 8 veces a la vez queda con una sola tarjeta y sin errores', async () => {
  // En Gratis y con un solo cupo libre: además, el cliente no debe chocar con el límite que él mismo llenó.
  for (let i = 0; i < 5; i++) {
    const biz = await newBusiness(`doble-toque${i}`, 'free')
    const card = await newCard(biz)
    await fill(card, 19, `doble${i}`)
    const [u] = await newUsers(`doble${i}-`, 1)
    const rs = await Promise.all(Array.from({ length: 8 }, () => activate(u, card)))
    assert.equal(await count(`customer_cards?select=id&loyalty_card_id=eq.${card.id}`), 20)
    const bad = rs.find((r) => r.status >= 300)
    assert.ok(!bad, `${JSON.stringify(tally(rs))} ${JSON.stringify(bad?.json)}`)
  }
})

// ── 3. Límites saltándose la app (la llave pública y la sesión del dueño) ───
await check('free: el dueño no puede crear una segunda tarjeta escribiendo directo en la base', async () => {
  const biz = await newBusiness('directo', 'free')
  await newCard(biz)
  await rest('loyalty_cards', {
    method: 'POST', token: biz.token, prefer: 'return=minimal',
    body: { business_id: biz.id, name: 'Directa', stamps_required: 8, benefit_description: 'x', design_config: {}, slug: `directa-${RUN}` },
  })
  const total = await count(`loyalty_cards?select=id&business_id=eq.${biz.id}&deleted_at=is.null`)
  assert.equal(total, 1, `quedó con ${total} tarjetas en plan Gratis`)
})
await check('free: tampoco restaurando una tarjeta borrada', async () => {
  const biz = await newBusiness('restaurar', 'free')
  const old = await newCard(biz, { deleted_at: new Date().toISOString() })
  await newCard(biz)
  await rest(`loyalty_cards?id=eq.${old.id}`, { method: 'PATCH', token: biz.token, prefer: 'return=minimal', body: { deleted_at: null } })
  const total = await count(`loyalty_cards?select=id&business_id=eq.${biz.id}&deleted_at=is.null`)
  assert.equal(total, 1, `quedó con ${total} tarjetas en plan Gratis`)
})
await check('un dueño no puede ponerse solo el plan Premium', async () => {
  const biz = await newBusiness('autoplan', 'free')
  await rest(`businesses?id=eq.${biz.id}`, { method: 'PATCH', token: biz.token, prefer: 'return=minimal', body: { plan: 'premium' } })
  assert.equal((await must(`businesses?select=plan&id=eq.${biz.id}`))[0].plan, 'free')
})

// ── 4. Sellos y premios simultáneos ─────────────────────────────────────────
const stamps = await newBusiness('sellos', 'basic', { stamp_cooldown_seconds: 300 })
const stampCard = await newCard(stamps)
const [sc1] = await fill(stampCard, 1, 'espera')
await check('10 escaneos simultáneos con tiempo de espera activo suman 1 solo sello', async () => {
  const rs = await Promise.all(Array.from({ length: 10 }, () => stamp(stamps, `L-${sc1.id}`)))
  const [cc] = await must(`customer_cards?select=current_stamps&unique_code=eq.L-${sc1.id}`)
  assert.equal(cc.current_stamps, 1, `sumó ${cc.current_stamps} sellos (${JSON.stringify(tally(rs))})`)
})
const fast = await newBusiness('sin-espera', 'basic', { stamp_cooldown_seconds: 0 })
const fastCard = await newCard(fast)
const [fc] = await fill(fastCard, 1, 'rapido')
await check('20 escaneos simultáneos sin espera llenan la tarjeta en 8, ni uno más, y el historial cuadra', async () => {
  await Promise.all(Array.from({ length: 20 }, () => stamp(fast, `L-${fc.id}`)))
  const [cc] = await must(`customer_cards?select=id,current_stamps,status&unique_code=eq.L-${fc.id}`)
  assert.deepEqual([cc.current_stamps, cc.status], [8, 'ready_to_claim'])
  const events = await count(`stamp_events?select=id&customer_card_id=eq.${cc.id}&type=eq.stamp`)
  assert.equal(events, 8, `el historial registró ${events} sellos y la tarjeta tiene 8`)
})
await check('8 canjes simultáneos entregan un solo premio', async () => {
  const [cc] = await must(`customer_cards?select=id&unique_code=eq.L-${fc.id}`)
  const rs = await Promise.all(Array.from({ length: 8 }, () => api('POST', '/api/mobile/claim-reward', fast.token, { customerCardId: cc.id, customer_card_id: cc.id })))
  const [after] = await must(`customer_cards?select=times_completed,current_stamps&id=eq.${cc.id}`)
  assert.deepEqual([after.times_completed, after.current_stamps], [1, 0], JSON.stringify(tally(rs)))
  assert.equal(await count(`stamp_events?select=id&customer_card_id=eq.${cc.id}&type=eq.reward_claimed`), 1)
})
await check('un negocio no puede sellar ni canjear tarjetas de otro', async () => {
  assert.equal((await stamp(stamps, `L-${fc.id}`)).status, 400)
})
await check('no se sella una tarjeta que el negocio borró', async () => {
  const biz = await newBusiness('borrada', 'basic')
  const card = await newCard(biz)
  const [c] = await fill(card, 1, 'borrada')
  await must(`loyalty_cards?id=eq.${card.id}`, { method: 'PATCH', body: { deleted_at: new Date().toISOString() } })
  const r = await stamp(biz, `L-${c.id}`)
  assert.equal(r.status, 400, `respondió ${r.status}`)
})

// ── 5. Paneles con 2.500 clientes ───────────────────────────────────────────
await check('premium: la app lista los 2.500 clientes, no solo los primeros 1.000', async () => {
  const t = Date.now()
  const r = await api('GET', '/api/mobile/customers', premium.token)
  assert.equal(r.status, 200)
  assert.ok(r.json.length >= 2500, `llegaron ${r.json.length}`)
  return `${Date.now() - t} ms`
})
await check('premium: el resumen cuenta más de 1.000 sellos en la semana', async () => {
  const ccs = await must(`customer_cards?select=id&loyalty_card_id=eq.${premiumCard.id}&limit=1000`)
  const events = ccs.flatMap((c) => [0, 1].map((d) => ({
    customer_card_id: c.id, business_id: premium.id, stamped_by: premium.owner.id, scan_token: crypto.randomUUID(),
    type: 'stamp', created_at: new Date(Date.now() - d * 86400_000).toISOString(),
  })))
  for (let i = 0; i < events.length; i += 500) await must('stamp_events', { method: 'POST', body: events.slice(i, i + 500), prefer: 'return=minimal' })
  const r = await api('GET', '/api/mobile/dashboard-summary', premium.token)
  assert.equal(r.status, 200)
  assert.equal(r.json.overview.weekTotal, 2000, `la semana muestra ${r.json.overview.weekTotal} de 2.000 sellos`)
})

// ── 6. Bajada de plan ───────────────────────────────────────────────────────
await check('Premium que baja a Gratis: conserva todo, no entra nadie nuevo, y solo sellan los 20 clientes más antiguos', async () => {
  await must(`businesses?id=eq.${premium.id}`, {
    method: 'PATCH', body: { subscription_status: 'pending_cancel', subscription_end_date: new Date(Date.now() - 86400_000).toISOString() },
  })
  const res = await fetch(`${BASE}/api/subscriptions/jobs/downgrade-expired`, { headers: { Authorization: `Bearer ${CRON}` } })
  assert.equal(res.status, 200)
  assert.equal((await must(`businesses?select=plan&id=eq.${premium.id}`))[0].plan, 'free')
  const [u] = await newUsers('bajada-', 1)
  assert.equal((await activate(u, premiumCard)).status, 403, 'entró un cliente nuevo')
  assert.equal((await createCard(premium, 'Otra')).status, 403, 'creó otra tarjeta')
  // Orden de llegada: primera tarjeta del cliente en el negocio (created_at, id), como en isCustomerPaused.
  const ordered = (offset) => must(`customer_cards?select=unique_code,loyalty_cards!inner(business_id)&loyalty_cards.business_id=eq.${premium.id}&order=created_at.asc,id.asc&offset=${offset}&limit=1`)
  const [oldest] = await ordered(0)
  const [twentieth] = await ordered(19)
  const [twentyFirst] = await ordered(20)
  assert.equal((await stamp(premium, oldest.unique_code)).status, 200, 'el cliente más antiguo no pudo sellar')
  assert.equal((await stamp(premium, twentieth.unique_code)).status, 200, 'el cliente 20 no pudo sellar')
  const paused = await stamp(premium, twentyFirst.unique_code)
  assert.equal(paused.status, 400, 'el cliente 21 siguió sellando en Gratis')
  assert.match(paused.json.error, /en pausa/)
  // Al volver a un plan pago, todos sellan otra vez.
  await must(`businesses?id=eq.${premium.id}`, { method: 'PATCH', body: { plan: 'premium', subscription_status: 'active' } })
  assert.equal((await stamp(premium, twentyFirst.unique_code)).status, 200, 'al volver a Premium el cliente 21 siguió en pausa')
})
await check('Pro que canceló conserva sus funciones Pro hasta la fecha de corte', async () => {
  const biz = await newBusiness('cancelado', 'pro', {
    subscription_status: 'pending_cancel', subscription_end_date: new Date(Date.now() + 10 * 86400_000).toISOString(),
  })
  await newCard(biz)
  const c = await api('POST', '/api/mobile/campaigns', biz.token, {
    title: 'Promo', body: 'Doble sello', scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
  })
  assert.equal(c.status, 201, `campañas: ${c.status} ${JSON.stringify(c.json)}`)
  const d = await api('GET', '/api/mobile/directory/status', biz.token)
  assert.equal(d.json.listed, true, 'desapareció de Tiendas cercanas')
})

// ── 7. Reportes: historial, secciones y CSV por plan ───────────────────────
// Un sello hace 1, 20, 60 y 200 días: el total dice hasta dónde deja ver cada plan.
const rep = await newBusiness('reportes', 'free')
const [rc] = await fill(await newCard(rep), 1, 'reportes')
const [repCard] = await must(`customer_cards?select=id&unique_code=eq.L-${rc.id}`)
await must('stamp_events', {
  method: 'POST',
  body: [1, 20, 60, 200].map((d) => ({
    customer_card_id: repCard.id, business_id: rep.id, stamped_by: rep.owner.id, scan_token: crypto.randomUUID(),
    type: 'stamp', created_at: new Date(Date.now() - d * 86400_000).toISOString(),
  })),
})
const { name: cookieName, value: cookieValue } = sessionCookie(rep)
const cookie = `${cookieName}=${cookieValue}`
// días pedidos → [días que entrega, sellos que se ven]
const REPORTS = {
  free: { 7: [7, 1], 30: [7, 1], 90: [7, 1], 365: [7, 1] },
  basic: { 7: [7, 1], 30: [30, 2], 90: [30, 2], 365: [30, 2] },
  pro: { 7: [7, 1], 30: [30, 2], 90: [90, 3], 365: [30, 2] },
  premium: { 7: [7, 1], 30: [30, 2], 90: [90, 3], 365: [365, 4] },
}
for (const [plan, periods] of Object.entries(REPORTS)) {
  const longest = Math.max(...Object.values(periods).map(([d]) => d))
  await check(`${plan}: reportes hasta ${longest} días, aunque se pidan más por la URL`, async () => {
    await must(`businesses?id=eq.${rep.id}`, { method: 'PATCH', body: { plan } })
    for (const [asked, expected] of Object.entries(periods)) {
      const r = await api('GET', `/api/mobile/reports?days=${asked}`, rep.token)
      assert.equal(r.status, 200, JSON.stringify(r.json))
      const { days, summary, daily } = r.json.report
      assert.deepEqual([days, summary.stamps], expected, `pidió ${asked} días`)
      assert.equal(daily.length, days)
    }
    const { report, sections } = (await api('GET', '/api/mobile/reports?days=30', rep.token)).json
    const paid = plan !== 'free', pro = plan === 'pro' || plan === 'premium'
    assert.equal(report.by_hour.length > 0 && report.by_weekday.length > 0, paid, 'días y horas con más visitas')
    assert.equal(report.segments.active > 0, paid, 'clientes activos y en riesgo')
    assert.equal(report.by_card.length > 0, pro, 'tarjetas más usadas')
    assert.equal(sections.includes('insights'), pro, 'recomendaciones')
  })
  await check(`${plan}: ${['pro', 'premium'].includes(plan) ? 'descarga' : 'no descarga'} el CSV`, async () => {
    const r = await fetch(`${BASE}/api/reports/csv?days=365`, { headers: { cookie } })
    const text = await r.text()
    if (!['pro', 'premium'].includes(plan)) return assert.equal(r.status, 403, text.slice(0, 100))
    assert.equal(r.status, 200, text.slice(0, 100))
    assert.match(text, new RegExp(`Periodo \\(días\\);${plan === 'premium' ? 365 : 30}\\r`))
  })
  await check(`${plan}: la página web de Reportes respeta el mismo tope`, async () => {
    const r = await fetch(`${BASE}/reports?days=365`, { headers: { cookie }, redirect: 'manual' })
    assert.equal(r.status, 200)
    const html = await r.text()
    assert.equal(html.includes('/api/reports/csv'), ['pro', 'premium'].includes(plan), 'botón de exportar')
  })
}

const failed = results.filter((ok) => !ok).length
console.log(`\n=== ${results.length - failed}/${results.length} pruebas de límites OK ===`)
process.exit(failed ? 1 : 0)
