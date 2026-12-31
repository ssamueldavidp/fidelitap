import { render } from '@react-email/render'
import { sendEmail, APP_URL } from './client'
import { StampAddedEmail } from './templates/stamp-added'

export async function sendStampAdded(params: {
  to: string
  customerName: string
  businessName: string
  currentStamps: number
  stampsRequired: number
  benefit?: string | null
  appleWalletUrl: string
  googleWalletUrl: string
  /** Enlace de baja en un clic de estos avisos (apaga notify_reminders del cliente). */
  unsubscribeUrl?: string
}): Promise<void> {
  try {
    const email = (
      <StampAddedEmail
        customerName={params.customerName}
        businessName={params.businessName}
        currentStamps={params.currentStamps}
        stampsRequired={params.stampsRequired}
        benefit={params.benefit}
        appleWalletUrl={params.appleWalletUrl}
        googleWalletUrl={params.googleWalletUrl}
        appUrl={APP_URL}
        unsubscribeUrl={params.unsubscribeUrl}
      />
    )
    const html = await render(email)
    const text = await render(email, { plainText: true })
    await sendEmail({
      to: params.to,
      subject:
        params.stampsRequired - params.currentStamps === 1
          ? `¡Te falta 1 sello en ${params.businessName}!`
          : `Sumaste un sello en ${params.businessName} (${params.currentStamps}/${params.stampsRequired})`,
      html,
      text,
      unsubscribeUrl: params.unsubscribeUrl,
    })
  } catch (err) {
    console.error('[email] sendStampAdded failed:', err)
  }
}
