import type { MetadataRoute } from 'next'

const BASE = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.co'

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ['', '/register', '/login', '/tiendas', '/ayuda/wallet', '/privacy', '/terms', '/eliminar-cuenta']
  return pages.map((path) => ({
    url: `${BASE}${path}`,
    changeFrequency: path === '' || path === '/tiendas' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.5,
  }))
}
