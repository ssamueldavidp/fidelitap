import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { generateHeroPng } from '@/lib/wallet/hero'
import { DEFAULT_STAMP_ICON } from '@/lib/stamp-icons'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Imagen pública del pase de Google Wallet (Google la descarga sin sesión). Solo muestra datos
// públicos de la tarjeta (diseño y cantidad de sellos), igual que la página /c/[slug].
// ?s = sellos llenos, ?v = versión (cambia la URL cuando cambia el diseño o los sellos).
export async function GET(req: NextRequest, { params }: { params: { loyaltyCardId: string } }) {
  if (!UUID_RE.test(params.loyaltyCardId)) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const supabase = createServiceClient()
  const { data: card } = await supabase
    .from('loyalty_cards')
    .select('name, stamps_required, design_config')
    .eq('id', params.loyaltyCardId)
    .is('deleted_at', null)
    .maybeSingle()
  if (!card) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const design = (card.design_config ?? {}) as Record<string, unknown>
  const s = Number.parseInt(req.nextUrl.searchParams.get('s') ?? '0', 10)
  const stampsCurrent = Number.isFinite(s) ? Math.max(0, Math.min(s, card.stamps_required)) : 0

  try {
    const png = await generateHeroPng({
      cardName: card.name,
      color: (design.color as string) ?? '#087A47',
      bgImageUrl: design.bg_type === 'image' ? ((design.bg_image_url as string | null) ?? null) : null,
      stampIcon: (design.stamp_icon as string) || DEFAULT_STAMP_ICON,
      stampsRequired: card.stamps_required,
      stampsCurrent,
    })
    return new NextResponse(Uint8Array.from(png), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        // La URL cambia con cada sello o diseño (?s, ?v), así que se puede cachear en la CDN.
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, immutable',
      },
    })
  } catch (err) {
    console.error('[wallet-hero] error generando imagen', err instanceof Error ? err.message : err)
    return NextResponse.json({ error: 'Error generando imagen' }, { status: 500 })
  }
}
