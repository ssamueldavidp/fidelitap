import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'

// El cliente activa o silencia las notificaciones de una tienda desde su tarjeta.
// Se aplica a todas sus tarjetas de esa tienda: "no recibir notificaciones de esta tienda".
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const body = (await req.json().catch(() => null)) as { notify_push?: unknown } | null
  if (typeof body?.notify_push !== 'boolean') {
    return NextResponse.json({ error: 'notify_push debe ser true o false' }, { status: 400 })
  }

  const db = createServiceClient()
  const { data: card } = await db
    .from('customer_cards')
    .select('id, customer_id, linked_auth_user_id, loyalty_cards!inner(business_id)')
    .eq('id', params.id)
    .maybeSingle()
  if (!card) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  // Solo el dueño de la tarjeta: ligada a su usuario de la app o a su registro de cliente.
  let owns = card.linked_auth_user_id === user.id
  if (!owns) {
    const { data: me } = await db
      .from('customers')
      .select('id')
      .eq('id', card.customer_id)
      .eq('auth_user_id', user.id)
      .maybeSingle()
    owns = !!me
  }
  if (!owns) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  const businessId = (card.loyalty_cards as unknown as { business_id: string }).business_id
  const { data: sameStore } = await db
    .from('customer_cards')
    .select('id, loyalty_cards!inner(business_id)')
    .eq('customer_id', card.customer_id)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .eq('loyalty_cards.business_id' as any, businessId)
  const ids = Array.from(new Set([card.id, ...(sameStore ?? []).map((r) => r.id)]))

  const { error } = await db.from('customer_cards').update({ notify_push: body.notify_push }).in('id', ids)
  if (error) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 })
  return NextResponse.json({ notify_push: body.notify_push })
}
