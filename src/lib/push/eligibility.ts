// Pure logic, no server-only dependency — safe to import from Client Components.

// 'pending_cancel' = canceló, pero ya pagó hasta la fecha de corte: conserva el plan (/terms#suscripciones).
export const PLAN_IN_EFFECT = ['active', 'pending_cancel'] as const

export function isPushEligible(
  plan: string | null | undefined,
  subscriptionStatus: string | null | undefined
): boolean {
  return (plan === 'pro' || plan === 'premium') && PLAN_IN_EFFECT.some((s) => s === subscriptionStatus)
}
