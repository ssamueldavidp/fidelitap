import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { handleMissingBusiness } from '@/lib/supabase/missing-business'
import { resolveStorageUrl } from '@/lib/storage-url'
import { expiredMessage } from '@/lib/scanner/add-stamp'
import { getDirectoryStatus } from '@/lib/directory-status'
import type { CardDesignConfig } from '@/types/database'
import { TiendasCercanasView } from './view'

export const metadata = { title: 'Tiendas cercanas — FideliTap' }

export default async function TiendasCercanasPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: business, error: businessError } = await supabase
    .from('businesses')
    .select('id, name, plan, subscription_status, category, city, latitude, longitude, avatar_url')
    .eq('owner_id', user.id)
    .single()
  if (!business) handleMissingBusiness(businessError)

  const { data: cards } = await supabase
    .from('loyalty_cards')
    .select('id, name, benefit_description, stamps_required, design_config, is_active, expires_at')
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })

  // Misma regla que queryDirectory(): activa y sin vencer.
  const liveCards = (cards ?? []).filter((c) => c.is_active && !expiredMessage(c.expires_at))
  const shown = liveCards[0] ?? cards?.[0]
  const design = (shown?.design_config ?? {}) as unknown as Partial<CardDesignConfig>

  const status = getDirectoryStatus({
    plan: business.plan,
    subscriptionStatus: business.subscription_status,
    hasLiveCard: liveCards.length > 0,
    latitude: business.latitude,
    longitude: business.longitude,
    city: business.city,
    category: business.category,
  })
  return (
    <TiendasCercanasView
      status={status}
      city={business.city}
      demo={{
        businessName: business.name,
        category: business.category,
        city: business.city,
        cardName: shown?.name ?? business.name,
        avatarUrl: resolveStorageUrl(business.avatar_url ?? null),
        color: design.color ?? '#087A47',
        stampIcon: design.stamp_icon ?? 'ph:coffee',
        stampsRequired: shown?.stamps_required ?? 8,
        benefit: shown?.benefit_description ?? 'tu premio',
      }}
    />
  )
}
