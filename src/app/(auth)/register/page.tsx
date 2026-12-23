import { RegisterForm } from './register-form'

export default function RegisterPage({
  searchParams,
}: {
  searchParams: { plan?: string; billing?: string }
}) {
  const validPlans = ['free', 'basic', 'pro', 'premium']
  const plan = validPlans.includes(searchParams.plan ?? '') ? searchParams.plan! : 'free'

  const billing = searchParams.billing === 'annual' ? 'annual' : 'monthly'

  return <RegisterForm initialPlan={plan} initialBilling={billing} />
}
