import { render } from '@react-email/render'
import { sendEmail, APP_URL } from './client'
import { BillingNoticeEmail } from './templates/billing-notice'
import type { NoticeKind, NoticeTarget } from '@/lib/subscriptions/notices'

const PLAN_NAMES: Record<string, string> = {
  free: 'Gratis',
  basic: 'Básico',
  pro: 'Pro',
  premium: 'Premium',
}

const SUBJECTS: Record<NoticeKind, string> = {
  payment_failed: 'No pudimos cobrar tu plan de FideliTap',
  downgrade_soon: 'Mañana tu cuenta pasa al plan Gratis',
  downgraded: 'Tu cuenta pasó al plan Gratis',
  cancel_ending: 'Tu plan de FideliTap termina pronto',
}

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'long',
        timeZone: 'America/Bogota',
      })
    : null

export async function sendBillingNotice(kind: NoticeKind, to: NoticeTarget): Promise<void> {
  const planName = PLAN_NAMES[to.plan] ?? to.plan
  const email = (
    <BillingNoticeEmail
      kind={kind}
      businessName={to.businessName}
      planName={planName}
      date={formatDate(to.endDate)}
      appUrl={APP_URL}
    />
  )
  const html = await render(email)
  const text = await render(email, { plainText: true })
  await sendEmail({
    to: to.email,
    subject: SUBJECTS[kind],
    html,
    text,
  })
}
