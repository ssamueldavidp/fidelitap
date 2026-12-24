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

type DbError = { code?: string; message?: string } | null | undefined

/**
 * Errores de los triggers de 20261224000000_enforce_plan_limits.sql (altas simultáneas) y de
 * 20261224200000_plan_overage_pause.sql (tarjeta en pausa tras bajar de plan): para quien se
 * quiere unir, los dos son "este negocio no recibe clientes nuevos".
 */
export const isCustomerLimitError = (e: DbError) =>
  !!e?.message?.includes('plan_customer_limit') || !!e?.message?.includes('plan_card_paused')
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
