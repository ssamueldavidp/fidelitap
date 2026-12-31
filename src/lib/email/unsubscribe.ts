import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import { APP_URL } from './client'

// Enlace de baja de los avisos por correo de un cliente ("te falta 1 sello"). Va firmado para que
// nadie pueda dar de baja a otro cliente cambiando el id.
function sign(customerId: string): string {
  return createHmac('sha256', process.env.APP_HMAC_SECRET!).update(`email-unsubscribe.${customerId}`).digest('hex').slice(0, 32)
}

export function customerUnsubscribeUrl(customerId: string): string | undefined {
  if (!process.env.APP_HMAC_SECRET) return undefined
  return `${APP_URL}/api/email/unsubscribe?c=${encodeURIComponent(customerId)}&s=${sign(customerId)}`
}

export function verifyUnsubscribe(customerId: string | null, signature: string | null): boolean {
  if (!customerId || !signature || !process.env.APP_HMAC_SECRET) return false
  const expected = Buffer.from(sign(customerId))
  const given = Buffer.from(signature)
  return expected.length === given.length && timingSafeEqual(expected, given)
}
