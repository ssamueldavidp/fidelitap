import { billingRateLimit, rateLimited } from '@/lib/rate-limit'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createSubscriptionLink, getSubscriptionBilling, type PlanSlug } from '@/lib/mercadopago'
import { hasUsedAnnualTrial, trialChargeDate } from '@/lib/subscriptions/trial'
import { parseBilling } from '@/lib/plan-pricing'

const VALID_PLANS: PlanSlug[] = ['basic', 'pro', 'premium']

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  const limited = await rateLimited(billingRateLimit, `${user.id}`)
  if (limited) return limited


  const { data: business } = await supabase
    .from('businesses')
    .select('id, plan, subscription_status')
    .eq('owner_id', user.id)
    .single()

  if (!business) {
    return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })
  }

  let body: { planSlug?: string; billing?: string }
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
  }

  const planSlug = body.planSlug as PlanSlug
  if (!VALID_PLANS.includes(planSlug)) {
    return NextResponse.json({ error: 'Plan inválido' }, { status: 400 })
  }

  const billingPeriod = parseBilling(body.billing)

  // El correo y la suscripción del negocio son columnas protegidas: se leen con la service role.
  const { data: billing } = await createServiceClient()
    .from('businesses')
    .select('email, mp_preapproval_id')
    .eq('id', business.id)
    .single()

  // Mismo plan activo: solo se permite cambiar de mensual a anual (o al revés).
  if (business.plan === planSlug && business.subscription_status === 'active') {
    let current: 'monthly' | 'annual' = 'monthly'
    if (billing?.mp_preapproval_id) {
      try {
        current = await getSubscriptionBilling(billing.mp_preapproval_id)
      } catch (err) {
        console.error('[subscriptions/create] no se pudo leer la suscripción actual', err)
        return NextResponse.json({ error: 'No pudimos revisar tu suscripción actual. Intenta de nuevo.' }, { status: 502 })
      }
    }
    if (current === billingPeriod) {
      return NextResponse.json({ error: 'Ya tienes este plan activo' }, { status: 400 })
    }
  }

  if (!billing?.email) {
    return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })
  }

  try {
    const initPoint = await createSubscriptionLink({
      businessId: business.id,
      businessEmail: billing.email,
      planSlug,
      billing: billingPeriod,
      // Prueba gratis de 5 días: solo en el anual y una vez por negocio.
      firstChargeAt: billingPeriod === 'annual' && !(await hasUsedAnnualTrial(createServiceClient(), business.id))
        ? trialChargeDate()
        : undefined,
    })
    return NextResponse.json({ init_point: initPoint })
  } catch (err) {
    console.error('[subscriptions/create]', err)
    return NextResponse.json({ error: 'Error al crear la suscripción' }, { status: 500 })
  }
}
