import 'server-only'
import { timingSafeEqual } from 'crypto'
// src/lib/mercadopago.ts
// Server-only MercadoPago client. Never import in 'use client' files.
import { MercadoPagoConfig, PreApproval, Payment, PaymentRefund } from 'mercadopago'
import type { MpAuthorizedPayment } from '@/lib/subscriptions/apply'
import { getPrice, type Billing } from '@/lib/plan-pricing'

export const mpClient = new MercadoPagoConfig({
  accessToken: process.env.MP_ACCESS_TOKEN ?? '',
})

export const mpPreApproval = new PreApproval(mpClient)
export const mpPayment = new Payment(mpClient)
export const mpPaymentRefund = new PaymentRefund(mpClient)

export type PlanSlug = 'basic' | 'pro' | 'premium'

const PLAN_NAMES: Record<PlanSlug, string> = {
  basic:   'Básico',
  pro:     'Pro',
  premium: 'Premium',
}

/** Precios en src/lib/plan-pricing.ts. */
export function getPlanPrice(slug: PlanSlug, billing: Billing = 'monthly'): number {
  return getPrice(slug, billing)
}

export function getPlanName(slug: PlanSlug): string {
  return PLAN_NAMES[slug]
}

// En sandbox MercadoPago solo acepta como pagador el correo de un usuario de prueba
// ("Both payer and collector must be real or test users"). MP_SANDBOX_PAYER_EMAIL lo
// reemplaza únicamente en pruebas; en producción se usa el correo real del negocio.
export function getPayerEmail(businessEmail: string): string {
  return process.env.MP_SANDBOX_PAYER_EMAIL || businessEmail
}

/**
 * Crea una suscripción automática (PreApproval) en estado "pending" y devuelve la URL
 * donde el negocio autoriza el cobro recurrente en MercadoPago: cada mes, o cada 12
 * meses si `billing` es 'annual'.
 * `external_reference` = `${businessId}:${planSlug}` (mensual) o
 * `${businessId}:${planSlug}:annual` es lo que usa el webhook para saber a qué negocio,
 * plan y periodicidad corresponde.
 */
export async function createSubscriptionLink(opts: {
  businessId: string
  businessEmail: string
  planSlug: PlanSlug
  billing?: Billing
  /** Primer cobro en esta fecha (prueba gratis del anual); sin ella, se cobra al autorizar. */
  firstChargeAt?: Date
}): Promise<string> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'
  const annual = opts.billing === 'annual'
  const response = await mpPreApproval.create({
    body: {
      reason:             `FideliTap Plan ${getPlanName(opts.planSlug)}${annual ? ' (anual)' : ''}`,
      external_reference: `${opts.businessId}:${opts.planSlug}${annual ? ':annual' : ''}`,
      payer_email:        getPayerEmail(opts.businessEmail),
      back_url:           `${appUrl}/dashboard?subscription=success`,
      status:             'pending',
      auto_recurring: {
        frequency:          annual ? 12 : 1,
        frequency_type:     'months',
        transaction_amount: getPlanPrice(opts.planSlug, annual ? 'annual' : 'monthly'),
        currency_id:        'COP',
        ...(opts.firstChargeAt ? { start_date: opts.firstChargeAt.toISOString() } : {}),
      },
    },
  })
  if (!response.init_point) throw new Error('MercadoPago no devolvió init_point')
  return response.init_point
}

/** Periodicidad de una suscripción existente, leída de MercadoPago. */
export async function getSubscriptionBilling(preapprovalId: string): Promise<Billing> {
  const pre = await mpPreApproval.get({ id: preapprovalId })
  return (pre.auto_recurring?.frequency ?? 1) >= 12 ? 'annual' : 'monthly'
}

/** Detiene los cobros futuros de una suscripción. */
export async function cancelMpSubscription(preapprovalId: string): Promise<void> {
  await mpPreApproval.update({ id: preapprovalId, body: { status: 'cancelled' } })
}

/**
 * Devuelve el total de un cobro. La llave de idempotencia es fija por pago: si se pide dos veces
 * (doble clic, reintento), MercadoPago hace un solo reembolso.
 */
export async function refundMpPayment(paymentId: string): Promise<void> {
  await mpPaymentRefund.create({
    payment_id: paymentId,
    requestOptions: { idempotencyKey: `fidelitap-refund-${paymentId}` },
  })
}

/** Cada cobro mensual de una suscripción (el SDK no lo expone). */
export async function getAuthorizedPayment(id: string): Promise<MpAuthorizedPayment> {
  const res = await fetch(`https://api.mercadopago.com/authorized_payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN ?? ''}` },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`authorized_payments/${id} respondió ${res.status}`)
  return res.json() as Promise<MpAuthorizedPayment>
}

/**
 * Verify MercadoPago webhook x-signature header.
 * Header format: "ts=<timestamp>,v1=<hash>"
 */
export async function verifyMpSignature(
  xSignature: string | null,
  xRequestId: string | null,
  notificationId: string | null,
): Promise<boolean> {
  const secret = process.env.MP_WEBHOOK_SECRET
  if (!secret) {
    // En producción sin secreto se rechaza todo: si no, cualquiera podría simular un pago.
    if (process.env.NODE_ENV === 'production') {
      console.error('[mp-webhook] MP_WEBHOOK_SECRET no está definido: se rechaza la notificación')
      return false
    }
    console.warn('[mp-webhook] MP_WEBHOOK_SECRET not set — skipping signature verification in dev')
    return true
  }
  if (!xSignature || !xRequestId || !notificationId) return false

  const parts = Object.fromEntries(
    xSignature.split(',').map((part) => {
      const [key, value] = part.split('=')
      return [key.trim(), value?.trim()]
    })
  )
  const ts = parts['ts']
  const v1 = parts['v1']
  if (!ts || !v1) return false

  const manifest = `id:${notificationId};request-id:${xRequestId};ts:${ts};`

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sigBytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest))
  const computed = Array.from(new Uint8Array(sigBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  const a = Buffer.from(computed)
  const b = Buffer.from(v1)
  return a.length === b.length && timingSafeEqual(a, b)
}
