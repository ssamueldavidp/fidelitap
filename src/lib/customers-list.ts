import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { fetchAll } from '@/lib/supabase/fetch-all'

export type CustomerRow = {
  customer_id: string
  customer_name: string
  card_name: string
  loyalty_card_id: string
  current_stamps: number
  stamps_required: number
  times_completed: number
  last_visit: string | null
  customer_card_id: string
  status: string
  max_uses_per_customer: number | null
}

/** Todos los clientes del negocio (web y app): premios listos primero, luego los de visita más reciente. */
export async function getCustomersList(
  businessId: string,
  filters: { q?: string; cardId?: string } = {}
): Promise<CustomerRow[]> {
  const db = createServiceClient()
  const rows = await fetchAll<CustomerRow>((from, to) =>
    db
      .rpc('get_customers_list', { p_business_id: businessId, p_q: filters.q, p_card_id: filters.cardId })
      // Orden fijo para paginar sin repetir ni perder filas; el orden visible se aplica abajo.
      .order('customer_card_id')
      .range(from, to) as unknown as PromiseLike<{ data: CustomerRow[] | null; error: unknown }>
  )
  const ready = (r: CustomerRow) => (r.status === 'ready_to_claim' ? 0 : 1)
  const visit = (r: CustomerRow) => (r.last_visit ? Date.parse(r.last_visit) : 0)
  return rows.sort((a, b) => ready(a) - ready(b) || visit(b) - visit(a))
}
