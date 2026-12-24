import { NextRequest, NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { sendPushToCustomerCard } from '@/lib/push/send'
import { fetchAll } from '@/lib/supabase/fetch-all'
import { isPushEligible } from '@/lib/push/eligibility'

// Vercel Cron llama con GET; POST se mantiene para planificadores externos y pruebas a mano.
export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()

  // Solo negocios Pro/Premium, y todos los candidatos: con el tope de 1.000 filas, los clientes
  // inactivos de negocios sin este beneficio podían ocupar el cupo y dejar a los demás sin aviso.
  const candidates = await fetchAll((from, to) => supabase
    .from('customer_cards')
    .select(`
      id,
      current_stamps,
      last_stamp_at,
      reengagement_sent_at,
      loyalty_cards!inner ( stamps_required, business_id, businesses!inner ( name, plan, subscription_status ) )
    `)
    .eq('status', 'active')
    .lt('last_stamp_at', fourteenDaysAgo)
    .in('loyalty_cards.businesses.plan', ['pro', 'premium'])
    .is('loyalty_cards.deleted_at', null)
    .order('id')
    .range(from, to))

  if (candidates.length === 0) {
    return NextResponse.json({ sent: 0 })
  }

  let sent = 0
  for (const cc of candidates) {
    const card = cc.loyalty_cards as unknown as {
      stamps_required: number
      business_id: string
      businesses: { name: string; plan: string; subscription_status: string } | null
    } | null
    const biz = card?.businesses
    if (!card || !biz) continue
    if (!isPushEligible(biz.plan, biz.subscription_status)) continue
    if (cc.reengagement_sent_at && cc.last_stamp_at && cc.reengagement_sent_at >= cc.last_stamp_at) continue

    const remaining = card.stamps_required - cc.current_stamps
    const count = await sendPushToCustomerCard(supabase, cc.id, {
      title: `${biz.name} te espera 👋`,
      body: `Te falta${remaining === 1 ? '' : 'n'} ${remaining} sello${remaining === 1 ? '' : 's'} para tu premio. ¡No los pierdas!`,
    })

    if (count > 0) {
      await supabase
        .from('customer_cards')
        .update({ reengagement_sent_at: new Date().toISOString() })
        .eq('id', cc.id)
      sent++
    }
  }

  return NextResponse.json({ sent })
}

export const GET = POST
