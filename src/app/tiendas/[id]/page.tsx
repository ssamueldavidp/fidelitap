import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Gift } from '@/components/ui/icons'
import { StampIcon } from '@/components/cards/stamp-icon'
import { createServiceClient } from '@/lib/supabase/service'
import { queryDirectory, type DirectoryStore } from '@/lib/directory'
import { resolveStorageUrl } from '@/lib/storage-url'

export const dynamic = 'force-dynamic'

type Params = { id: string }
type Search = { lat?: string; lng?: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function loadStore(id: string, search: Search): Promise<DirectoryStore | null> {
  if (!UUID.test(id)) return null
  const lat = search.lat ? Number(search.lat) : null
  const lng = search.lng ? Number(search.lng) : null
  const hasCoords = lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)
  // Mismas reglas que el listado: Pro/Premium activo y al menos una tarjeta vigente.
  const [store] = await queryDirectory(createServiceClient(), {
    businessId: id,
    lat: hasCoords ? lat : null,
    lng: hasCoords ? lng : null,
    radiusKm: Number.POSITIVE_INFINITY,
  })
  return store ?? null
}

export async function generateMetadata({ params }: { params: Params }) {
  const store = await loadStore(params.id, {})
  return { title: store ? `${store.name} — Tiendas cercanas · FideliTap` : 'Tienda — FideliTap' }
}

// Perfil corto de una tienda del directorio: quién es, dónde queda y qué tarjetas ofrece.
export default async function StoreProfilePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const store = await loadStore(params.id, searchParams)
  if (!store) notFound()

  const design = store.primary_card.design_config ?? {}
  const color = (design.color as string | undefined) ?? '#087A47'
  const icon = (design.stamp_icon as string | undefined) ?? 'ph:shopping-bag'
  const avatar = resolveStorageUrl(store.avatar_url)
  const distance = store.distance_km != null
    ? store.distance_km < 1 ? `a ${Math.round(store.distance_km * 1000)} m` : `a ${store.distance_km.toFixed(1)} km`
    : null
  const place = [store.city, store.department].filter(Boolean).join(', ')
  const hasCoords = store.latitude != null && store.longitude != null
  const destination = hasCoords
    ? `${store.latitude},${store.longitude}`
    : [store.address, store.city, store.department, 'Colombia'].filter(Boolean).join(', ')
  const canNavigate = hasCoords || !!store.address
  const googleUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
  const wazeUrl = hasCoords
    ? `https://waze.com/ul?ll=${store.latitude},${store.longitude}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(destination)}&navigate=yes`

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-8">
      <div className="max-w-xl mx-auto flex flex-col gap-5">
        <Link href="/tiendas" className="text-sm text-muted-foreground hover:text-foreground">← Tiendas cercanas</Link>

        <div className="overflow-hidden rounded-[28px] border border-border bg-card">
          <div className="relative h-32" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 62%, black))` }}>
            <span className="pointer-events-none absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/10" />
            {distance && (
              <span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#12161C]">{distance}</span>
            )}
          </div>
          <div className="px-5 pb-5">
            <div className="-mt-10 flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border-4 border-card text-white" style={{ background: color }}>
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                <StampIcon value={icon} size={34} color="#fff" />
              )}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">{store.name}</h1>
            <p className="text-sm text-muted-foreground">{[store.category ?? 'Tienda', store.city].filter(Boolean).join(' · ')}</p>

            {(store.address || place) && (
              <div className="mt-4 rounded-2xl bg-muted/60 px-4 py-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Ubicación</p>
                {store.address && <p className="mt-1 text-sm font-semibold">{store.address}</p>}
                {place && <p className="text-sm text-muted-foreground">{place}</p>}
                {canNavigate && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="rounded-full bg-primary px-4 py-2 text-[13px] font-extrabold text-primary-foreground">
                      Cómo llegar
                    </a>
                    <a href={wazeUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-border px-4 py-2 text-[13px] font-bold">
                      Abrir en Waze
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-bold">{store.cards.length > 1 ? `${store.cards.length} tarjetas` : 'Su tarjeta'}</h2>
          {store.cards.map((card) => (
            <Link
              key={card.id}
              href={`/c/${card.slug}`}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:bg-muted/60"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ background: (card.design_config?.color as string | undefined) ?? color }}
              >
                <StampIcon value={(card.design_config?.stamp_icon as string | undefined) ?? 'ph:shopping-bag'} size={18} color="#fff" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{card.name}</p>
                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <Gift size={12} className="shrink-0 text-primary" />
                  {card.benefit_description} · {card.stamps_required} sellos
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-extrabold text-primary-foreground">Unirme</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
