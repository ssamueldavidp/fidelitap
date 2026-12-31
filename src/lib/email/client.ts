import { Resend } from 'resend'

let client: Resend | null = null

export function getResend(): Resend {
  if (!client) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY no está configurada')
    }
    client = new Resend(process.env.RESEND_API_KEY)
  }
  return client
}

export const FROM = process.env.RESEND_FROM ?? 'FideliTap <noreply@fidelitap.co>'

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'

/** Respuestas a los correos: una casilla real (un "noreply" sin respuesta baja la confianza). */
export const REPLY_TO = process.env.RESEND_REPLY_TO ?? 'soporte@fidelitap.co'

/**
 * Envía un correo con lo que piden Gmail/Outlook para no ir a spam: versión en texto, Reply-To
 * real y, en correos que no son estrictamente transaccionales, baja en un clic (RFC 8058).
 */
export async function sendEmail(params: {
  to: string
  subject: string
  html: string
  text: string
  unsubscribeUrl?: string
}): Promise<void> {
  const headers: Record<string, string> = {}
  if (params.unsubscribeUrl) {
    headers['List-Unsubscribe'] = `<${params.unsubscribeUrl}>, <mailto:${REPLY_TO}?subject=Baja%20de%20correos>`
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'
  }
  const { error } = await getResend().emails.send({
    from: FROM,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: params.text,
    replyTo: REPLY_TO,
    headers: Object.keys(headers).length ? headers : undefined,
  })
  if (error) throw new Error(`${error.name}: ${error.message}`)
}
