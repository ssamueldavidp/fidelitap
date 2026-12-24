import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { chunk, fetchAll } from '@/lib/supabase/fetch-all'
import { cancelMpSubscription } from '@/lib/mercadopago'

// Borrado de cuenta (Ley 1581 + requisito de Apple App Store 5.1.1(v) y Google Play).
// Todo se hace con service role después de validar la sesión en la ruta que llama.

const STORAGE_BUCKETS = ['card-logos', 'card-backgrounds', 'poster-backgrounds'] as const

export type DeleteAccountResult = { ok: true } | { ok: false; status: number; error: string }

type ServiceClient = ReturnType<typeof createServiceClient>

async function removeWalletRegistrations(db: ServiceClient, serials: (string | null)[]) {
  const ids = serials.filter((s): s is string => !!s)
  for (const part of chunk(ids)) await db.from('device_registrations').delete().in('serial_number', part)
}

async function deleteBusiness(db: ServiceClient, userId: string): Promise<DeleteAccountResult | null> {
  const { data: business } = await db
    .from('businesses')
    .select('id, plan, subscription_status, mp_preapproval_id')
    .eq('owner_id', userId)
    .maybeSingle()
  if (!business) return null

  // 1. Dejar de cobrar. Si la suscripción sigue vigente y MercadoPago falla, no borramos nada:
  //    sería peor borrar la cuenta y que MercadoPago siga cobrando cada mes.
  const stillBilling =
    business.plan !== 'free' &&
    business.subscription_status !== 'canceled' &&
    business.subscription_status !== 'pending_cancel'
  if (business.mp_preapproval_id) {
    try {
      await cancelMpSubscription(business.mp_preapproval_id)
    } catch (err) {
      console.error('[account-deletion] MercadoPago', err)
      if (stillBilling) {
        return {
          ok: false,
          status: 502,
          error: 'No pudimos cancelar tu suscripción en MercadoPago. Intenta de nuevo en unos minutos.',
        }
      }
    }
  }

  // 2. Imágenes del negocio (todas viven en <business_id>/ de cada bucket).
  for (const bucket of STORAGE_BUCKETS) {
    const { data: files } = await db.storage.from(bucket).list(business.id, { limit: 1000 })
    if (files && files.length > 0) {
      await db.storage.from(bucket).remove(files.map((f) => `${business.id}/${f.name}`))
    }
  }

  // 3. Registros de Wallet de las tarjetas de sus clientes (no tienen FK).
  const { data: cards } = await db.from('loyalty_cards').select('id').eq('business_id', business.id)
  const cardIds = (cards ?? []).map((c) => c.id)
  if (cardIds.length > 0) {
    const customerCards = await fetchAll((from, to) => db
      .from('customer_cards')
      .select('wallet_pass_serial')
      .in('loyalty_card_id', cardIds)
      .order('id')
      .range(from, to))
    await removeWalletRegistrations(db, customerCards.map((c) => c.wallet_pass_serial))
  }

  // 4. stamp_events.business_id no tiene ON DELETE CASCADE; el resto (tarjetas, tarjetas de
  //    clientes, campañas, suscripciones push, pagos, geofencing) cae en cascada con el negocio.
  const { error: eventsError } = await db.from('stamp_events').delete().eq('business_id', business.id)
  if (eventsError) {
    console.error('[account-deletion] stamp_events', eventsError)
    return { ok: false, status: 500, error: 'No se pudo eliminar la cuenta. Intenta de nuevo.' }
  }
  const { error } = await db.from('businesses').delete().eq('id', business.id)
  if (error) {
    console.error('[account-deletion] businesses', error)
    return { ok: false, status: 500, error: 'No se pudo eliminar la cuenta. Intenta de nuevo.' }
  }
  return null
}

async function deleteCustomer(db: ServiceClient, userId: string): Promise<DeleteAccountResult | null> {
  const { data: customer } = await db.from('customers').select('id').eq('auth_user_id', userId).maybeSingle()
  if (!customer) return null

  const { data: customerCards } = await db
    .from('customer_cards')
    .select('wallet_pass_serial')
    .eq('customer_id', customer.id)
  await removeWalletRegistrations(db, (customerCards ?? []).map((c) => c.wallet_pass_serial))

  // Cascada: customer_cards → stamp_events, push_subscriptions, geofence_notifications.
  const { error } = await db.from('customers').delete().eq('id', customer.id)
  if (error) {
    console.error('[account-deletion] customers', error)
    return { ok: false, status: 500, error: 'No se pudo eliminar la cuenta. Intenta de nuevo.' }
  }
  return null
}

/**
 * Elimina el negocio (si el usuario es dueño), sus datos de cliente (si los tiene) y el usuario
 * de Supabase Auth (device_tokens caen en cascada). Irreversible.
 */
export async function deleteAccount(userId: string): Promise<DeleteAccountResult> {
  const db = createServiceClient()

  const businessResult = await deleteBusiness(db, userId)
  if (businessResult) return businessResult

  const customerResult = await deleteCustomer(db, userId)
  if (customerResult) return customerResult

  const { error } = await db.auth.admin.deleteUser(userId)
  if (error) {
    console.error('[account-deletion] auth.admin.deleteUser', error)
    return { ok: false, status: 500, error: 'Tus datos se eliminaron, pero no pudimos cerrar tu acceso. Escríbenos a soporte.' }
  }
  return { ok: true }
}
