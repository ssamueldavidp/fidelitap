import { render } from '@react-email/render'
import { getResend, FROM, APP_URL } from './client'
import { MovedToFreeEmail, PaymentFailedEmail } from './templates/billing-notice'

export async function sendPaymentFailed(params: { to: string; businessName: string; graceUntil: string }): Promise<void> {
  try {
    const html = await render(<PaymentFailedEmail businessName={params.businessName} graceUntil={params.graceUntil} appUrl={APP_URL} />)
    await getResend().emails.send({ from: FROM, to: params.to, subject: 'No pudimos cobrar tu plan de Fidelitap', html })
  } catch (err) {
    console.error('[email] sendPaymentFailed failed:', err)
  }
}

export async function sendMovedToFree(params: {
  to: string
  businessName: string
  pausedCards: number
  pausedCustomers: number
}): Promise<void> {
  try {
    const html = await render(
      <MovedToFreeEmail businessName={params.businessName} pausedCards={params.pausedCards} pausedCustomers={params.pausedCustomers} appUrl={APP_URL} />
    )
    await getResend().emails.send({ from: FROM, to: params.to, subject: 'Tu cuenta de Fidelitap pasó al plan Gratis', html })
  } catch (err) {
    console.error('[email] sendMovedToFree failed:', err)
  }
}
