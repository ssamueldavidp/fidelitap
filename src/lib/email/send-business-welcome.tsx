import { render } from '@react-email/render'
import { sendEmail } from './client'
import { BusinessWelcomeEmail } from './templates/business-welcome'

export async function sendBusinessWelcome(params: { to: string; businessName: string }): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'
  try {
    const email = <BusinessWelcomeEmail businessName={params.businessName} appUrl={appUrl} />
    const html = await render(email)
    const text = await render(email, { plainText: true })
    await sendEmail({
      to: params.to,
      subject: `Bienvenido a FideliTap, ${params.businessName}`,
      html,
      text,
    })
  } catch (err) {
    console.error('[email] sendBusinessWelcome failed:', err)
  }
}
