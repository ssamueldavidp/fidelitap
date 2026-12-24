'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { LEGAL } from '@/lib/legal'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, AlertTriangle, XCircle, Loader2, Check } from '@/components/ui/icons'
import { getPlanFeatures, isProPlan } from '@/lib/plan-features'
import type { PlanSlug } from '@/lib/plan-limits'
import {
  annualPerMonth, annualSavings, formatCOP, isPaidPlan, PLAN_PRICES, type Billing,
} from '@/lib/plan-pricing'

type SubscriptionData = {
  plan: string
  subscriptionStatus: string
  subscriptionEndDate: string | null
  billing?: Billing
  /** Fin del plazo para cancelar con reembolso total del pago anual; null si no aplica. */
  refundableUntil?: string | null
  /** true: botón de reembolso automático; false: se pide a soporte. */
  selfServiceRefund?: boolean
  /** Prueba gratis del anual en curso: fecha del primer cobro (o fin, si canceló). */
  trialChargeDate?: string | null
  /** El negocio todavía no usó su prueba de 5 días del anual. */
  annualTrialAvailable?: boolean
  paymentHistory: {
    id: string
    event_type: string
    plan_slug: string | null
    amount_cop: number | null
    status: string | null
    created_at: string
  }[]
}

const PLAN_LABELS: Record<string, string> = {
  free:    'Gratis',
  basic:   'Básico',
  pro:     'Pro',
  premium: 'Premium',
}

const STATUS_CONFIG = {
  active:         { label: 'Activo',               color: 'text-green-400',  icon: CheckCircle2 },
  pending_cancel: { label: 'Cancelación pendiente', color: 'text-amber-400', icon: AlertTriangle },
  canceled:       { label: 'Cancelado',             color: 'text-red-400',   icon: XCircle },
  past_due:       { label: 'Pago pendiente',        color: 'text-amber-400', icon: AlertTriangle },
  trialing:       { label: 'En prueba',             color: 'text-blue-400',  icon: CheckCircle2 },
}

const EVENT_LABELS: Record<string, string> = {
  payment_success:        'Pago exitoso',
  payment_failed:         'Pago fallido',
  subscription_created:   'Suscripción creada',
  subscription_cancelled: 'Suscripción cancelada',
  payment_received:       'Pago recibido',
  plan_downgraded:        'Plan cambiado a Gratis',
  payment_refunded:       'Reembolso',
}

/** Días que faltan para el cobro, contando el día de hoy como uno si queda algo. */
function trialDaysLeft(iso: string) {
  return Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000))
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(new Date(iso))
}

export function SubscriptionTab() {
  const searchParams = useSearchParams()
  const paymentFailed = searchParams.get('payment') === 'failed'
  const [data, setData]       = useState<SubscriptionData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [cancelMsg, setCancelMsg]    = useState<string | null>(null)
  const [billing, setBilling]        = useState<Billing>('annual')

  useEffect(() => {
    fetch('/api/subscriptions/status')
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false) })
      .catch(() => { setError('Error cargando datos de suscripción'); setLoading(false) })
  }, [])

  const handleUpgrade = (planSlug: string, billingPeriod: Billing) => {
    startTransition(async () => {
      const res  = await fetch('/api/subscriptions/create', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ planSlug, billing: billingPeriod }),
      })
      const json = await res.json()
      if (json.init_point) {
        window.location.href = json.init_point
      } else {
        setError(json.error ?? 'Error al iniciar la suscripción')
      }
    })
  }

  const handleRefund = () => {
    if (!data?.refundableUntil) return
    const amount = planPrice ? ` de ${formatCOP(planPrice)}` : ''
    if (!confirm(`¿Cancelar y recibir el reembolso${amount}? Tu cuenta pasa hoy mismo al plan Gratis. MercadoPago devuelve la plata al mismo medio de pago (puede tardar unos días en verse).`)) return
    setError(null)
    startTransition(async () => {
      const res  = await fetch('/api/subscriptions/refund', { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setCancelMsg(`Listo: te devolvimos ${formatCOP(json.refunded)}. Tu cuenta quedó en el plan Gratis.`)
      } else {
        setError(json.error ?? 'No se pudo hacer el reembolso')
      }
      const status = await fetch('/api/subscriptions/status').then((r) => r.json())
      setData(status)
    })
  }

  const handleCancel = () => {
    const until = data?.subscriptionEndDate ? ` hasta el ${formatDate(data.subscriptionEndDate)}` : ' hasta el final del período pagado'
    const question = data?.trialChargeDate
      ? `¿Cancelar la prueba? No se te cobrará nada. Puedes seguir usando el plan hasta el ${formatDate(data.trialChargeDate)}; después pasará al plan Gratis.`
      : data?.billing === 'annual'
      ? `¿Cancelar la renovación anual? No se te cobrará el próximo año y tu plan seguirá activo${until}. Después pasará al plan Gratis.`
      : `¿Cancelar tu suscripción? Dejaremos de cobrarte y tu plan seguirá activo${until}. Después pasará al plan Gratis.`
    if (!confirm(question)) return
    startTransition(async () => {
      const res  = await fetch('/api/subscriptions/cancel', { method: 'POST' })
      const json = await res.json()
      if (json.availableUntil) {
        setCancelMsg(`Tu plan estará activo hasta el ${formatDate(json.availableUntil)}`)
        const status = await fetch('/api/subscriptions/status').then((r) => r.json())
        setData(status)
      } else {
        setError(json.error ?? 'Error al cancelar')
      }
    })
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground py-8">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Cargando suscripción...</span>
      </div>
    )
  }

  if (error) {
    return <p className="text-sm text-red-400 py-4">{error}</p>
  }

  if (!data) return null

  const PLAN_ORDER = ['free', 'basic', 'pro', 'premium']
  const statusCfg  = STATUS_CONFIG[data.subscriptionStatus as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.active
  const StatusIcon = statusCfg.icon
  const isPaid     = data.plan !== 'free'
  const currentBilling: Billing = data.billing ?? 'monthly'
  const planPrice  = isPaidPlan(data.plan) ? PLAN_PRICES[data.plan][currentBilling] : null
  // Un plan pago mensual y activo puede pasarse al anual del mismo plan.
  const canGoAnnual = isPaidPlan(data.plan) && currentBilling === 'monthly' && data.subscriptionStatus === 'active'
  // Con un año pagado no se cambia de plan desde aquí: el cambio cancelaría el anual y se
  // perderían los meses que quedan. Se hace por soporte (ver /terms#pago-anual).
  const annualLocked = isPaid && currentBilling === 'annual' && data.subscriptionStatus === 'active'
  const upgradePlans = annualLocked ? [] : (['basic', 'pro', 'premium'] as const).filter(
    (slug) => PLAN_ORDER.indexOf(slug) > PLAN_ORDER.indexOf(data.plan)
  )

  return (
    <div className="flex flex-col gap-6">
      {/* Current plan card */}
      <div className="bg-card border border-border rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Plan actual</p>
            <p className="text-2xl font-black text-foreground">{PLAN_LABELS[data.plan] ?? data.plan}</p>
            <div className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium ${statusCfg.color}`}>
              <StatusIcon size={13} />
              <span>{statusCfg.label}</span>
            </div>
          </div>
          {isPaid && planPrice && (
            <div className="text-right">
              <p className="text-xl font-black text-foreground">{formatCOP(planPrice)}</p>
              <p className="text-xs text-muted-foreground">{currentBilling === 'annual' ? 'al año' : 'al mes'}</p>
            </div>
          )}
        </div>

        <ul className="mt-5 grid gap-1.5 sm:grid-cols-2">
          {getPlanFeatures(data.plan as PlanSlug).map((f) => (
            <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
              <Check size={12} className="text-primary mt-0.5 shrink-0" />
              {f}
            </li>
          ))}
        </ul>

        {data.trialChargeDate && planPrice && (
          <div className="mt-5 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
            {data.subscriptionStatus === 'pending_cancel' ? (
              <p className="text-sm text-foreground">
                <strong>Prueba cancelada:</strong> no se te cobrará nada. Tu plan sigue hasta el{' '}
                {formatDate(data.trialChargeDate)}.
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-foreground">
                  Prueba gratis del plan anual · {trialDaysLeft(data.trialChargeDate) === 1 ? 'te queda 1 día' : `te quedan ${trialDaysLeft(data.trialChargeDate)} días`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  El {formatDate(data.trialChargeDate)} se cobrarán {formatCOP(planPrice)} por el año. Si cancelas antes, no pagas nada.
                </p>
              </>
            )}
          </div>
        )}

        {isPaid && data.subscriptionStatus === 'active' && data.subscriptionEndDate && planPrice && !data.trialChargeDate && (
          <p className="mt-5 text-xs text-muted-foreground">
            Próximo cobro: <span className="font-semibold text-foreground">{formatCOP(planPrice)}</span> el{' '}
            {formatDate(data.subscriptionEndDate)}. Se renueva solo; cancela antes de esa fecha si no quieres renovar.
          </p>
        )}

        {data.subscriptionStatus === 'pending_cancel' && data.subscriptionEndDate && !data.trialChargeDate && (
          <p className="mt-4 text-sm text-amber-500">
            {currentBilling === 'annual' ? 'Renovación anual cancelada: no se te cobrará el próximo año.' : 'Suscripción cancelada: no se te volverá a cobrar.'}{' '}
            Tu plan sigue activo hasta el {formatDate(data.subscriptionEndDate)}.
          </p>
        )}

        {data.refundableUntil && (
          <div className="mt-4 rounded-xl border border-border bg-muted/50 px-4 py-3">
            <p className="text-sm text-foreground">
              ¿Te arrepentiste del pago anual? Puedes pedir el <strong>reembolso total</strong> hasta el{' '}
              <strong>{formatDate(data.refundableUntil)}</strong>.
            </p>
            {!data.selfServiceRefund && (
              <p className="mt-1 text-sm text-foreground">
                Escríbenos a{' '}
                <a href={`mailto:${LEGAL.contactEmail}?subject=${encodeURIComponent('Reembolso del pago anual')}`} className="font-semibold text-primary hover:underline">{LEGAL.contactEmail}</a>{' '}
                desde el correo de tu cuenta y lo hacemos.
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {data.selfServiceRefund && <button
                type="button"
                onClick={handleRefund}
                disabled={isPending}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:border-red-400 hover:text-red-400 disabled:opacity-50"
              >
                {isPending ? 'Procesando…' : 'Cancelar y recibir reembolso'}
              </button>}
              <Link href="/terms#pago-anual" className="text-xs text-muted-foreground hover:underline">Ver reglas del pago anual</Link>
            </div>
          </div>
        )}

        {data.subscriptionStatus === 'past_due' && (
          <p className="mt-4 text-sm text-amber-500">
            No pudimos cobrar tu renovación. MercadoPago volverá a intentarlo; revisa tu medio de pago allí.
            Si no se logra el cobro, tu cuenta pasará al plan Gratis.
          </p>
        )}

        {cancelMsg && (
          <p className="mt-4 text-sm text-green-500">{cancelMsg}</p>
        )}

        {annualLocked && data.plan !== 'premium' && (
          <p className="mt-4 text-xs text-muted-foreground">
            ¿Quieres subir de plan durante tu año pagado? Escríbenos a{' '}
            <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-primary hover:underline">{LEGAL.contactEmail}</a>{' '}
            y lo cambiamos descontando lo que ya pagaste.
          </p>
        )}

        {/* Pasar al pago anual del mismo plan */}
        {canGoAnnual && isPaidPlan(data.plan) && (
          <div className="mt-5 pt-5 border-t border-border flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-foreground">Paga anual y ahorra {formatCOP(annualSavings(data.plan))}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {formatCOP(PLAN_PRICES[data.plan].annual)} al año. Tu cobro mensual se cancela al activarse.
                {data.annualTrialAvailable && ' Pruébalo 5 días gratis: si cancelas antes, no pagas.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleUpgrade(data.plan, 'annual')}
              disabled={isPending}
              className="shrink-0 border border-border text-foreground text-xs font-bold px-3.5 py-2 rounded-lg hover:bg-muted disabled:opacity-50 transition-colors"
            >
              Cambiar a anual
            </button>
          </div>
        )}
      </div>

      {/* Payment failed banner */}
      {paymentFailed && (
        <div className="flex items-start gap-3 bg-amber-950/50 border border-amber-700/50 rounded-2xl px-4 py-3">
          <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-300">Pago no completado</p>
            <p className="text-xs text-amber-400/80 mt-0.5">Puedes intentarlo de nuevo seleccionando tu plan a continuación.</p>
          </div>
        </div>
      )}

      {/* Upgrade options */}
      {upgradePlans.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-foreground">
              {data.plan === 'free' ? 'Elige tu plan' : 'Mejora tu plan'}
            </p>
            <div className="inline-flex rounded-xl bg-muted p-1 text-xs font-semibold" role="group" aria-label="Forma de pago">
              {(['monthly', 'annual'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  aria-pressed={billing === b}
                  onClick={() => setBilling(b)}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${billing === b ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {b === 'monthly' ? 'Mensual' : 'Anual'}
                </button>
              ))}
            </div>
          </div>

          <div className={`grid gap-3 ${upgradePlans.length === 3 ? 'sm:grid-cols-3' : upgradePlans.length === 2 ? 'sm:grid-cols-2' : ''}`}>
            {upgradePlans.map((slug) => {
              const popular = slug === 'pro'
              return (
                <div
                  key={slug}
                  className={`flex flex-col bg-card rounded-2xl p-5 border ${popular ? 'border-primary' : 'border-border'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-foreground">{PLAN_LABELS[slug]}</p>
                    {popular && (
                      <span className="text-[10px] font-bold uppercase tracking-wide text-primary">Más popular</span>
                    )}
                  </div>
                  <p className="mt-3 whitespace-nowrap">
                    <span className={`${upgradePlans.length === 3 ? 'text-xl' : 'text-2xl'} font-black text-foreground`}>
                      {formatCOP(billing === 'annual' ? PLAN_PRICES[slug].annual : PLAN_PRICES[slug].monthly)}
                    </span>
                    <span className="text-xs text-muted-foreground"> /{billing === 'annual' ? 'año' : 'mes'}</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 min-h-[2rem]">
                    {billing === 'annual' ? (
                      <>
                        <span className="font-semibold text-primary">Ahorras {formatCOP(annualSavings(slug))}</span>
                        <br />
                        Equivale a {formatCOP(annualPerMonth(slug))}/mes
                        {data.annualTrialAvailable && (<><br /><span className="font-semibold text-foreground">5 días gratis para probar</span></>)}
                      </>
                    ) : (
                      'Se cobra cada mes'
                    )}
                  </p>
                  <ul className="mt-4 flex flex-col gap-1.5 flex-1">
                    {getPlanFeatures(slug).slice(0, 2).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Check size={12} className="text-primary mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                    {isProPlan(slug) && !isProPlan(data.plan) && (
                      <li className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Check size={12} className="text-primary mt-0.5 shrink-0" />
                        Push, alertas de cercanía y Tiendas cercanas
                      </li>
                    )}
                  </ul>
                  <button
                    type="button"
                    onClick={() => handleUpgrade(slug, billing)}
                    disabled={isPending}
                    className={`mt-5 w-full text-sm font-bold py-2.5 rounded-xl disabled:opacity-50 transition-colors ${
                      popular
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                        : 'border border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    Elegir {PLAN_LABELS[slug]}
                  </button>
                </div>
              )
            })}
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Suscripción con renovación automática: se cobra cada {billing === 'annual' ? 'año' : 'mes'} en tu fecha de corte
            hasta que canceles desde esta pantalla.
            {billing === 'annual' && data.annualTrialAvailable && ' El anual empieza con 5 días gratis: el primer cobro llega al quinto día y, si cancelas antes, no se te cobra nada.'}
            {data.plan !== 'free' && ' Al activarse el nuevo plan se cancela el actual.'}{' '}
            <Link href="/terms#suscripciones" target="_blank" className="underline hover:text-foreground">Ver términos</Link>.
          </p>
        </div>
      )}

      {/* Cancel subscription */}
      {isPaid && data.subscriptionStatus === 'active' && (
        <button
          type="button"
          onClick={handleCancel}
          disabled={isPending}
          className="text-sm text-muted-foreground hover:text-red-400 transition-colors self-start disabled:opacity-50"
        >
          {isPending ? 'Cancelando...' : data.trialChargeDate ? 'Cancelar prueba (sin cobro)' : currentBilling === 'annual' ? 'Cancelar renovación anual' : 'Cancelar suscripción'}
        </button>
      )}

      {/* Payment history */}
      {data.paymentHistory.length > 0 && (
        <div>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">
            Historial de pagos
          </p>
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left px-4 py-2.5 text-xs text-muted-foreground font-medium">Fecha</th>
                  <th className="text-left px-4 py-2.5 text-xs text-muted-foreground font-medium">Evento</th>
                  <th className="text-right px-4 py-2.5 text-xs text-muted-foreground font-medium">Monto</th>
                </tr>
              </thead>
              <tbody>
                {data.paymentHistory.map((ev) => (
                  <tr key={ev.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 text-muted-foreground text-xs">
                      {new Date(ev.created_at).toLocaleDateString('es-CO')}
                    </td>
                    <td className="px-4 py-2.5 text-foreground text-xs">
                      {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                    </td>
                    <td className="px-4 py-2.5 text-foreground text-xs text-right">
                      {ev.amount_cop ? `${ev.event_type === 'payment_refunded' ? '−' : ''}${formatCOP(ev.amount_cop)}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
