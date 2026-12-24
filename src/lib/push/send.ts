import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { chunk, fetchAll } from '@/lib/supabase/fetch-all'
import { isPushEligible } from '@/lib/push/eligibility'
import { sendPushToTokens, type PushPayload } from '@/lib/push/firebase'
import { sendWebPush } from '@/lib/push/webpush'

type ServiceClient = ReturnType<typeof createServiceClient>

export type { PushPayload }

// Re-export for callers that previously imported isPushEligible from this file
export { isPushEligible }

/**
 * Tipo de aviso, para respetar lo que el cliente eligió en Perfil → Notificaciones.
 *  - promotions: campañas del negocio
 *  - reminders:  progreso de sellos, premio listo y recordatorio de 14 días
 */
export type PushKind = 'promotions' | 'reminders'

const PREF_COLUMN: Record<PushKind, 'notify_promotions' | 'notify_reminders'> = {
  promotions: 'notify_promotions',
  reminders: 'notify_reminders',
}

/** Tienda que envía el aviso: filtra a quien la silenció y pone su nombre en el título. */
type StoreScope = { businessId: string; storeName?: string | null }

/** Antepone el nombre de la tienda al título si no lo trae ya. */
function withStoreName(title: string, storeName?: string | null): string {
  const name = storeName?.trim()
  if (!name || title.toLowerCase().includes(name.toLowerCase())) return title
  return `${name}: ${title}`
}

type PushSub = { id: string; endpoint: string; p256dh: string; auth: string }

/** Celulares y navegadores de un grupo de clientes, sin quienes silenciaron la tienda o este tipo de aviso. */
async function findDestinations(
  service: ServiceClient,
  customerIds: string[],
  kind: PushKind,
  store?: StoreScope
): Promise<{ tokens: string[]; subs: PushSub[] }> {
  const none = { tokens: [], subs: [] }
  if (store) {
    // Quien apagó las notificaciones de esta tienda en su tarjeta no las recibe.
    const { data: muted, error } = await service
      .from('customer_cards')
      .select('customer_id, loyalty_cards!inner(business_id)')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .eq('loyalty_cards.business_id' as any, store.businessId)
      .eq('notify_push', false)
      .in('customer_id', customerIds)
    if (error) throw error
    const mutedIds = new Set(((muted ?? []) as { customer_id: string }[]).map((r) => r.customer_id))
    customerIds = customerIds.filter((id) => !mutedIds.has(id))
    if (customerIds.length === 0) return none
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: allowedRows, error: allowedError } = await (service as any)
    .from('customers')
    .select('id, auth_user_id')
    .in('id', customerIds)
    .eq(PREF_COLUMN[kind], true)
  if (allowedError) throw allowedError
  const allowed = (allowedRows ?? []) as { id: string; auth_user_id: string | null }[]
  if (allowed.length === 0) return none

  const allowedIds = allowed.map((c) => c.id)
  // El token del celular se guarda por usuario de la app. Ese usuario puede estar en
  // customers.auth_user_id (registro/recuperación en la app) o solo en
  // customer_cards.linked_auth_user_id (cliente que activó la tarjeta escaneando el QR
  // del negocio). Se usan los dos para no dejar clientes sin aviso.
  const { data: linkedRows, error: linkedError } = await service
    .from('customer_cards')
    .select('linked_auth_user_id')
    .in('customer_id', allowedIds)
    .not('linked_auth_user_id', 'is', null)
  if (linkedError) throw linkedError
  const authUserIds = Array.from(new Set([
    ...allowed.map((c) => c.auth_user_id),
    ...((linkedRows ?? []) as { linked_auth_user_id: string | null }[]).map((r) => r.linked_auth_user_id),
  ].filter((v): v is string => !!v)))

  // La suscripción del navegador es por tienda: solo la de la tienda que envía.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let subQuery = (service as any)
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('customer_id', allowedIds)
    .eq('active', true)
  if (store) subQuery = subQuery.eq('business_id', store.businessId)

  const [tokenResults, subRes] = await Promise.all([
    Promise.all(chunk(authUserIds).map((ids) => service.from('device_tokens').select('fcm_token').in('user_id', ids))),
    subQuery,
  ])
  const failed = subRes.error ?? tokenResults.find((r) => r.error)?.error
  if (failed) throw failed
  return {
    tokens: tokenResults.flatMap((r) => (r.data ?? []).map((t) => t.fcm_token)),
    subs: (subRes.data ?? []) as PushSub[],
  }
}

// Sends to both delivery channels for a set of customer_ids: FCM device
// tokens (mobile app, keyed by the customer's auth user) and browser Web Push
// subscriptions (opted in from the public activation success screen, no app
// installed). Skips customers who turned off this kind of notice. Deactivates
// any subscription the push service reports as gone. Returns the combined count.
async function sendToCustomers(
  service: ServiceClient,
  customerIds: string[],
  payload: PushPayload,
  kind: PushKind,
  store?: StoreScope
): Promise<number> {
  if (customerIds.length === 0) return 0

  if (store) payload = { ...payload, title: withStoreName(payload.title, store.storeName) }

  // Por grupos: con cientos de ids la consulta fallaba y la campaña salía "enviada" a 0 clientes.
  const tokenSet = new Set<string>()
  const subs: PushSub[] = []
  const groups = chunk(Array.from(new Set(customerIds)))
  for (let i = 0; i < groups.length; i += 5) {
    const found = await Promise.all(groups.slice(i, i + 5).map((ids) => findDestinations(service, ids, kind, store)))
    for (const d of found) {
      d.tokens.forEach((t) => tokenSet.add(t))
      subs.push(...d.subs)
    }
  }
  const tokens = Array.from(tokenSet)

  // Los tokens que Firebase da por muertos (app desinstalada, sesión cerrada) se borran.
  const fcmSent = tokens.length > 0
    ? await sendPushToTokens(tokens, payload, async (stale) => {
        for (const part of chunk(stale, 50)) await service.from('device_tokens').delete().in('fcm_token', part)
      })
    : 0

  const { sent: webSent, expired } = await sendWebPush(subs, { title: payload.title, body: payload.body })
  for (const part of chunk(expired)) {
    await service.from('push_subscriptions').update({ active: false }).in('id', part)
  }

  return fcmSent + webSent
}

/**
 * Sends a push notification to a given customer_card's owner, on every
 * channel they're reachable on (mobile app FCM token, browser Web Push
 * subscription). Returns count sent.
 */
export async function sendPushToCustomerCard(
  _serviceClient: ServiceClient,
  customerCardId: string,
  payload: PushPayload,
  kind: PushKind = 'reminders'
): Promise<number> {
  const service = createServiceClient()

  // Resolve customer_id from customer_cards
  const { data: cc } = await service
    .from('customer_cards')
    .select('customer_id, loyalty_cards(business_id, businesses(name))')
    .eq('id', customerCardId)
    .maybeSingle()

  if (!cc?.customer_id) return 0
  const lc = cc.loyalty_cards as unknown as { business_id: string; businesses: { name: string } | null } | null

  return sendToCustomers(
    service,
    [cc.customer_id],
    payload,
    kind,
    lc ? { businessId: lc.business_id, storeName: lc.businesses?.name } : undefined
  )
}

/** Clientes del negocio (o de una de sus tarjetas), todos: sin el tope de 1.000 filas de Supabase. */
async function getAudience(service: ServiceClient, businessId: string, loyaltyCardId?: string | null): Promise<string[]> {
  const rows = await fetchAll((from, to) => {
    const query = service
      .from('customer_cards')
      .select('customer_id, loyalty_cards!inner(business_id)')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .eq('loyalty_cards.business_id' as any, businessId)
      .order('id')
      .range(from, to)
    return loyaltyCardId ? query.eq('loyalty_card_id', loyaltyCardId) : query
  })
  return Array.from(new Set(rows.map((r) => r.customer_id)))
}

/**
 * Sends a campaign push to every customer with active cards for a business,
 * optionally filtered to one specific loyalty card.
 * Checks plan eligibility (Pro/Premium) before sending.
 * Returns count sent.
 */
export async function sendCampaignPush(
  _serviceClient: ServiceClient,
  params: { businessId: string; loyaltyCardId: string | null; title: string; body: string }
): Promise<number> {
  const service = createServiceClient()

  // Check plan eligibility
  const { data: business } = await service
    .from('businesses')
    .select('name, plan, subscription_status')
    .eq('id', params.businessId)
    .single()

  if (!business || !isPushEligible(business.plan, business.subscription_status)) return 0

  const customerIds = await getAudience(service, params.businessId, params.loyaltyCardId)
  return sendToCustomers(service, customerIds, { title: params.title, body: params.body }, 'promotions', {
    businessId: params.businessId,
    storeName: business.name,
  })
}

/**
 * Sends a push notification to a customer by their customer ID.
 * Convenience wrapper used when you already have the customer_id.
 */
export async function sendPushToCustomer(
  customerId: string,
  payload: PushPayload,
  kind: PushKind = 'reminders'
): Promise<void> {
  const service = createServiceClient()
  await sendToCustomers(service, [customerId], payload, kind)
}

/**
 * Sends a push to all customers of a business, on every channel they're
 * reachable on. Does NOT check plan eligibility — caller is responsible.
 * Returns count sent.
 */
export async function sendPushToBusinessCustomers(
  businessId: string,
  payload: PushPayload
): Promise<number> {
  const service = createServiceClient()

  const customerIds = await getAudience(service, businessId)
  if (customerIds.length === 0) return 0
  const { data: biz } = await service.from('businesses').select('name').eq('id', businessId).maybeSingle()

  return sendToCustomers(service, customerIds, payload, 'promotions', { businessId, storeName: biz?.name })
}
