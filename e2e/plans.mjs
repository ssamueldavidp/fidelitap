// Prueba de planes: verifica contra la API real (Next.js + Supabase local con seed.sql) que cada
// plan da y limita lo que promete: tarjetas, clientes, campañas push, geofencing, Tiendas
// cercanas y la baja automática a Gratis al vencer una suscripción cancelada o impaga.
//
// Requiere: `pnpm supabase db reset` (deja el seed limpio), `pnpm dev` corriendo y .env.local con
// las llaves locales. MODIFICA la base local. Uso: pnpm test:plans
import assert from 'node:assert/strict'

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000'
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
const CRON = process.env.CRON_SECRET
// Contraseña de las cuentas del seed local: se pasa por entorno, nunca en el código.
const PASSWORD = process.env.E2E_TEST_PASSWORD

if (!SB || !ANON || !SERVICE || !CRON || !PASSWORD) {
  console.error('Faltan NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY o CRON_SECRET')
  process.exit(1)
}

const results = []
async function check(name, fn) {
  try {
    await fn()
    results.push([true, name])
    console.log(`✓ ${name}`)
  } catch (err) {
    results.push([false, name])
    console.log(`✗ ${name}\n    ${err.message}`)
  }
}

// ── helpers ────────────────────────────────────────────────────────────────
const svcHeaders = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' }

async function rest(path, init = {}) {
  const res = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { ...svcHeaders, Prefer: 'return=representation', ...init.headers } })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

async function token(email) {
  const res = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const json = await res.json()
  if (!json.access_token) throw new Error(`login ${email}: ${JSON.stringify(json)}`)
  return json.access_token
}

async function createConfirmedUser(email) {
  const res = await fetch(`${SB}/auth/v1/admin/users`, {
    method: 'POST',
    headers: svcHeaders,
    body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }),
  })
  if (!res.ok && res.status !== 422) throw new Error(`crear usuario ${email}: ${res.status} ${await res.text()}`)
  return token(email)
}

async function api(method, path, tok, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  let json = null
  try { json = await res.json() } catch { /* vacío */ }
  return { status: res.status, json }
}

const OWNERS = {
  free: 'owner-free@demo.co',
  basic: 'owner-basic@demo.co',
  pro: 'owner-pro@demo.co',
  premium: 'owner-premium@demo.co',
}
const EXPECTED_MAX_CARDS = { free: 1, basic: 3, pro: 10, premium: null }

const tokens = {}
const business = {}
for (const [plan, email] of Object.entries(OWNERS)) {
  tokens[plan] = await token(email)
  const [biz] = await rest(`businesses?select=id,name,plan&plan=eq.${plan}&limit=1`)
  assert.ok(biz, `no hay negocio ${plan} en el seed`)
  business[plan] = biz
}

async function cardCount(plan) {
  const rows = await rest(`loyalty_cards?select=id&business_id=eq.${business[plan].id}&deleted_at=is.null`)
  return rows.length
}

// ── 1. Tarjetas por plan ───────────────────────────────────────────────────
for (const plan of ['free', 'basic', 'pro', 'premium']) {
  const max = EXPECTED_MAX_CARDS[plan]
  await check(`Plan ${plan}: ${max === null ? 'tarjetas ilimitadas' : `máximo ${max} tarjeta(s)`}`, async () => {
    const target = max ?? 12 // premium: crea más que el tope de Pro para probar que no hay límite
    let n = await cardCount(plan)
    while (n < target) {
      const r = await api('POST', '/api/mobile/cards', tokens[plan], {
        name: `Prueba ${plan} ${n + 1}`,
        stamps_required: 8,
        benefit_description: 'Café gratis',
      })
      assert.equal(r.status, 201, `tarjeta ${n + 1}: ${r.status} ${JSON.stringify(r.json)}`)
      n++
    }
    if (max !== null) {
      const over = await api('POST', '/api/mobile/cards', tokens[plan], {
        name: `Prueba ${plan} sobre el límite`,
        stamps_required: 8,
        benefit_description: 'Café gratis',
      })
      assert.equal(over.status, 403, `debió rechazar la tarjeta ${max + 1}: ${over.status}`)
    }
  })
}

// ── 2. Campañas push: solo Pro y Premium ───────────────────────────────────
for (const plan of ['free', 'basic', 'pro', 'premium']) {
  const allowed = plan === 'pro' || plan === 'premium'
  await check(`Plan ${plan}: campañas push ${allowed ? 'permitidas' : 'bloqueadas'}`, async () => {
    const future = new Date(Date.now() + 3600_000).toISOString()
    const r = await api('POST', '/api/mobile/campaigns', tokens[plan], {
      title: 'Promo de prueba',
      body: 'Hoy doble sello',
      scheduledAt: future,
    })
    if (allowed) assert.equal(r.status, 201, `${r.status} ${JSON.stringify(r.json)}`)
    else {
      assert.equal(r.status, 400)
      assert.match(r.json?.error ?? '', /Pro o Premium/)
    }
  })
}

// ── 3. Geofencing: solo Pro y Premium ──────────────────────────────────────
for (const plan of ['free', 'basic', 'pro', 'premium']) {
  const allowed = plan === 'pro' || plan === 'premium'
  await check(`Plan ${plan}: alertas de proximidad ${allowed ? 'se pueden activar' : 'no se activan'}`, async () => {
    await api('PATCH', '/api/mobile/settings', tokens[plan], { geofence_enabled: true, geofence_radius_m: 300 })
    const [row] = await rest(`businesses?select=geofence_enabled&id=eq.${business[plan].id}`)
    assert.equal(row.geofence_enabled, allowed)
  })
}

// ── 4. Tiendas cercanas: solo Pro y Premium activos ────────────────────────
await check('Tiendas cercanas muestra Pro y Premium, no Gratis ni Básico', async () => {
  const r = await api('GET', '/api/mobile/directory/businesses', tokens.free)
  assert.equal(r.status, 200, JSON.stringify(r.json))
  const names = (r.json.stores ?? []).map((s) => s.name)
  assert.ok(names.includes(business.pro.name), `falta ${business.pro.name}: ${names}`)
  assert.ok(names.includes(business.premium.name), `falta ${business.premium.name}: ${names}`)
  assert.ok(!names.includes(business.free.name), 'aparece el negocio Gratis')
  assert.ok(!names.includes(business.basic.name), 'aparece el negocio Básico')
})

// ── 5. Límite de clientes (Gratis = 20) ────────────────────────────────────
await check('Plan free: el cliente 21 no puede activar tarjeta; en Básico sí', async () => {
  const [freeCard] = await rest(`loyalty_cards?select=id,slug&business_id=eq.${business.free.id}&deleted_at=is.null&limit=1`)
  const existing = await rest(`customer_cards?select=id&loyalty_card_id=eq.${freeCard.id}`)
  // Rellena hasta 20 clientes directamente en la base.
  for (let i = existing.length; i < 20; i++) {
    const [c] = await rest('customers', {
      method: 'POST',
      body: JSON.stringify({ email: `relleno${i}@fidelitap-test.co`, name: `Relleno ${i}` }),
    })
    await rest('customer_cards', {
      method: 'POST',
      body: JSON.stringify({ customer_id: c.id, loyalty_card_id: freeCard.id, unique_code: `RELLENO-${i}-${Date.now()}` }),
    })
  }
  const email = 'cliente21@fidelitap-test.co'
  const tok = await createConfirmedUser(email)
  const profile = { name: 'Cliente 21', email, data_consent: true, marketing_consent: false }
  const blocked = await api('POST', '/api/mobile/activate', tok, { ...profile, slug: freeCard.slug })
  assert.equal(blocked.status, 403, `Gratis: ${blocked.status} ${JSON.stringify(blocked.json)}`)

  const [basicCard] = await rest(`loyalty_cards?select=slug&business_id=eq.${business.basic.id}&deleted_at=is.null&limit=1`)
  const ok = await api('POST', '/api/mobile/activate', tok, { ...profile, slug: basicCard.slug })
  assert.equal(ok.status, 201, `Básico: ${ok.status} ${JSON.stringify(ok.json)}`)
})

// ── 6. Vencimientos: baja automática a Gratis ──────────────────────────────
await check('Suscripción cancelada y vencida baja a Gratis; impaga con 3 días de gracia también', async () => {
  const past = new Date(Date.now() - 86400_000).toISOString()
  const future = new Date(Date.now() + 10 * 86400_000).toISOString()
  // Premium canceló y ya pasó su fecha de corte → baja.
  await rest(`businesses?id=eq.${business.premium.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ subscription_status: 'pending_cancel', subscription_end_date: past }),
  })
  // Pro canceló pero aún le quedan días → conserva el plan.
  await rest(`businesses?id=eq.${business.pro.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ subscription_status: 'pending_cancel', subscription_end_date: future }),
  })
  // Básico con cobro rechazado hace 4 días (> 3 de gracia) → baja.
  await rest(`businesses?id=eq.${business.basic.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ subscription_status: 'past_due', subscription_end_date: new Date(Date.now() - 4 * 86400_000).toISOString() }),
  })

  const unauth = await fetch(`${BASE}/api/subscriptions/jobs/downgrade-expired`, { method: 'POST' })
  assert.equal(unauth.status, 401, 'el cron debe exigir CRON_SECRET')

  const res = await fetch(`${BASE}/api/subscriptions/jobs/downgrade-expired`, { headers: { Authorization: `Bearer ${CRON}` } })
  assert.equal(res.status, 200, await res.text())

  const rows = await rest(`businesses?select=id,plan&id=in.(${business.premium.id},${business.pro.id},${business.basic.id})`)
  const plan = Object.fromEntries(rows.map((r) => [r.id, r.plan]))
  assert.equal(plan[business.premium.id], 'free', 'Premium vencido debió bajar a free')
  assert.equal(plan[business.pro.id], 'pro', 'Pro con días restantes debió seguir en pro')
  assert.equal(plan[business.basic.id], 'free', 'Básico impago debió bajar a free')

  // Tras bajar a Gratis, Premium ya no puede crear tarjetas (tiene más de 1).
  const r = await api('POST', '/api/mobile/cards', tokens.premium, { name: 'Después de bajar', stamps_required: 8, benefit_description: 'x' })
  assert.equal(r.status, 403, `debió bloquear: ${r.status}`)
})

const failed = results.filter(([ok]) => !ok)
console.log(`\n=== ${results.length - failed.length}/${results.length} pruebas de planes OK ===`)
process.exit(failed.length ? 1 : 0)
