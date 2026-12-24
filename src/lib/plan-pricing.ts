import type { PlanSlug } from './plan-limits'

// Precios de los planes, en un solo lugar y sin 'server-only': los usan el cobro
// (src/lib/mercadopago.ts), la landing, el registro y Ajustes → Suscripción.
// El anual cobra 11 meses y da 12 ("1 mes gratis").
export type PaidPlanSlug = Exclude<PlanSlug, 'free'>
export type Billing = 'monthly' | 'annual'

export const PLAN_PRICES: Record<PaidPlanSlug, { monthly: number; annual: number }> = {
  basic:   { monthly: 49900,  annual: 549000 },
  pro:     { monthly: 99900,  annual: 1099000 },
  premium: { monthly: 179900, annual: 1979000 },
}

export const PAID_PLAN_SLUGS = Object.keys(PLAN_PRICES) as PaidPlanSlug[]

export function isPaidPlan(plan: string): plan is PaidPlanSlug {
  return (PAID_PLAN_SLUGS as string[]).includes(plan)
}

export function parseBilling(value: unknown): Billing {
  return value === 'annual' ? 'annual' : 'monthly'
}

export function getPrice(plan: PaidPlanSlug, billing: Billing): number {
  return PLAN_PRICES[plan][billing]
}

/** Lo que costarían 12 meses pagando mes a mes. */
export function twelveMonthsPrice(plan: PaidPlanSlug): number {
  return PLAN_PRICES[plan].monthly * 12
}

/** Ahorro del plan anual frente a 12 meses mensuales. */
export function annualSavings(plan: PaidPlanSlug): number {
  return twelveMonthsPrice(plan) - PLAN_PRICES[plan].annual
}

/** Precio anual repartido por mes, redondeado a la centena hacia arriba. */
export function annualPerMonth(plan: PaidPlanSlug): number {
  return Math.ceil(PLAN_PRICES[plan].annual / 12 / 100) * 100
}

/** Precio por día, redondeado a la centena hacia arriba (para "menos de $X al día"). */
export function pricePerDay(plan: PaidPlanSlug, billing: Billing): number {
  const days = billing === 'annual' ? 365 : 30
  return Math.ceil(PLAN_PRICES[plan][billing] / days / 100) * 100
}

/**
 * Periodicidad de un cobro según su monto: lo usamos para saber si la suscripción
 * vigente es anual sin guardar otra columna (los anuales valen más de 5 mensualidades).
 */
export function billingFromAmount(plan: PaidPlanSlug, amount: number | null | undefined): Billing {
  if (!amount) return 'monthly'
  return amount > PLAN_PRICES[plan].monthly * 5 ? 'annual' : 'monthly'
}

/** "$49.900" (sin el espacio que pone Intl entre el símbolo y el número). */
export function formatCOP(amount: number): string {
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0 })
    .format(amount)
    .replace(/\s/g, '')
}
