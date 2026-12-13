import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

const BASE = siteUrl()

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
