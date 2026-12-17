// Imagen pública de la franja de sellos de una tarjeta. Google Wallet la descarga como heroImage del
// pase, así que no puede pedir sesión. Solo muestra el diseño (lo mismo que la página pública /c/[slug]).
// La URL lleva la cantidad de sellos y una huella del diseño, por eso se puede cachear para siempre.
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { parseWalletDesign, renderCardArt, GOOGLE_HERO, APPLE_STRIP } from '@/lib/wallet/card-art'

export const runtime = 'nodejs'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest, { params }: { params: { loyaltyCardId: string } }) {
  if (!UUID.test(params.loyaltyCardId)) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const filled = Math.max(0, Math.min(Number.parseInt(request.nextUrl.searchParams.get('filled') ?? '0', 10) || 0, 100))
  const variant = request.nextUrl.searchParams.get('size') === 'strip' ? APPLE_STRIP : GOOGLE_HERO
  const scale = variant === APPLE_STRIP ? 2 : 1

  const supabase = createServiceClient()
  const { data: card } = await supabase
    .from('loyalty_cards')
    .select('stamps_required, design_config, logo_url')
    .eq('id', params.loyaltyCardId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!card) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const design = parseWalletDesign(card.design_config, card.logo_url)
  const png = await renderCardArt(design, {
    width: variant.width * scale,
    height: variant.height * scale,
    stampsRequired: card.stamps_required,
    filled,
  })

  return new NextResponse(Uint8Array.from(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
