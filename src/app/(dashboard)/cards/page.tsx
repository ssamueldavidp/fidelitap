import { createClient } from '@/lib/supabase/server'
import { handleMissingBusiness } from '@/lib/supabase/missing-business'
import { fetchAll } from '@/lib/supabase/fetch-all'
import { redirect } from 'next/navigation'
import { CardsGrid } from '@/components/cards/cards-grid'
import { getPlanLimits, isAtLimit } from '@/lib/plan-limits'

export default async function CardsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: business, error: businessError } = await supabase
    .from('businesses')
    .select('id, name, plan')
    .eq('owner_id', user.id)
    .single()
  if (!business) handleMissingBusiness(businessError)

  // Fetch all non-deleted cards
  const { data: cards } = await supabase
    .from('loyalty_cards')
    .select('*')
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })

  const cardList = cards ?? []

  // Fetch customer stats for all cards in one query
  const cardIds = cardList.map(c => c.id)
  const rows = cardIds.length > 0
    ? await fetchAll((from, to) => supabase
        .from('customer_cards')
        .select('loyalty_card_id, times_completed')
        .in('loyalty_card_id', cardIds)
        .order('id')
        .range(from, to))
    : []

  // Aggregate per card (un cliente tiene como máximo una fila por tarjeta)
  const statsMap = new Map<string, { customerCount: number; redemptionCount: number }>()
  for (const row of rows) {
    const stats = statsMap.get(row.loyalty_card_id) ?? { customerCount: 0, redemptionCount: 0 }
    stats.customerCount += 1
    stats.redemptionCount += row.times_completed ?? 0
    statsMap.set(row.loyalty_card_id, stats)
  }

  const cardsWithStats = cardList.map(card => ({
    card,
    customerCount: statsMap.get(card.id)?.customerCount ?? 0,
    redemptionCount: statsMap.get(card.id)?.redemptionCount ?? 0,
  }))

  const limits = getPlanLimits(business.plan)
  const atLimit = isAtLimit(cardList.length, limits.maxCards)

  return (
    <div className="p-8">
      <CardsGrid
        cards={cardsWithStats}
        businessName={business.name}
        atCardLimit={atLimit}
      />
    </div>
  )
}
