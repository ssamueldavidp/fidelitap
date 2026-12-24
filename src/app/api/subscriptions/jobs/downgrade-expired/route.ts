import { NextRequest, NextResponse } from 'next/server'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { findExpiredBusinessIds } from '@/lib/subscriptions/apply'
import { findScheduledNotices, notifyBusiness } from '@/lib/subscriptions/notices'
import { sendBillingNotice } from '@/lib/email/send-billing-notice'
import { chunk } from '@/lib/supabase/fetch-all'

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

  // Avisos del día: "mañana pasas a Gratis" (cobro fallido) y "tu plan termina pronto" (canceló).
  let notices = 0
  for (const n of await findScheduledNotices(supabase)) {
    if (await notifyBusiness(supabase, n.businessId, n.kind, sendBillingNotice)) notices++
  }

  const { ids, error } = await findExpiredBusinessIds(supabase)
  if (error) {
    return NextResponse.json({ error: 'Error al consultar negocios' }, { status: 500 })
  }
  if (ids.length === 0) {
    return NextResponse.json({ downgraded: 0, notices })
  }

  // Plan que tenían, para el correo de "pasaste a Gratis".
  const previous = new Map<string, string>()
  for (const part of chunk(ids, 200)) {
    const { data } = await supabase.from('businesses').select('id, plan').in('id', part)
    for (const b of data ?? []) previous.set(b.id, b.plan)
  }

  for (const part of chunk(ids, 200)) {
    const { error: updateErr } = await supabase
      .from('businesses')
      .update({ plan: 'free', subscription_status: 'canceled' })
      .in('id', part)
    if (updateErr) return NextResponse.json({ error: 'Error al degradar negocios' }, { status: 500 })
  }

  await supabase.from('payment_events').insert(
    ids.map((business_id) => ({ business_id, event_type: 'plan_downgraded', plan_slug: 'free', status: 'canceled' }))
  )

  for (const id of ids) {
    if (await notifyBusiness(supabase, id, 'downgraded', sendBillingNotice, { plan: previous.get(id) })) notices++
  }

  return NextResponse.json({ downgraded: ids.length, notices })
}

export const GET = POST
