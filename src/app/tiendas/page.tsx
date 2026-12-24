import Link from 'next/link'
import { Search, Gift, MapPin, Navigation, Whatsapp, Instagram } from '@/components/ui/icons'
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
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div>
          <p className="text-primary text-xs font-bold uppercase tracking-widest mb-1">FideliTap</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Tiendas cercanas</h1>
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
          <div className="grid gap-4 sm:grid-cols-2">
            {stores.map((s) => {
              const design = s.primary_card.design_config ?? {}
              const icon = (design.stamp_icon as string | undefined) ?? 'ph:shopping-bag'
              const color = (design.color as string | undefined) ?? '#087A47'
              const distance = s.distance_km != null
                ? s.distance_km < 1 ? `${Math.round(s.distance_km * 1000)} m` : `${s.distance_km.toFixed(1)} km`
                : null
              const multi = s.cards.length > 1
              const dots = Math.min(Math.max(s.primary_card.stamps_required, 1), 8)

              // Misma tarjeta que la pestaña Tiendas de la app (mobile/lib/customer/stores_screen.dart).
              const tile = (
                <>
                  <div className="relative h-28" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 62%, black))` }}>
                    {s.avatar_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={resolveStorageUrl(s.avatar_url) ?? undefined} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />
                    )}
                    <span className="pointer-events-none absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/10" />
                    <span className="absolute left-3 top-3 max-w-[70%] truncate rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-extrabold text-white">
                      {[s.category ?? 'Tienda', s.city].filter(Boolean).join(' · ')}
                    </span>
                    {distance && (
                      <span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#12161C]">{distance}</span>
                    )}
                    <div className="absolute bottom-3 left-4 flex gap-1.5">
                      {Array.from({ length: dots }).map((_, i) => (
                        <span key={i} className={`h-[18px] w-[18px] rounded-full border-2 border-white/75 ${i < Math.round(dots * 0.6) ? 'bg-white' : ''}`} />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 px-4 pb-4">
                    <span
                      className="-mt-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-4 border-card text-white"
                      style={{ background: color }}
                    >
                      <StampIcon value={icon} size={22} color="#fff" />
                    </span>
                    <div className="min-w-0 flex-1 pt-2">
                      <p className="truncate font-display text-[17px] font-bold tracking-tight">{s.name}</p>
                      <p className="truncate text-[13px] text-muted-foreground">
                        {multi ? `${s.cards.length} tarjetas · ${s.primary_card.benefit_description}` : s.primary_card.benefit_description}
                      </p>
                    </div>
                  </div>
                </>
              )

              // Perfil corto (mismo contenido que la hoja de la tienda en la app) y debajo cada
              // tarjeta con su enlace para unirse.
              const address = s.address || s.city
              const maps = s.latitude != null && s.longitude != null
                ? `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}`
                : address
                  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([s.name, s.address, s.city].filter(Boolean).join(', '))}`
                  : null
              const links = [
                maps && { href: maps, label: 'Cómo llegar', icon: <Navigation size={14} /> },
                s.whatsapp && { href: `https://wa.me/${s.whatsapp}`, label: 'WhatsApp', icon: <Whatsapp size={14} /> },
                s.instagram && { href: `https://instagram.com/${s.instagram}`, label: 'Instagram', icon: <Instagram size={14} /> },
              ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[]
              return (
                <div key={s.id} className="overflow-hidden rounded-[28px] border border-border bg-card">
                  {tile}
                  {(s.description || address || links.length > 0) && (
                    <div className="flex flex-col gap-2.5 px-4 pb-4">
                      {s.description && <p className="text-sm leading-relaxed">{s.description}</p>}
                      {address && (
                        <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground">
                          <MapPin size={14} className="mt-0.5 shrink-0 text-primary" />
                          <span>{address}{distance && <span className="font-bold text-primary"> · a {distance}</span>}</span>
                        </p>
                      )}
                      {links.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {links.map((l) => (
                            <a
                              key={l.label}
                              href={l.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:border-primary hover:text-primary"
                            >
                              <span className="text-primary">{l.icon}</span>{l.label}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex flex-col gap-2 px-4 pb-4">
                    {s.cards.map((card) => (
                      <Link
                        key={card.id}
                        href={`/c/${card.slug}`}
                        className="flex items-center gap-3 rounded-2xl bg-muted/60 px-3 py-2.5 transition-colors hover:bg-muted"
                      >
                        <StampIcon
                          value={(card.design_config?.stamp_icon as string | undefined) ?? 'ph:shopping-bag'}
                          size={18}
                          className="shrink-0 text-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{card.name}</p>
                          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <Gift size={12} className="shrink-0 text-primary" />
                            {card.benefit_description} · {card.stamps_required} sellos
                          </p>
                          <ExpiryWarning expiresAt={card.expires_at} />
                        </div>
                        <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-extrabold text-primary-foreground">Unirme</span>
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
