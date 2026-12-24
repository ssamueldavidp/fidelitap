import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getDirectoryStatus } from '@/lib/directory-status'
import { expiredMessage } from '@/lib/scanner/add-stamp'
import { resolveStorageUrl } from '@/lib/storage-url'

export const dynamic = 'force-dynamic'

// Para la app del dueño: si su tienda sale en "Tiendas cercanas", qué le falta y cómo la ven
// los clientes. Mismas reglas que la página /tiendas-cercanas del panel web.
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const service = createServiceClient()
  const { data: business } = await service
    .from('businesses')
    .select('id, name, plan, subscription_status, category, city, address, latitude, longitude, avatar_url, description, whatsapp, instagram')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!business) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })

  const { data: cards } = await service
    .from('loyalty_cards')
    .select('id, name, slug, benefit_description, stamps_required, design_config, is_active, expires_at')
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })

  // Misma regla que queryDirectory(): activa y sin vencer.
  const liveCards = (cards ?? []).filter((c) => c.is_active && !expiredMessage(c.expires_at))
  const status = getDirectoryStatus({
    plan: business.plan,
    subscriptionStatus: business.subscription_status,
    hasLiveCard: liveCards.length > 0,
    latitude: business.latitude,
    longitude: business.longitude,
    city: business.city,
    category: business.category,
  })

  // Vista previa con la misma forma que una tienda del directorio, para que la app la dibuje
  // con el mismo componente que ve el cliente.
  const shownCards = liveCards.length > 0 ? liveCards : (cards ?? []).slice(0, 1)
  const preview =
    shownCards.length > 0
      ? {
          id: business.id,
          name: business.name,
          category: business.category,
          address: business.address,
          avatar_url: resolveStorageUrl(business.avatar_url ?? null),
          description: business.description,
          whatsapp: business.whatsapp,
          instagram: business.instagram,
          latitude: business.latitude,
          longitude: business.longitude,
          distance_km: null,
          city: business.city,
          cards: shownCards.map((c) => ({
            id: c.id,
            slug: c.slug,
            name: c.name,
            benefit_description: c.benefit_description ?? '',
            stamps_required: c.stamps_required,
            expires_at: c.expires_at,
            design_config: c.design_config,
          })),
        }
      : null

  return NextResponse.json(
    {
      listed: status.listed,
      done_count: status.doneCount,
      total: status.total,
      plan_ok: status.planOk,
      checks: status.checks.map((c) => ({ key: c.key, label: c.label, hint: c.hint, done: c.done, required: c.required })),
      preview: preview ? { ...preview, primary_card: preview.cards[0] } : null,
      public_url: business.city ? `/tiendas?city=${encodeURIComponent(business.city)}` : '/tiendas',
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
