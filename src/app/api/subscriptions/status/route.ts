import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { billingFromAmount, isPaidPlan } from '@/lib/plan-pricing'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const { data: business } = await supabase
    .from('businesses')
    .select('id, plan, subscription_status, subscription_end_date')
    .eq('owner_id', user.id)
    .single()

  if (!business) {
    return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })
  }

  const serviceClient = createServiceClient()

  const { data: events } = await serviceClient
    .from('payment_events')
    .select('id, event_type, plan_slug, amount_cop, status, created_at')
    .eq('business_id', business.id)
    .order('created_at', { ascending: false })
    .limit(10)

  // Periodicidad vigente: según el último cobro aprobado del plan actual (los anuales valen
  // más de 5 mensualidades). Sin cobros todavía se asume mensual.
  const lastPaid = (events ?? []).find((e) => e.status === 'approved' && e.plan_slug === business.plan && e.amount_cop)
  let billing = isPaidPlan(business.plan) ? billingFromAmount(business.plan, lastPaid?.amount_cop) : 'monthly'

  // Prueba gratis del anual: empezó y todavía no hay un cobro aprobado después.
  const list = events ?? []
  const trialIdx = list.findIndex((e) => e.event_type === 'annual_trial_started')
  const paidSinceTrial = trialIdx >= 0 && list.slice(0, trialIdx).some((e) => e.status === 'approved')
  const end = business.subscription_end_date ? new Date(business.subscription_end_date) : null
  const inTrial = trialIdx >= 0 && !paidSinceTrial && !!end && end > new Date()
    && (business.subscription_status === 'active' || business.subscription_status === 'pending_cancel')
  if (inTrial) billing = 'annual'

  // No exponer mp_preapproval_id ni mp_payer_email al cliente
  return NextResponse.json(
    {
      plan:                business.plan,
      subscriptionStatus:  business.subscription_status,
      subscriptionEndDate: business.subscription_end_date,
      billing,
      trialEndsAt:         inTrial ? business.subscription_end_date : null,
      hasActiveSubscription: !!business.subscription_status && business.subscription_status !== 'canceled',
      paymentHistory:      events ?? [],
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
