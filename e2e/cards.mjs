// Recorrido completo de una tarjeta en cada plan: crear hasta el tope, editar, activar, sellar, entregar
// el premio, renovar, pausar, vencer y eliminar. Comprueba sobre todo que un cambio del dueño no deje
// bloqueado a un cliente que ya tenía la tarjeta.
//
// Crea sus propios negocios y solo corre contra una base local, igual que limits.mjs (mismas llaves).
// Requiere `pnpm dev`. Uso: pnpm test:cards
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import {
  BASE, check, results, must, newBusiness, newCard, newUser, fill, api, activate, stamp, sessionCookie,
} from './lib.mjs'

const claim = (biz, id) => api('POST', '/api/mobile/claim-reward', biz.token, { customerCardId: id })
const edit = (biz, card, body) => api('PATCH', `/api/mobile/cards/${card.id}`, biz.token, body)
const cardOf = async (client) =>
  (await must(`customer_cards?select=id,unique_code,current_stamps,status,times_completed&unique_code=eq.L-${client.id}`))[0]
const stampTimes = async (biz, client, n) => {
  let last
  for (let i = 0; i < n; i++) {
    last = await stamp(biz, `L-${client.id}`)
    assert.equal(last.status, 200, `sello ${i + 1}: ${JSON.stringify(last.json)}`)
  }
  return last
}
const base = { stamps_required: 3, benefit_description: 'Café gratis' }
const noWait = { stamp_cooldown_seconds: 0 }

// ── 1. Recorrido completo por plan ──────────────────────────────────────────
for (const [plan, max] of [['free', 1], ['basic', 3], ['pro', 10], ['premium', 25]]) {
  const biz = await newBusiness(`tarjetas-${plan}`, plan, noWait)
  const cards = []
  await check(`${plan}: crea ${max} tarjeta(s)${plan === 'premium' ? '' : ' y la siguiente se rechaza'}`, async () => {
    for (let i = 0; i < max; i++) {
      const r = await api('POST', '/api/mobile/cards', biz.token, { ...base, name: `Tarjeta ${i + 1}` })
      assert.equal(r.status, 201, `tarjeta ${i + 1}: ${JSON.stringify(r.json)}`)
      cards.push(r.json)
    }
    if (plan !== 'premium') {
      assert.equal((await api('POST', '/api/mobile/cards', biz.token, { ...base, name: 'De más' })).status, 403)
    }
    assert.equal((await api('GET', '/api/mobile/cards', biz.token)).json.length, max)
  })
  await check(`${plan}: activar, sellar, completar, entregar premio y empezar otra vuelta`, async () => {
    const user = await newUser(`cliente-${plan}`)
    const a = await activate(user, cards[0])
    assert.equal(a.status, 201, JSON.stringify(a.json))
    const [cc] = await must(`customer_cards?select=id,unique_code&id=eq.${a.json.customer_card_id}`)
    for (let vuelta = 1; vuelta <= 2; vuelta++) {
      for (let i = 1; i <= 3; i++) {
        const s = await stamp(biz, cc.unique_code)
        assert.deepEqual([s.status, s.json.currentStamps, s.json.isComplete], [200, i, i === 3], JSON.stringify(s.json))
      }
      const c = await claim(biz, cc.id)
      assert.deepEqual([c.status, c.json.timesCompleted, c.json.renewed], [200, vuelta, true], JSON.stringify(c.json))
    }
    const mine = await api('GET', '/api/mobile/customer-cards', user.token)
    assert.equal(mine.json.cards.length, 1, 'el cliente no ve su tarjeta en la app')
  })
  await check(`${plan}: al eliminar una tarjeta se libera el cupo para otra`, async () => {
    assert.equal((await api('DELETE', `/api/mobile/cards/${cards[0].id}`, biz.token)).status, 204)
    const page = await fetch(`${BASE}/c/${cards[0].slug}`)
    assert.equal(page.status, 404, 'la página pública sigue abierta')
    const r = await api('POST', '/api/mobile/cards', biz.token, { ...base, name: 'Reemplazo' })
    assert.equal(r.status, 201, JSON.stringify(r.json))
  })
}

// ── 2. Editar una tarjeta que ya tiene clientes no los bloquea ──────────────
const biz = await newBusiness('edicion', 'pro', noWait)
await check('bajar los sellos de 8 a 5: quien ya llevaba 5 o más recibe su premio sin sellos de más', async () => {
  const card = await newCard(biz)
  const [c5, c7, c2] = await fill(card, 3, 'bajar')
  await stampTimes(biz, c5, 5); await stampTimes(biz, c7, 7); await stampTimes(biz, c2, 2)
  assert.equal((await edit(biz, card, { stamps_required: 5 })).status, 200)
  for (const c of [c5, c7]) {
    const cc = await cardOf(c)
    assert.equal(cc.status, 'ready_to_claim', `con ${cc.current_stamps} de 5 sellos quedó "${cc.status}"`)
    assert.equal((await claim(biz, cc.id)).status, 200)
  }
  assert.deepEqual([(await cardOf(c2)).current_stamps, (await cardOf(c2)).status], [2, 'active'])
})
await check('subir los sellos de 3 a 6: el premio que ya estaba listo se entrega y el resto sigue', async () => {
  const card = await newCard(biz, { stamps_required: 3 })
  const [listo, medio] = await fill(card, 2, 'subir')
  await stampTimes(biz, listo, 3); await stampTimes(biz, medio, 2)
  assert.equal((await edit(biz, card, { stamps_required: 6 })).status, 200)
  assert.equal((await claim(biz, (await cardOf(listo)).id)).status, 200)
  assert.equal((await stampTimes(biz, medio, 4)).json.isComplete, true)
})
await check('tarjeta de un solo uso: se cierra al canjear y se reabre si el dueño amplía los premios', async () => {
  const card = await newCard(biz, { stamps_required: 2, max_uses_per_customer: 1 })
  const [c] = await fill(card, 1, 'unica')
  await stampTimes(biz, c, 2)
  assert.equal((await claim(biz, (await cardOf(c)).id)).json.renewed, false)
  assert.equal((await stamp(biz, `L-${c.id}`)).status, 400, 'siguió sumando sellos')
  assert.equal((await edit(biz, card, { max_uses_per_customer: 3 })).status, 200)
  const r = await stamp(biz, `L-${c.id}`)
  assert.equal(r.status, 200, `sigue bloqueado: ${r.json?.error}`)
  assert.equal(r.json.currentStamps, 1)
})
await check('quitar el límite de premios también reabre a los clientes', async () => {
  const card = await newCard(biz, { stamps_required: 2, max_uses_per_customer: 1 })
  const [c] = await fill(card, 1, 'sinlimite')
  await stampTimes(biz, c, 2); await claim(biz, (await cardOf(c)).id)
  assert.equal((await edit(biz, card, { max_uses_per_customer: null })).status, 200)
  const r = await stamp(biz, `L-${c.id}`)
  assert.equal(r.status, 200, `sigue bloqueado: ${r.json?.error}`)
})
await check('una tarjeta vencida no sella, no canjea ni se activa; al ampliar la fecha todo vuelve', async () => {
  const card = await newCard(biz, { stamps_required: 2 })
  const [c, listo] = await fill(card, 2, 'vencida')
  await stampTimes(biz, c, 1); await stampTimes(biz, listo, 2)
  const day = (d) => `${new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10)}T00:00:00.000Z`
  assert.equal((await edit(biz, card, { expires_at: day(-3) })).status, 200)
  const user = await newUser('vencida')
  assert.equal((await stamp(biz, `L-${c.id}`)).status, 400)
  assert.equal((await claim(biz, (await cardOf(listo)).id)).status, 400)
  assert.equal((await activate(user, card)).status, 410)
  assert.equal((await edit(biz, card, { expires_at: day(30) })).status, 200)
  assert.equal((await stamp(biz, `L-${c.id}`)).json.isComplete, true)
  assert.equal((await claim(biz, (await cardOf(listo)).id)).status, 200)
  assert.equal((await activate(user, card)).status, 201)
})
await check('pausar una tarjeta: no entran clientes nuevos y los que ya la tienen siguen sellando', async () => {
  const card = await newCard(biz, { stamps_required: 4 })
  const [c] = await fill(card, 1, 'pausa')
  await must(`loyalty_cards?id=eq.${card.id}`, { method: 'PATCH', body: { is_active: false }, token: biz.token })
  const user = await newUser('pausa')
  assert.equal((await activate(user, card)).status, 404)
  assert.equal((await stamp(biz, `L-${c.id}`)).status, 200)
  await must(`loyalty_cards?id=eq.${card.id}`, { method: 'PATCH', body: { is_active: true }, token: biz.token })
  assert.equal((await activate(user, card)).status, 201)
})
await check('eliminar una tarjeta deja entregar el premio que ya estaba completo', async () => {
  const card = await newCard(biz, { stamps_required: 2 })
  const [c] = await fill(card, 1, 'eliminada')
  await stampTimes(biz, c, 2)
  assert.equal((await api('DELETE', `/api/mobile/cards/${card.id}`, biz.token)).status, 204)
  assert.equal((await claim(biz, (await cardOf(c)).id)).status, 200)
})
// Multinivel está apagado (MULTI_LEVEL_ENABLED en src/lib/card-levels.ts): el servidor ignora
// los niveles que mande una versión vieja de la app. Si se vuelve a encender, restaurar la
// prueba anterior (niveles guardados en orden y la tarjeta llega hasta el último).
await check('multinivel apagado: los niveles que llegan se ignoran y la tarjeta queda de un solo premio', async () => {
  const other = await newBusiness('niveles', 'basic', noWait)
  const r = await api('POST', '/api/mobile/cards', other.token, {
    ...base, name: 'Niveles', multi_rewards: true,
    rewards: [{ stamps_required: 6, reward_label: 'Almuerzo' }, { stamps_required: 2, reward_label: 'Café' }],
  })
  assert.equal(r.status, 201, JSON.stringify(r.json))
  assert.equal(r.json.stamps_required, base.stamps_required)
  assert.deepEqual(r.json.rewards ?? [], [])
  assert.notEqual(r.json.multi_rewards, true)
})

// ── 3. Datos inválidos: mensaje claro, nunca un error del servidor ──────────
await check('datos inválidos al crear o editar responden 400 con mensaje, no un error 500', async () => {
  const card = await newCard(biz)
  const bad = [
    { stamps_required: 1 }, { stamps_required: 21 }, { stamps_required: 2.5 }, { name: '' }, { benefit_description: ' ' }, { name: 'x'.repeat(51) },
    { color: 'rojo' }, { expires_at: 'mañana' }, { max_uses_per_customer: -1 }, { max_uses_per_customer: 'dos' }, { max_uses_per_customer: 1.5 },
    { logo_url: 'https://otro-sitio.com/logo.png' },
  ]
  const wrong = []
  for (const b of bad) {
    const post = await api('POST', '/api/mobile/cards', biz.token, { ...base, name: 'Inválida', ...b })
    const patch = await edit(biz, card, b)
    if (post.status !== 400 || !post.json?.error) wrong.push(`crear ${JSON.stringify(b).slice(0, 40)} → ${post.status}`)
    if (patch.status !== 400 || !patch.json?.error) wrong.push(`editar ${JSON.stringify(b).slice(0, 40)} → ${patch.status}`)
  }
  assert.equal(wrong.length, 0, wrong.join(' | '))
})

// ── 4. Editor web en el navegador ───────────────────────────────────────────
const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {})
await check('web: crear una tarjeta sin niveles ni vencimiento, editarla, pausarla y eliminarla', async () => {
  const web = await newBusiness('web', 'basic', noWait)
  const ctx = await browser.newContext()
  await ctx.addCookies([{ ...sessionCookie(web), url: BASE }])
  const page = await ctx.newPage()
  page.setDefaultTimeout(15_000)
  const save = async () => {
    await page.locator('button[type=submit][form=card-form], #card-form button[type=submit]').first().click()
    await page.waitForURL(`${BASE}/cards`, { timeout: 60_000 })
    await page.getByRole('heading', { name: 'Mis tarjetas' }).waitFor()
  }
  await page.goto(`${BASE}/cards/nueva`, { waitUntil: 'networkidle' })
  await page.getByPlaceholder('Ej: Café de la casa').fill('Hecha en la web')
  await page.getByPlaceholder('Ej: 1 café gratis').fill('Postre')
  await save()
  const read = async () => (await must(`loyalty_cards?select=id,name,design_config&business_id=eq.${web.id}`))[0]
  const card = await read()
  assert.equal(card.design_config.multi_rewards, false, 'quedó marcada con varios niveles sin haberlos activado')
  await page.goto(`${BASE}/cards/${card.id}/editar`, { waitUntil: 'networkidle' })
  await page.getByPlaceholder('Ej: Café de la casa').fill('Editada en la web')
  await save()
  assert.equal((await read()).name, 'Editada en la web')

  // Pausar y eliminar desde el panel lateral.
  const flags = async () => (await must(`loyalty_cards?select=is_active,deleted_at&id=eq.${card.id}`))[0]
  const until = async (ok, what) => {
    for (let i = 0; i < 40; i++) { if (ok(await flags())) return; await page.waitForTimeout(250) }
    assert.fail(what)
  }
  await page.locator('main').getByText('Editada en la web').first().click()
  await page.getByRole('switch', { name: 'Tarjeta activa' }).click()
  await until((f) => !f.is_active, 'no se pausó')
  await page.getByRole('button', { name: /Eliminar tarjeta/ }).click()
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await until((f) => !f || f.deleted_at, 'no se eliminó') // sin clientes se borra la fila
  await ctx.close()
})
await browser.close()

const failed = results.filter((ok) => !ok).length
console.log(`\n=== ${results.length - failed}/${results.length} pruebas de tarjetas OK ===`)
process.exit(failed ? 1 : 0)
