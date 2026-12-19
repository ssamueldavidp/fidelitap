import Link from 'next/link'
import { Search, Gift } from '@/components/ui/icons'
import { StampIcon } from '@/components/cards/stamp-icon'
import { createServiceClient } from '@/lib/supabase/service'
import { queryDirectory } from '@/lib/directory'
import { BUSINESS_CATEGORIES } from '@/lib/business-categories'
import { resolveStorageUrl } from '@/lib/storage-url'
import { LocationButton } from './location-button'

export const metadata = { title: 'Tiendas cercanas — FideliTap' }
export const dynamic = 'force-dynamic'

type Search = { city?: string; category?: string; lat?: string; lng?: string }

// Public "Tiendas cercanas" — the web counterpart of the app's Tiendas tab.
// Same rule everywhere: only Pro/Premium businesses with an active card appear.
export default async function TiendasPage({ searchParams }: { searchParams: Search }) {
  const city = searchParams.city?.trim() || null
  const category = BUSINESS_CATEGORIES.find((c) => c === searchParams.category) ?? null
  const lat = searchParams.lat ? Number(searchParams.lat) : null
  const lng = searchParams.lng ? Number(searchParams.lng) : null
  const hasCoords = lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)

  const stores = await queryDirectory(createServiceClient(), {
    lat: hasCoords ? lat : null,
    lng: hasCoords ? lng : null,
    city,
    category,
  })

  const chip = (c: string | null) => {
    const q = new URLSearchParams()
    if (city) q.set('city', city)
    if (hasCoords) { q.set('lat', String(lat)); q.set('lng', String(lng)) }
    if (c) q.set('category', c)
    const active = (category ?? null) === c
    return (
      <Link
        key={c ?? 'all'}
        href={`/tiendas?${q.toString()}`}
        className={`shrink-0 text-xs px-3.5 py-1.5 rounded-full border transition-colors ${
          active ? 'bg-primary text-primary-foreground font-bold border-primary' : 'bg-card border-border text-muted-foreground hover:text-foreground'
        }`}
      >
        {c ?? 'Todas'}
      </Link>
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-10">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <div>
          <p className="text-primary text-xs font-bold uppercase tracking-widest mb-1">FideliTap</p>
          <h1 className="text-3xl font-black">Tiendas cercanas</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Negocios con tarjeta de fidelización. Únete y empieza a acumular sellos.
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-3">
          <form action="/tiendas" className="flex-1 min-w-[220px] flex gap-2">
            {category && <input type="hidden" name="category" value={category} />}
            <input
              name="city"
              defaultValue={city ?? ''}
              placeholder="Buscar por ciudad o dirección"
              className="flex-1 bg-card border border-border rounded-xl px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
            <button type="submit" aria-label="Buscar" className="bg-primary text-primary-foreground rounded-xl px-3.5 hover:bg-primary/90 transition-colors">
              <Search size={16} />
            </button>
          </form>
          <LocationButton category={category ?? undefined} />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {chip(null)}
          {BUSINESS_CATEGORIES.map((c) => chip(c))}
        </div>

        {stores.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center text-sm text-muted-foreground">
            No hay tiendas por aquí todavía.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {stores.map((s) => {
              const icon = (s.primary_card.design_config?.stamp_icon as string | undefined) ?? 'ph:shopping-bag'
              const avatar = (
                <div className="w-14 h-14 rounded-xl bg-muted flex items-center justify-center text-2xl overflow-hidden shrink-0">
                  {s.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={resolveStorageUrl(s.avatar_url) ?? undefined} alt="" className="w-full h-full object-cover" />
                    : <StampIcon value={icon} size={26} className="text-foreground" />}
                </div>
              )
              const meta = [s.category, s.city, s.distance_km != null ? `${s.distance_km.toFixed(1)} km` : s.address].filter(Boolean).join(' · ')

              // Una sola tarjeta: toda la fila lleva a ella, como siempre.
              if (s.cards.length === 1) {
                const card = s.cards[0]
                return (
                  <Link
                    key={s.id}
                    href={`/c/${card.slug}`}
                    className="flex items-center gap-4 bg-card border border-border rounded-2xl p-4 hover:border-primary/50 transition-colors"
                  >
                    {avatar}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold truncate">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{meta}</p>
                      <p className="flex items-center gap-1 text-xs font-semibold mt-1.5 text-foreground/80 truncate">
                        <Gift size={12} className="text-primary shrink-0" />
                        {card.benefit_description}
                      </p>
                      <ExpiryWarning expiresAt={card.expires_at} />
                    </div>
                    <span className="text-xs font-bold text-primary shrink-0">Ver tarjeta →</span>
                  </Link>
                )
              }

              // Varias tarjetas: la tienda aparece una vez y debajo cada tarjeta con su enlace.
              return (
                <div key={s.id} className="bg-card border border-border rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-4">
                    {avatar}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold truncate">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{meta}</p>
                      <p className="text-xs font-semibold mt-1.5 text-primary">{s.cards.length} tarjetas disponibles</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {s.cards.map((card) => (
                      <Link
                        key={card.id}
                        href={`/c/${card.slug}`}
                        className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-3 py-2.5 hover:border-primary/50 transition-colors"
                      >
                        <StampIcon
                          value={(card.design_config?.stamp_icon as string | undefined) ?? 'ph:shopping-bag'}
                          size={18}
                          className="text-primary shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{card.name}</p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground truncate">
                            <Gift size={12} className="text-primary shrink-0" />
                            {card.benefit_description} · {card.stamps_required} sellos
                          </p>
                          <ExpiryWarning expiresAt={card.expires_at} />
                        </div>
                        <span className="text-xs font-bold text-primary shrink-0">Ver →</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function ExpiryWarning({ expiresAt }: { expiresAt: string | null }) {
  if (!expiresAt) return null
  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000)
  if (daysLeft > 7 || daysLeft < 0) return null
  return <p className="text-[11px] text-red-400 font-semibold mt-1">⚠️ Vence en {daysLeft} días</p>
}
