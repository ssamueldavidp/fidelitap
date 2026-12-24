// Utilidades compartidas por e2e/limits.mjs y e2e/cards.mjs: crean negocios, tarjetas y clientes propios
// en la base LOCAL y firman sus sesiones.
import crypto from 'node:crypto'

export const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000'
export const SB = process.env.NEXT_PUBLIC_SUPABASE_URL
export const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
export const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
export const JWT_SECRET = process.env.SUPABASE_JWT_SECRET
export const CRON = process.env.CRON_SECRET

if (!SB || !ANON || !SERVICE || !JWT_SECRET || !CRON) {
  console.error('Faltan llaves de Supabase, SUPABASE_JWT_SECRET o CRON_SECRET en .env.local')
  process.exit(1)
}
if (!['127.0.0.1', 'localhost'].includes(new URL(SB).hostname)) {
  console.error('Esta prueba crea miles de filas: solo se permite contra Supabase local.')
  process.exit(1)
}

export const RUN = crypto.randomBytes(4).toString('hex')
export const results = []
// E2E_ONLY=texto corre solo las pruebas cuyo nombre lo contiene (para repetir una que falló).
export async function check(name, fn) {
  if (process.env.E2E_ONLY && !name.includes(process.env.E2E_ONLY)) return
  try {
    const note = await fn()
    results.push(true)
    console.log(`✓ ${name}${note ? ` — ${note}` : ''}`)
  } catch (err) {
    results.push(false)
    console.log(`✗ ${name}\n    ${err.message.split('\n')[0]}`)
  }
}

// ── helpers ────────────────────────────────────────────────────────────────
export async function rest(path, { method = 'GET', body, token = SERVICE, prefer = 'return=representation' } = {}) {
  const res = await fetch(`${SB}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: token === SERVICE ? SERVICE : ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  return { ok: res.ok, status: res.status, data: text ? JSON.parse(text) : null, range: res.headers.get('content-range') }
}
export async function must(path, init) {
  const r = await rest(path, init)
  if (!r.ok) throw new Error(`${path.slice(0, 80)} → ${r.status} ${JSON.stringify(r.data)}`)
  return r.data
}
export async function count(path) {
  const r = await rest(path, { method: 'HEAD', prefer: 'count=exact' })
  return Number(r.range?.split('/')[1])
}

// Se firma la sesión aquí en vez de iniciar sesión: Supabase local limita los logins por IP.
export function sign(user) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const data = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({
    sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600,
  })}`
  return `${data}.${crypto.createHmac('sha256', JWT_SECRET).update(data).digest('base64url')}`
}
export async function newUser(tag) {
  const email = `${tag}-${RUN}@fidelitap-test.co`
  const res = await fetch(`${SB}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, email_confirm: true }),
  })
  const user = await res.json()
  if (!user.id) throw new Error(`crear usuario ${email}: ${JSON.stringify(user)}`)
  return { id: user.id, email, token: sign(user) }
}
export const newUsers = (tag, n) => Promise.all(Array.from({ length: n }, (_, i) => newUser(`${tag}${i}`)))

export async function newBusiness(tag, plan, extra = {}) {
  const owner = await newUser(`dueno-${tag}`)
  const [biz] = await must('businesses', {
    method: 'POST',
    body: { owner_id: owner.id, name: `Negocio ${tag} ${RUN}`, email: owner.email, plan, subscription_status: 'active', ...extra },
  })
  return { ...biz, token: owner.token, owner }
}
let slugN = 0
export async function newCard(biz, extra = {}) {
  const [card] = await must('loyalty_cards', {
    method: 'POST',
    body: {
      business_id: biz.id, name: `Tarjeta ${++slugN}`, stamps_required: 8, benefit_description: 'Café gratis',
      design_config: { color: '#00C896', stamp_icon: 'ph:star' }, slug: `limites-${RUN}-${slugN}`, ...extra,
    },
  })
  return card
}
export async function fill(card, n, tag) {
  const rows = Array.from({ length: n }, (_, i) => ({
    id: crypto.randomUUID(), email: `${tag}-${i}-${RUN}@relleno-test.co`, name: `Cliente ${tag} ${i}`,
  }))
  for (let i = 0; i < n; i += 500) {
    const part = rows.slice(i, i + 500)
    await must('customers', { method: 'POST', body: part, prefer: 'return=minimal' })
    await must('customer_cards', {
      method: 'POST', prefer: 'return=minimal',
      body: part.map((c) => ({ customer_id: c.id, loyalty_card_id: card.id, unique_code: `L-${c.id}` })),
    })
  }
  return rows
}
export async function api(method, path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  let json = null
  try { json = await res.json() } catch { /* vacío */ }
  return { status: res.status, json }
}
export const activate = (user, card) =>
  api('POST', '/api/mobile/activate', user.token, { name: 'Cliente Prueba', email: user.email, data_consent: true, slug: card.slug })
export const createCard = (biz, name) =>
  api('POST', '/api/mobile/cards', biz.token, { name, stamps_required: 8, benefit_description: 'Café gratis' })
export const stamp = (biz, code) => api('POST', '/api/mobile/add-stamp', biz.token, { uniqueCode: code })
export const tally = (rs) => rs.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {})

/** Cookie de sesión del dueño, para pedir las páginas del panel web. */
export function sessionCookie(biz) {
  const session = {
    access_token: biz.token, refresh_token: 'x', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: biz.owner.id },
  }
  return {
    name: `sb-${new URL(SB).hostname.split('.')[0]}-auth-token`,
    value: `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`,
  }
}
