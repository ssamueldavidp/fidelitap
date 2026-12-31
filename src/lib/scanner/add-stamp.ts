import type { SupabaseClient } from '@supabase/supabase-js'
import { sendApnsPush } from '@/lib/wallet/apns'
import { updateGoogleWalletStamps } from '@/lib/wallet/google'
import { sendCardComplete } from '@/lib/email/send-card-complete'
import { sendStampAdded } from '@/lib/email/send-stamp-added'
import { customerUnsubscribeUrl } from '@/lib/email/unsubscribe'
import { sendPushToCustomerCard } from '@/lib/push/send'
import { isPushEligible } from '@/lib/push/eligibility'
import { MULTI_LEVEL_ENABLED } from '@/lib/card-levels'
import { stampRateLimit } from '@/lib/rate-limit'
import { isCustomerPaused, pausedCustomerMessage } from '@/lib/customer-limit'
import { getPlanLimits } from '@/lib/plan-limits'

/** Mensaje de error si la tarjeta ya venció (expires_at es el último día válido), o null. */
export function expiredMessage(expiresAt: string | null | undefined, now = new Date()): string | null {
  if (!expiresAt) return null
  const end = new Date(expiresAt)
  if (Number.isNaN(end.getTime())) return null
  // Los editores guardan solo la fecha (queda a medianoche UTC): la tarjeta vale hasta el
  // final de ese día en Colombia (UTC-5), no hasta las 7 p. m. del día anterior.
  const dateOnly =
    /^\d{4}-\d{2}-\d{2}$/.test(expiresAt) ||
    (end.getUTCHours() === 0 && end.getUTCMinutes() === 0 && end.getUTCSeconds() === 0)
  const limit = dateOnly ? new Date(`${end.toISOString().slice(0, 10)}T23:59:59-05:00`) : end
  if (now <= limit) return null
  const day = limit.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })
  return `Esta tarjeta venció el ${day}. Ya no acumula sellos ni premios.`
}

export type CardStatus = 'active' | 'ready_to_claim' | 'claimed'

export type StampResult =
  | { error: string }
  | {
      customerCardId: string
      customerName: string
      currentStamps: number
      stampsRequired: number
      isComplete: boolean
      timesCompleted: number
      status: CardStatus
    }

export type ClaimResult =
  | { error: string }
  | {
      timesCompleted: number
      status: CardStatus
      /** false: el cliente ya usó todos los premios que permite la tarjeta y no se reinicia. */
      renewed: boolean
      maxUsesPerCustomer: number | null
    }

/** Texto para el negocio cuando la tarjeta del cliente ya no se renueva. */
export function rewardLimitMessage(maxUses: number | null | undefined): string {
  if (!maxUses) return 'Este cliente ya canjeó todos los premios de esta tarjeta.'
  return maxUses === 1
    ? 'Este cliente ya canjeó el premio de esta tarjeta (es de un solo uso).'
    : `Este cliente ya canjeó los ${maxUses} premios que permite esta tarjeta.`
}

export interface AddStampParams {
  serviceClient: SupabaseClient
  businessId: string
  businessName: string
  businessPlan: string
  businessSubscriptionStatus: string | null
  stampCooldownSeconds: number
  ownerId: string
  uniqueCode: string
}

// Single source of truth for "add a stamp" — called by both the web
// dashboard scanner (src/app/(dashboard)/scanner/actions.ts) and the
// Flutter app's scanner (src/app/api/mobile/add-stamp/route.ts). Keep it
// that way: this used to be duplicated between the two call sites and the
// implementations drifted (web had Web Push progress/completion
// notifications, mobile had multi-level card_rewards support for the
// Google Wallet label — neither client had both).
export async function addStampForBusiness(params: AddStampParams): Promise<StampResult> {
  const {
    serviceClient,
    businessId,
    businessName,
    businessPlan,
    businessSubscriptionStatus,
    stampCooldownSeconds,
    ownerId,
    uniqueCode,
  } = params

  // Tope por negocio (60 sellos/min): frena un escáner automatizado o una sesión robada.
  try {
    const { success } = await stampRateLimit.limit(businessId)
    if (!success) return { error: 'Demasiados sellos seguidos. Espera un momento.' }
  } catch (err) {
    console.error('[add-stamp] rate limit', err instanceof Error ? err.message : err)
  }

  if (typeof uniqueCode !== 'string' || uniqueCode.length < 4 || uniqueCode.length > 64) {
    return { error: 'Código QR inválido' }
  }

  const { data: ccRaw } = await serviceClient
    .from('customer_cards')
    .select(`
      id,
      wallet_pass_serial,
      wallet_auth_token,
      loyalty_card_id,
      near_completion_notified_at,
      linked_auth_user_id,
      customer_id,
      loyalty_cards ( id, stamps_required, benefit_description, business_id, push_notify_threshold, expires_at, deleted_at, max_uses_per_customer ),
      customers ( name, email, auth_user_id, notify_reminders )
    `)
    .eq('unique_code', uniqueCode.trim())
    .maybeSingle()

  if (!ccRaw) return { error: 'Código QR inválido' }

  const cc = ccRaw as unknown as {
    id: string
    wallet_pass_serial: string | null
    wallet_auth_token: string | null
    loyalty_card_id: string
    near_completion_notified_at: string | null
    linked_auth_user_id: string | null
    customer_id: string
    loyalty_cards: {
      id: string
      stamps_required: number
      benefit_description: string | null
      business_id: string
      push_notify_threshold: number
      expires_at: string | null
      deleted_at: string | null
      max_uses_per_customer: number | null
    } | null
    customers: { name: string; email: string | null; auth_user_id: string | null; notify_reminders: boolean | null } | null
  }

  const card = cc.loyalty_cards
  if (!card || card.business_id !== businessId) {
    return { error: 'Esta tarjeta pertenece a otro negocio' }
  }

  // Una tarjeta eliminada no acumula sellos (sus clientes ya no cuentan en el límite del plan). Los
  // premios que ya estaban completos sí se pueden entregar.
  if (card.deleted_at) return { error: 'Esta tarjeta fue eliminada. Ya no acumula sellos.' }

  // Una tarjeta vencida ya no acumula sellos.
  const expired = expiredMessage(card.expires_at)
  if (expired) return { error: expired }

  // Bajó a un plan con menos cupos que los clientes que tiene: solo los más antiguos siguen sellando.
  if (await isCustomerPaused(serviceClient, { id: businessId, plan: businessPlan }, cc.customer_id)) {
    return { error: pausedCustomerMessage(getPlanLimits(businessPlan).maxCustomers) }
  }

  // Cooldown check — only count 'stamp' type events
  if (stampCooldownSeconds > 0) {
    const { data: lastStamp } = await serviceClient
      .from('stamp_events')
      .select('created_at')
      .eq('customer_card_id', cc.id)
      .eq('type', 'stamp')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (lastStamp) {
      const secondsSinceLast = (Date.now() - new Date(lastStamp.created_at).getTime()) / 1000
      if (secondsSinceLast < stampCooldownSeconds) {
        const waitMinutes = Math.ceil((stampCooldownSeconds - secondsSinceLast) / 60)
        return { error: `Espera ${waitMinutes} min antes del próximo sello` }
      }
    }
  }

  const { data: stampResult, error: rpcError } = await serviceClient.rpc('add_stamp', {
    p_card_id: cc.id,
  })

  if (rpcError || !stampResult) return { error: 'Error al agregar sello' }

  const result = stampResult as {
    current_stamps?: number
    is_complete?: boolean
    times_completed?: number
    status?: string
    added?: boolean
    cooldown_left?: number
  }

  if (
    result.current_stamps === undefined ||
    result.is_complete === undefined ||
    result.times_completed === undefined
  ) {
    return { error: 'Error al agregar sello' }
  }

  // La tarjeta ya cerró: el cliente usó todos los premios que la tienda permite.
  if (result.status === 'claimed') return { error: rewardLimitMessage(card.max_uses_per_customer) }

  const currentStamps = result.current_stamps
  const isComplete = result.is_complete
  const timesCompleted = result.times_completed
  const status = (result.status ?? 'active') as CardStatus

  // Otro escaneo simultáneo ya puso el sello, o el premio está pendiente de entregar: no se registra
  // otro sello ni se repiten correos y notificaciones.
  if (result.added === false) {
    if (result.cooldown_left) {
      return { error: `Espera ${Math.ceil(result.cooldown_left / 60)} min antes del próximo sello` }
    }
    return {
      customerCardId: cc.id,
      customerName: cc.customers?.name ?? 'Cliente',
      currentStamps,
      stampsRequired: card.stamps_required,
      isComplete,
      timesCompleted,
      status,
    }
  }

  // Fetch next reward label for multi-level cards
  const { data: cardRewards } = await serviceClient
    .from('card_rewards')
    .select('stamps_required, reward_label')
    .eq('loyalty_card_id', card.id)
    .order('stamps_required', { ascending: true })

  const nextReward = (cardRewards ?? []).find((r) => r.stamps_required > currentStamps)
  const nextRewardLabel = MULTI_LEVEL_ENABLED ? nextReward?.reward_label : undefined

  // Record stamp event with type='stamp'
  await serviceClient.from('stamp_events').insert({
    customer_card_id: cc.id,
    business_id: businessId,
    stamped_by: ownerId,
    scan_token: crypto.randomUUID(),
    type: 'stamp',
  })

  const remaining = card.stamps_required - currentStamps
  const shouldNotifyProgress =
    !isComplete &&
    remaining === card.push_notify_threshold &&
    !cc.near_completion_notified_at &&
    isPushEligible(businessPlan, businessSubscriptionStatus)

  const { error: progressUpdateError } = await serviceClient
    .from('customer_cards')
    .update({
      last_stamp_at: new Date().toISOString(),
      ...(shouldNotifyProgress ? { near_completion_notified_at: new Date().toISOString() } : {}),
    })
    .eq('id', cc.id)

  if (progressUpdateError) {
    console.error('[addStamp] failed to update last_stamp_at/near_completion_notified_at', progressUpdateError)
  }

  let pushTokens: string[] = []
  if (cc.wallet_pass_serial) {
    const { data: registrations } = await serviceClient
      .from('device_registrations')
      .select('push_token')
      .eq('serial_number', cc.wallet_pass_serial)
    pushTokens = registrations?.map((r) => r.push_token) ?? []
  }

  const skipWalletUpdate = businessPlan === 'free'
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'
  const customerEmail = cc.customers?.email
  // Los enlaces de Wallet del correo necesitan el token del pase (sin él la ruta responde 401).
  let walletToken = cc.wallet_auth_token
  if (customerEmail && !walletToken) {
    walletToken = crypto.randomUUID()
    const { error: tokenError } = await serviceClient
      .from('customer_cards')
      .update({ wallet_auth_token: walletToken })
      .eq('id', cc.id)
    if (tokenError) walletToken = null
  }
  const walletQuery = walletToken ? `?token=${encodeURIComponent(walletToken)}` : ''
  // Único correo de progreso: "te falta 1 sello", y solo a quien no tiene otro canal (ni la app ni
  // notificaciones web). Pasa una vez por ciclo porque los sellos solo suben hasta canjear.
  const remainingStamps = card.stamps_required - currentStamps
  const sendLastStampEmail =
    !isComplete &&
    remainingStamps === 1 &&
    !!customerEmail &&
    cc.customers?.notify_reminders !== false &&
    !(await hasOtherChannel(serviceClient, cc))

  const sideEffectNames = [
    'apns_push',
    'google_wallet_update',
    'completion_email',
    'last_stamp_email',
    'progress_web_push',
    'completion_web_push',
  ]
  // Se ESPERA (con tope de 12 s): en Vercel lo que queda suelto tras responder se corta y el sello
  // no llegaba a Wallet ni al correo.
  // No hay correo por cada sello (era casi todo el volumen de Resend): el progreso llega por el pase
  // de Wallet, la app en tiempo real y el push de "ya casi". Correos: "te falta 1 sello" (solo sin
  // app ni push) y premio completado.
  await Promise.race([
    Promise.allSettled([
    !skipWalletUpdate && pushTokens.length > 0 ? sendApnsPush(pushTokens) : Promise.resolve(),
    !skipWalletUpdate
      ? updateGoogleWalletStamps(cc.id, card.id, currentStamps, card.stamps_required, nextRewardLabel)
      : Promise.resolve(),
    isComplete && customerEmail
      ? sendCardComplete({
          to: customerEmail,
          customerName: cc.customers?.name ?? 'Cliente',
          businessName,
          appleWalletUrl: `${appUrl}/api/wallet/apple/${cc.id}${walletQuery}`,
          googleWalletUrl: `${appUrl}/api/wallet/google/${cc.id}${walletQuery}`,
        })
      : Promise.resolve(),
    sendLastStampEmail
      ? sendStampAdded({
          to: customerEmail!,
          customerName: cc.customers?.name ?? 'Cliente',
          businessName,
          currentStamps,
          stampsRequired: card.stamps_required,
          benefit: card.benefit_description,
          appleWalletUrl: `${appUrl}/api/wallet/apple/${cc.id}${walletQuery}`,
          googleWalletUrl: `${appUrl}/api/wallet/google/${cc.id}${walletQuery}`,
          unsubscribeUrl: customerUnsubscribeUrl(cc.customer_id),
        })
      : Promise.resolve(),
    shouldNotifyProgress
      ? sendPushToCustomerCard(serviceClient, cc.id, {
          title: `⭐ Sellos en ${businessName}`,
          body: `Llevas ${currentStamps} de ${card.stamps_required} sellos. ¡Ya casi tienes tu premio!`,
        })
      : Promise.resolve(),
    isComplete && isPushEligible(businessPlan, businessSubscriptionStatus)
      ? sendPushToCustomerCard(serviceClient, cc.id, {
          title: `🎉 ¡Premio listo en ${businessName}!`,
          body: `Completaste tu tarjeta en ${businessName}. Muéstrala en caja para reclamar${card.benefit_description ? ': ' + card.benefit_description : ' tu premio'}.`,
        })
      : Promise.resolve(),
  ]).then((results) => {
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        console.error(`[addStamp] ${sideEffectNames[i]} failed for customer_card ${cc.id}:`, r.reason)
      }
    })
  }),
    new Promise<void>((resolve) => setTimeout(resolve, 12_000)),
  ])

  return {
    customerCardId: cc.id,
    customerName: cc.customers?.name ?? 'Cliente',
    currentStamps,
    stampsRequired: card.stamps_required,
    isComplete,
    timesCompleted,
    status,
  }
}

/** ¿El cliente recibe avisos por otro medio (app con token FCM o notificaciones web activas)? */
async function hasOtherChannel(
  db: SupabaseClient,
  cc: { id: string; linked_auth_user_id: string | null; customers: { auth_user_id: string | null } | null }
): Promise<boolean> {
  const userIds = [cc.linked_auth_user_id, cc.customers?.auth_user_id].filter((v): v is string => !!v)
  const [tokens, subs] = await Promise.all([
    userIds.length > 0
      ? db.from('device_tokens').select('id', { count: 'exact', head: true }).in('user_id', userIds)
      : Promise.resolve({ count: 0 }),
    db
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('customer_card_id', cc.id)
      .eq('active', true),
  ])
  return (tokens.count ?? 0) > 0 || (subs.count ?? 0) > 0
}

export async function claimRewardForBusiness(
  serviceClient: SupabaseClient,
  businessId: string,
  ownerId: string,
  customerCardId: string
): Promise<ClaimResult> {
  const { data: cc } = await serviceClient
    .from('customer_cards')
    .select('id, status, loyalty_cards(business_id, expires_at, max_uses_per_customer)')
    .eq('id', customerCardId)
    .maybeSingle()

  if (!cc) return { error: 'Tarjeta no encontrada' }

  const lcRaw = cc.loyalty_cards as unknown as {
    business_id: string
    expires_at: string | null
    max_uses_per_customer: number | null
  } | null
  if (!lcRaw || lcRaw.business_id !== businessId) {
    return { error: 'No autorizado' }
  }
  // Tampoco se canjean premios de una tarjeta vencida.
  const expired = expiredMessage(lcRaw.expires_at)
  if (expired) return { error: expired }
  if (cc.status === 'claimed') return { error: rewardLimitMessage(lcRaw.max_uses_per_customer) }
  if (cc.status !== 'ready_to_claim') return { error: 'Este cliente todavía no completa la tarjeta.' }

  const { data: claimResult, error: rpcError } = await serviceClient.rpc('claim_reward', {
    p_card_id: customerCardId,
  })

  if (rpcError || !claimResult) {
    return { error: 'Error al reclamar el premio' }
  }

  const result = claimResult as { times_completed?: number; status?: string; renewed?: boolean }

  await serviceClient.from('stamp_events').insert({
    customer_card_id: customerCardId,
    business_id: businessId,
    stamped_by: ownerId,
    scan_token: crypto.randomUUID(),
    type: 'reward_claimed',
  })

  await serviceClient
    .from('customer_cards')
    .update({ near_completion_notified_at: null })
    .eq('id', customerCardId)

  // La tarjeta del cliente (Google/Apple Wallet) vuelve a mostrar los sellos tras canjear.
  try {
    const { data: after } = await serviceClient
      .from('customer_cards')
      .select('current_stamps, wallet_pass_serial, loyalty_card_id, loyalty_cards(stamps_required, businesses(plan))')
      .eq('id', customerCardId)
      .maybeSingle()
    const lc = (after?.loyalty_cards ?? null) as unknown as { stamps_required: number; businesses: { plan: string } | null } | null
    if (after && lc && lc.businesses?.plan !== 'free') {
      const tasks: Promise<unknown>[] = [
        updateGoogleWalletStamps(customerCardId, after.loyalty_card_id, after.current_stamps, lc.stamps_required),
      ]
      if (after.wallet_pass_serial) {
        const { data: regs } = await serviceClient
          .from('device_registrations')
          .select('push_token')
          .eq('serial_number', after.wallet_pass_serial)
        const tokens = regs?.map((r) => r.push_token) ?? []
        if (tokens.length > 0) tasks.push(sendApnsPush(tokens))
      }
      await Promise.race([Promise.allSettled(tasks), new Promise((r) => setTimeout(r, 8_000))])
    }
  } catch (err) {
    console.error('[claimReward] wallet update failed', err)
  }

  return {
    timesCompleted: result.times_completed ?? 0,
    status: (result.status ?? 'active') as CardStatus,
    renewed: result.renewed ?? result.status === 'active',
    maxUsesPerCustomer: lcRaw.max_uses_per_customer,
  }
}
