import { MAX_STAMPS, MIN_STAMPS } from '@/lib/card-levels'

const MAX_USES = 100

/**
 * Valida los campos que comparten crear y editar tarjeta en la API de la app. Los que no vienen
 * (undefined) no se tocan. Devuelve el mensaje para el dueño, o null si todo está bien.
 */
export function cardFieldsError(body: Record<string, unknown>): string | null {
  const { name, benefit_description, stamps_required, expires_at, max_uses_per_customer } = body
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) return 'Nombre requerido'
  if (benefit_description !== undefined && (typeof benefit_description !== 'string' || !benefit_description.trim()))
    return 'Premio requerido'
  if (stamps_required !== undefined) {
    const n = Number(stamps_required)
    if (!Number.isInteger(n) || n < MIN_STAMPS || n > MAX_STAMPS) return `Sellos: entre ${MIN_STAMPS} y ${MAX_STAMPS}`
  }
  if (expires_at && (typeof expires_at !== 'string' || Number.isNaN(Date.parse(expires_at))))
    return 'Fecha de vencimiento inválida'
  // Vacío, null o 0 = la tarjeta se renueva siempre.
  if (max_uses_per_customer) {
    const n = Number(max_uses_per_customer)
    if (!Number.isInteger(n) || n < 1 || n > MAX_USES) return `Premios por cliente: entre 1 y ${MAX_USES}`
  }
  return null
}
