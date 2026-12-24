import { billingRateLimit, rateLimited } from '@/lib/rate-limit'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { cancelMpSubscription, refundMpPayment } from '@/lib/mercadopago'
import { requestAnnualRefund, SELF_SERVICE_REFUND } from '@/lib/subscriptions/refund'
import { LEGAL } from '@/lib/legal'

// Cancelar y pedir el reembolso del pago anual (dentro de 5 días hábiles del cobro).
// Toda la lógica y sus pruebas están en src/lib/subscriptions/refund.ts.
export async function POST() {
  if (!SELF_SERVICE_REFUND) {
    return NextResponse.json({ error: `Para pedir el reembolso escríbenos a ${LEGAL.contactEmail}.` }, { status: 403 })
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  const limited = await rateLimited(billingRateLimit, `${user.id}`)
  if (limited) return limited

  const { data: business } = await supabase.from('businesses').select('id').eq('owner_id', user.id).single()
  if (!business) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })

  const result = await requestAnnualRefund(createServiceClient(), business.id, {
    refundPayment: refundMpPayment,
    cancelSubscription: cancelMpSubscription,
  })
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ refunded: result.amount })
}
