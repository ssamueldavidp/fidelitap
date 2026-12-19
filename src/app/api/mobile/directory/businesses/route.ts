import { publicRateLimit, rateLimited } from '@/lib/rate-limit'
import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { queryDirectory } from '@/lib/directory'

// Tiendas cercanas (Pro+) for the app. Business info is public, so this uses
// the service-role client; the eligibility rules live in src/lib/directory.ts,
// shared with the public web page /tiendas.
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  const limited = await rateLimited(publicRateLimit, `dir:${user.id}`)
  if (limited) return limited


  const p = req.nextUrl.searchParams
  try {
    const service = createServiceClient()
    const stores = await queryDirectory(service, {
      lat: p.get('lat') ? Number(p.get('lat')) : null,
      lng: p.get('lng') ? Number(p.get('lng')) : null,
      radiusKm: p.get('radius_km') ? Number(p.get('radius_km')) : 25,
      city: p.get('city')?.trim() || null,
      category: p.get('category')?.trim() || null,
    })
    // Marca cada tarjeta que el cliente ya tiene (un correo = una tarjeta por cada tarjeta del
    // negocio, no por negocio): la app muestra "Activada" en esa y "Unirme" en las demás.
    // `joined` (por tienda) queda para versiones viejas de la app, que solo abren primary_card.
    const joined = await joinedCardIds(service, user.id)
    return NextResponse.json({
      stores: stores.map((s) => ({
        ...s,
        joined: joined.has(s.primary_card.id),
        joined_card_ids: s.cards.filter((c) => joined.has(c.id)).map((c) => c.id),
      })),
    })
  } catch {
    return NextResponse.json({ error: 'Error al cargar tiendas' }, { status: 500 })
  }
}

async function joinedCardIds(
  service: ReturnType<typeof createServiceClient>,
  authUserId: string
): Promise<Set<string>> {
  // La tarjeta puede estar ligada al usuario de la app directamente (linked_auth_user_id) o a
  // través del registro de cliente (customers.auth_user_id).
  const { data: customers } = await service.from('customers').select('id').eq('auth_user_id', authUserId)
  const customerIds = (customers ?? []).map((c) => c.id)
  const filter = customerIds.length > 0
    ? `linked_auth_user_id.eq.${authUserId},customer_id.in.(${customerIds.join(',')})`
    : `linked_auth_user_id.eq.${authUserId}`
  const { data } = await service
    .from('customer_cards')
    .select('loyalty_card_id')
    .or(filter)
  return new Set((data ?? []).map((row) => row.loyalty_card_id))
}
