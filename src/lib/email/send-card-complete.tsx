import { render } from '@react-email/render'
import { sendEmail, APP_URL } from './client'
import { CardCompleteEmail } from './templates/card-complete'

export async function sendCardComplete(params: {
  to: string
  customerName: string
  businessName: string
  appleWalletUrl: string
  googleWalletUrl: string
}): Promise<void> {
  try {
    const email = (
      <CardCompleteEmail
        customerName={params.customerName}
        businessName={params.businessName}
        appleWalletUrl={params.appleWalletUrl}
        googleWalletUrl={params.googleWalletUrl}
        appUrl={APP_URL}
      />
    )
    const html = await render(email)
    const text = await render(email, { plainText: true })
    await sendEmail({
      to: params.to,
      subject: `¡Completaste tu tarjeta de ${params.businessName}!`,
      html,
      text,
    })
  } catch (err) {
    console.error('[email] sendCardComplete failed:', err)
  }
}
