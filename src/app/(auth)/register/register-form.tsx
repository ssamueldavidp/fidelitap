'use client'
import { Turnstile } from '@/components/ui/turnstile'
import { useFormState, useFormStatus } from 'react-dom'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { registerAction, type RegisterResult } from './actions'
import { Check } from '@/components/ui/icons'
import { PasswordInput } from '@/components/ui/password-input'
import { getPlanFeatures } from '@/lib/plan-features'
import type { PlanSlug } from '@/lib/plan-limits'
import {
  annualSavings, formatCOP, isPaidPlan, PLAN_PRICES, type Billing,
} from '@/lib/plan-pricing'

const PLANS: { slug: PlanSlug; label: string; badge: string | null; description: string }[] = [
  { slug: 'free',    label: 'Gratis',  badge: null,          description: 'Empieza sin riesgo. Sin tarjeta de crédito.' },
  { slug: 'basic',   label: 'Básico',  badge: null,          description: 'Hasta 3 tarjetas y 500 clientes.' },
  { slug: 'pro',     label: 'Pro',     badge: 'Más popular', description: 'Hasta 10 tarjetas y 2.000 clientes.' },
  { slug: 'premium', label: 'Premium', badge: null,          description: 'Tarjetas y clientes ilimitados.' },
]

function priceLabel(slug: PlanSlug, billing: Billing): string {
  if (!isPaidPlan(slug)) return 'Gratis'
  return billing === 'annual'
    ? `${formatCOP(PLAN_PRICES[slug].annual)}/año`
    : `${formatCOP(PLAN_PRICES[slug].monthly)}/mes`
}

function SubmitButton({ isPaid }: { isPaid: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full bg-primary hover:bg-primary/90 disabled:opacity-60 text-primary-foreground font-bold rounded-xl py-3 text-sm transition-colors"
    >
      {pending
        ? 'Creando cuenta...'
        : isPaid
          ? 'Crear cuenta e ir a pagar →'
          : 'Crear cuenta gratis →'}
    </button>
  )
}

export function RegisterForm({ initialPlan, initialBilling }: { initialPlan: string; initialBilling: Billing }) {
  const [selectedPlan, setSelectedPlan] = useState(initialPlan)
  const [billing, setBilling] = useState<Billing>(initialBilling)
  const [state, formAction] = useFormState<RegisterResult, FormData>(registerAction, null)
  const [cfToken, setCfToken] = useState('')
  const [cfReset, setCfReset] = useState(0)
  useEffect(() => { if (state) setCfReset(k => k + 1) }, [state]) // el token es de un solo uso

  useEffect(() => {
    if (state && 'checkoutUrl' in state) {
      window.location.href = state.checkoutUrl
    }
  }, [state])

  const isPaid = selectedPlan !== 'free'

  return (
    <div className="bg-card rounded-2xl p-8 border border-border">
      <h1 className="text-2xl font-black text-foreground mb-1">Crea tu cuenta</h1>
      <p className="text-muted-foreground text-sm mb-6">
        {isPaid ? 'Completa tu registro y finaliza el pago en Mercado Pago.' : 'Empieza gratis, sin tarjeta de crédito.'}
      </p>

      {/* Plan selector */}
      <div className="mb-6">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Selecciona tu plan</p>
        <div className="mb-2">
          <div className="grid grid-cols-2 rounded-full bg-muted p-0.5 text-xs font-bold" role="group" aria-label="Forma de pago">
            {(['monthly', 'annual'] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={billing === b}
                onClick={() => setBilling(b)}
                className={`rounded-full px-3 py-1.5 transition-colors whitespace-nowrap ${billing === b ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
              >
                {b === 'monthly' ? 'Mensual' : <>Anual <span className="text-primary">· 1 mes gratis</span></>}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {PLANS.map((plan) => {
            const active = selectedPlan === plan.slug
            return (
              <button
                key={plan.slug}
                type="button"
                onClick={() => setSelectedPlan(plan.slug)}
                className={`relative text-left rounded-xl border px-3 py-2.5 transition-all ${
                  active
                    ? 'border-primary bg-primary/10 ring-1 ring-[#00C896]/40'
                    : 'border-border bg-muted/30 hover:border-muted-foreground/30'
                }`}
              >
                {plan.badge && (
                  <span className="absolute -top-2 right-2 bg-primary text-primary-foreground text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wide">
                    {plan.badge}
                  </span>
                )}
                <div className="flex items-start justify-between gap-1">
                  <div>
                    <p className={`text-xs font-bold ${active ? 'text-primary' : 'text-foreground'}`}>
                      {plan.label}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {priceLabel(plan.slug, billing)}
                    </p>
                  </div>
                  {active && (
                    <Check size={12} className="text-primary mt-0.5 shrink-0" />
                  )}
                </div>
              </button>
            )
          })}
        </div>
        <ul className="mt-3 flex flex-col gap-1">
          {getPlanFeatures(selectedPlan as PlanSlug).map((f) => (
            <li key={f} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
              <Check size={11} className="text-primary mt-0.5 shrink-0" />
              {f}
            </li>
          ))}
        </ul>
      </div>

      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="plan" value={selectedPlan} />
        <input type="hidden" name="billing" value={billing} />
        <input type="hidden" name="cf_token" value={cfToken} />

        <div>
          <label htmlFor="businessName" className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wide">
            Nombre de tu negocio
          </label>
          <input
            id="businessName"
            name="businessName"
            type="text"
            autoComplete="organization"
            required
            placeholder="Café Luna, Studio Hair..."
            className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div>
          <label htmlFor="email" className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wide">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="tu@negocio.com"
            className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold text-muted-foreground mb-1.5 uppercase tracking-wide">
            Contraseña
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            placeholder="Mín. 8 caracteres, 1 mayúscula, 1 número"
            className="w-full bg-muted border border-border rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
        </div>

        {state && 'error' in state && (
          <div role="alert" className="bg-red-950/50 border border-red-800/50 rounded-xl px-4 py-3 text-sm text-red-400">
            {state.error}
          </div>
        )}

        {state && 'checkoutUrl' in state && (
          <div className="bg-primary/10 border border-primary/30 rounded-xl px-4 py-3 text-sm text-primary">
            Redirigiendo a Mercado Pago...
          </div>
        )}

        {isPaidPlan(selectedPlan) && (
          <p className="text-xs text-muted-foreground leading-relaxed bg-muted border border-border rounded-xl px-4 py-3">
            <span className="font-semibold text-foreground">Suscripción con renovación automática.</span>{' '}
            {billing === 'annual' ? (
              <>
                Tienes <span className="font-semibold text-foreground">5 días de prueba gratis</span>: si cancelas
                antes, no pagas nada. Después se te cobrará {formatCOP(PLAN_PRICES[selectedPlan].annual)} una vez al
                año (ahorras {formatCOP(annualSavings(selectedPlan))} frente a pagar mes a mes), hasta que canceles.
                Si no cancelas antes de la fecha de corte, se renueva por otro año.
              </>
            ) : (
              <>
                Se te cobrará {formatCOP(PLAN_PRICES[selectedPlan].monthly)} cada mes, en la misma fecha del primer cobro,
                hasta que canceles. Si no cancelas antes de la fecha de corte, se renueva y se cobra el siguiente mes.
              </>
            )}{' '}
            Puedes cancelar cuando quieras desde Ajustes → Suscripción.{' '}
            <Link href="/terms#suscripciones" target="_blank" className="underline hover:text-foreground">Ver política de cancelación</Link>.
          </p>
        )}

        <Turnstile onToken={setCfToken} resetKey={cfReset} />
        <SubmitButton isPaid={isPaid} />

        <p className="text-center text-xs text-muted-foreground leading-relaxed">
          Al registrarte aceptas nuestros{' '}
          <Link href="/terms" className="hover:underline">Términos</Link>
          {' '}y{' '}
          <Link href="/privacy" className="hover:underline">Política de tratamiento de datos</Link>, incluido el{' '}
          <Link href="/encargo-datos" className="hover:underline">acuerdo de tratamiento de datos de tus clientes</Link>.
        </p>
      </form>

      <p className="text-center text-sm text-muted-foreground mt-6">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="text-primary font-semibold hover:underline">
          Inicia sesión
        </Link>
      </p>
    </div>
  )
}
