import type { MetadataRoute } from 'next'

const BASE = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Panel del negocio, APIs y tarjetas individuales de clientes no se indexan.
      disallow: ['/api/', '/dashboard', '/cards', '/customers', '/campaigns', '/poster', '/scanner', '/settings', '/onboarding', '/wallet/', '/auth/'],
    },
    sitemap: `${BASE}/sitemap.xml`,
  }
}
