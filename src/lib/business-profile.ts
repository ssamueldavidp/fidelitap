// Perfil corto de la tienda (descripción, WhatsApp, Instagram): mismas reglas para Ajustes en
// la web y en la app, y las mismas que exige la base de datos (20261224100000_business_profile.sql).

export const DESCRIPTION_MAX = 160

/** "300 123 4567" → "573001234567"; "+57 300…" → "573001234567". Vacío → null. */
export function normalizeWhatsapp(input: unknown): { value: string | null } | { error: string } {
  if (input == null) return { value: null }
  const raw = String(input).trim()
  if (!raw) return { value: null }
  const digits = raw.replace(/\D/g, '')
  // Celular colombiano sin indicativo.
  const full = digits.length === 10 && digits.startsWith('3') ? `57${digits}` : digits
  if (full.length < 7 || full.length > 15) return { error: 'WhatsApp inválido: escribe el número con indicativo, p. ej. 300 123 4567' }
  return { value: full }
}

/** "@cafe.luna", "instagram.com/cafe.luna/" → "cafe.luna". Vacío → null. */
export function normalizeInstagram(input: unknown): { value: string | null } | { error: string } {
  if (input == null) return { value: null }
  let s = String(input).trim()
  if (!s) return { value: null }
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0]
  if (!/^[A-Za-z0-9._]{1,30}$/.test(s)) return { error: 'Usuario de Instagram inválido' }
  return { value: s }
}

export function normalizeDescription(input: unknown): { value: string | null } | { error: string } {
  if (input == null) return { value: null }
  const s = String(input).replace(/\s+/g, ' ').trim()
  if (!s) return { value: null }
  if (s.length > DESCRIPTION_MAX) return { error: `La descripción puede tener máximo ${DESCRIPTION_MAX} caracteres` }
  return { value: s }
}

/** Valida los tres campos que vengan (undefined = no se tocan). */
export function profileUpdate(body: { description?: unknown; whatsapp?: unknown; instagram?: unknown }):
  { update: Record<string, string | null> } | { error: string } {
  const update: Record<string, string | null> = {}
  const steps = [
    ['description', normalizeDescription],
    ['whatsapp', normalizeWhatsapp],
    ['instagram', normalizeInstagram],
  ] as const
  for (const [key, fn] of steps) {
    if (body[key] === undefined) continue
    const r = fn(body[key])
    if ('error' in r) return { error: r.error }
    update[key] = r.value
  }
  return { update }
}
