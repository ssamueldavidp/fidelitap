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
    // Marca las tiendas donde el cliente ya tiene tarjeta: la app muestra "Activada" en vez
    // de "Unirme" (un correo = una tarjeta por negocio).
    const joined = await joinedBusinessIds(service, user.id)
    return NextResponse.json({ stores: stores.map((s) => ({ ...s, joined: joined.has(s.id) })) })
  } catch {
    return NextResponse.json({ error: 'Error al cargar tiendas' }, { status: 500 })
  }
}

async function joinedBusinessIds(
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
    .select('loyalty_cards!inner(business_id)')
    .or(filter)
  const ids = new Set<string>()
  for (const row of (data ?? []) as unknown as { loyalty_cards: { business_id: string } | null }[]) {
    if (row.loyalty_cards?.business_id) ids.add(row.loyalty_cards.business_id)
  }
  return ids
}
