import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

const BASE = siteUrl()

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/register', '/login', '/tiendas', '/ayuda/wallet', '/legal', '/privacy', '/aviso-privacidad', '/terms', '/encargo-datos', '/cookies', '/eliminar-cuenta']
  return pages.map((path) => ({
    url: `${BASE}${path}`,
    changeFrequency: path === '' || path === '/tiendas' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.5,
  }))
}
