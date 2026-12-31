import { render } from '@react-email/render'
import { sendEmail, APP_URL } from './client'
import { CustomerWelcomeEmail } from './templates/customer-welcome'

export async function sendCustomerWelcome(params: {
  to: string
  customerName: string
  businessName: string
  cardUrl: string
}): Promise<void> {
  try {
    const email = (
      <CustomerWelcomeEmail
        customerName={params.customerName}
        businessName={params.businessName}
        cardUrl={params.cardUrl}
        appUrl={APP_URL}
      />
    )
    const html = await render(email)
    const text = await render(email, { plainText: true })
    await sendEmail({
      to: params.to,
      subject: `¡Tu tarjeta de ${params.businessName} está lista!`,
      html,
      text,
    })
  } catch (err) {
    console.error('[email] sendCustomerWelcome failed:', err)
  }
}
