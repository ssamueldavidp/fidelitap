import Link from 'next/link'
import { createServiceClient } from '@/lib/supabase/service'
import { PAST_DUE_GRACE_DAYS } from '@/lib/subscriptions/apply'
import { AlertTriangle } from '@/components/ui/icons'

// Aviso arriba del panel, sin ventanas ni bloqueos: cobro fallido (con la fecha límite) o
// cuenta en Gratis con tarjetas/clientes en pausa. Server Component: lee con la service role
// porque plan_overage() no está expuesta a los usuarios.
export async function BillingBanner({
  businessId,
  plan,
  subscriptionStatus,
  subscriptionEndDate,
}: {
  businessId: string
  plan: string
  subscriptionStatus: string | null
  subscriptionEndDate: string | null
}) {
  let message: React.ReactNode = null

  if (subscriptionStatus === 'past_due') {
    const end = subscriptionEndDate ? new Date(subscriptionEndDate) : new Date()
    const grace = new Date(end.getTime() + PAST_DUE_GRACE_DAYS * 86_400_000)
    const day = grace.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' })
    message = (
      <>
        No pudimos cobrar tu plan. Revisa tu medio de pago en Mercado Pago antes del <strong>{day}</strong>; si no,
        tu cuenta pasará al plan Gratis.
      </>
    )
  } else if (plan === 'free') {
    const { data } = await createServiceClient().rpc('plan_overage', { p_business: businessId })
    const o = (data ?? {}) as { paused_cards?: number; paused_customers?: number }
    const cards = o.paused_cards ?? 0
    const customers = o.paused_customers ?? 0
    if (cards > 0 || customers > 0) {
      const parts = [
        cards > 0 ? (cards === 1 ? '1 tarjeta' : `${cards} tarjetas`) : null,
        customers > 0 ? (customers === 1 ? '1 cliente' : `${customers} clientes`) : null,
      ].filter(Boolean).join(' y ')
      message = (
        <>
          Estás en el plan Gratis: <strong>{parts}</strong>{' '}
          {cards + customers === 1 ? 'está en pausa y no recibe sellos' : 'están en pausa y no reciben sellos'}. No se
          borró nada; {cards + customers === 1 ? 'vuelve' : 'vuelven'} apenas actives un plan.
        </>
      )
    }
  }

  if (!message) return null
  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 md:px-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-foreground">
        <AlertTriangle size={16} className="shrink-0 text-amber-500" />
        <p className="flex-1 min-w-[200px]">{message}</p>
        <Link href="/settings?tab=suscripcion" className="shrink-0 font-semibold text-primary hover:underline">
          {subscriptionStatus === 'past_due' ? 'Ver mi suscripción' : 'Ver planes'}
        </Link>
      </div>
    </div>
  )
}
