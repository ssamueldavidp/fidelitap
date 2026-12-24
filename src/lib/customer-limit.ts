import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { getPlanLimits, isAtLimit } from '@/lib/plan-limits'

type Db = SupabaseClient<Database>

/** Personas distintas con alguna tarjeta (no borrada) del negocio: lo que se compara con maxCustomers. */
export async function countBusinessCustomers(db: Db, businessId: string): Promise<number> {
  // Cuenta en la base: traer las filas y contarlas aquí se quedaba en 1.000 y el tope de Pro (2.000)
  // nunca se alcanzaba.
  const { count, error } = await db
    .from('customers')
    .select('id, customer_cards!inner(loyalty_cards!inner(business_id, deleted_at))', { count: 'exact', head: true })
    .eq('customer_cards.loyalty_cards.business_id', businessId)
    .is('customer_cards.loyalty_cards.deleted_at', null)
  if (error || count === null) throw new Error('No se pudo contar los clientes del negocio')
  return count
}

/** ¿El negocio ya no puede recibir a este cliente? Quien ya es cliente suyo no ocupa otro cupo. */
export async function isCustomerLimitReached(
  db: Db,
  business: { id: string; plan: string },
  customerId: string
): Promise<boolean> {
  const { maxCustomers } = getPlanLimits(business.plan)
  if (maxCustomers === null) return false

  const { data: known } = await db
    .from('customer_cards')
    .select('id, loyalty_cards!inner(business_id, deleted_at)')
    .eq('customer_id', customerId)
    .eq('loyalty_cards.business_id', business.id)
    .is('loyalty_cards.deleted_at', null)
    .limit(1)
  if ((known ?? []).length > 0) return false

  return isAtLimit(await countBusinessCustomers(db, business.id), maxCustomers)
}

/**
 * ¿Este cliente quedó en pausa? Pasa cuando el negocio bajó a un plan con menos cupos de los
 * clientes que ya tenía (p. ej. a Gratis con 300 clientes): siguen sellando los más antiguos,
 * hasta el tope del plan, según la primera tarjeta que sacaron en el negocio. Nada se borra; al
 * volver a un plan con cupo, todos siguen sellando.
 */
export async function isCustomerPaused(
  db: Db,
  business: { id: string; plan: string },
  customerId: string
): Promise<boolean> {
  const { maxCustomers } = getPlanLimits(business.plan)
  if (maxCustomers === null) return false
  const total = await countBusinessCustomers(db, business.id).catch(() => 0)
  if (total <= maxCustomers) return false

  try {
    return !(await oldestCustomerIds(db, business.id, maxCustomers)).has(customerId)
  } catch (err) {
    // Si la base falla, se deja sellar: mejor un sello de más que dejar tirado a un cliente.
    console.error('[customer-limit] isCustomerPaused', err)
    return false
  }
}

/** Los `limit` clientes más antiguos del negocio (orden de su primera tarjeta no eliminada). */
async function oldestCustomerIds(db: Db, businessId: string, limit: number): Promise<Set<string>> {
  const ids = new Set<string>()
  const PAGE = 200
  for (let from = 0; ids.size < limit; from += PAGE) {
    const { data, error } = await db
      .from('customer_cards')
      .select('customer_id, loyalty_cards!inner(business_id, deleted_at)')
      .eq('loyalty_cards.business_id', businessId)
      .is('loyalty_cards.deleted_at', null)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw new Error('No se pudo revisar los clientes del negocio')
    for (const row of data ?? []) {
      if (ids.size >= limit) break
      ids.add(row.customer_id)
    }
    if (!data || data.length < PAGE) break
  }
  return ids
}

export const pausedCustomerMessage = (maxCustomers: number | null) =>
  `Este cliente está en pausa: tu plan actual incluye ${maxCustomers ?? 0} clientes. ` +
  'Vuelve a un plan pago para que todos tus clientes sigan sellando.'

type DbError = { code?: string; message?: string } | null | undefined

/** Errores de los triggers de 20261224000000_enforce_plan_limits.sql (altas simultáneas). */
export const isCustomerLimitError = (e: DbError) => !!e?.message?.includes('plan_customer_limit')
export const isCardLimitError = (e: DbError) => !!e?.message?.includes('plan_card_limit')
export const isDuplicateError = (e: DbError) => e?.code === '23505'

/**
 * Inserta la tarjeta del cliente. Un error sin código SQL es de la conexión con la base (p. ej. un 502
 * bajo carga) y se reintenta una vez: es seguro porque (cliente, tarjeta) es único.
 */
export async function insertCustomerCard(db: Db, row: Database['public']['Tables']['customer_cards']['Insert']) {
  const insert = () =>
    db.from('customer_cards').insert(row).select('id, wallet_auth_token, unique_code, current_stamps, status').single()
  const first = await insert()
  return first.error && !first.error.code ? insert() : first
}
