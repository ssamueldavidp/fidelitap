import { NextRequest, NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { findExpiredBusinessIds } from '@/lib/subscriptions/apply'
import { movedToFreeNotice } from '@/lib/subscriptions/notices'
import { sendMovedToFree } from '@/lib/email/send-billing-notice'

// Cron counterpart to /api/subscriptions/cancel: a cancelled business keeps
// its paid plan until subscription_end_date (the grace period), then this
// downgrades it to free. Nothing did this before — a "cancelled" business
// stayed on its paid plan forever. Same auth pattern as
// /api/push/jobs/reengagement (CRON_SECRET header, called by an external
// scheduler daily).
// Vercel Cron llama con GET; POST se mantiene para planificadores externos y pruebas a mano.
export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { ids, error } = await findExpiredBusinessIds(supabase)
  if (error) {
    return NextResponse.json({ error: 'Error al consultar negocios' }, { status: 500 })
  }
  if (ids.length === 0) {
    return NextResponse.json({ downgraded: 0 })
  }

  const { error: updateErr } = await supabase
    .from('businesses')
    .update({ plan: 'free', subscription_status: 'canceled' })
    .in('id', ids)

  if (updateErr) return NextResponse.json({ error: 'Error al degradar negocios' }, { status: 500 })

  await supabase.from('payment_events').insert(
    ids.map((business_id) => ({ business_id, event_type: 'plan_downgraded', plan_slug: 'free', status: 'canceled' }))
  )

  // Un aviso por negocio: pasó a Gratis y qué quedó en pausa (no se borra nada).
  for (const id of ids) {
    const notice = await movedToFreeNotice(supabase, id)
    if (notice) {
      await sendMovedToFree({ to: notice.email, businessName: notice.name, pausedCards: notice.pausedCards, pausedCustomers: notice.pausedCustomers })
    }
  }

  return NextResponse.json({ downgraded: ids.length })
}

export const GET = POST
