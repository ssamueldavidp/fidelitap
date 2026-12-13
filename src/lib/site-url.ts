// URL pública del sitio para metadatos, robots y sitemap. Tolera NEXT_PUBLIC_APP_URL vacía o
// sin esquema (p. ej. en los Preview de Vercel), que haría fallar `new URL()` y todo el build.
const FALLBACK = 'https://fidelitap.co'

export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (!raw) return FALLBACK
  try {
    return new URL(raw.includes('://') ? raw : `https://${raw}`).origin
  } catch {
    return FALLBACK
  }
}
