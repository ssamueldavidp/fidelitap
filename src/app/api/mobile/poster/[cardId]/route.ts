import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { siteUrl } from '@/lib/site-url'
import QRCode from 'qrcode'
import { generatePosterPng, generatePosterPdf, buildQrDataUrl } from '@/lib/poster/generate'

export async function GET(
  request: NextRequest,
  { params }: { params: { cardId: string } }
) {
  const user = await getMobileUser(request)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const format = request.nextUrl.searchParams.get('format') ?? 'png'
  const orientation = request.nextUrl.searchParams.get('orientation') ?? 'vertical'

  // qr: solo el código QR de la tarjeta (para mostrarlo o compartirlo desde la app).
  if (!['png', 'pdf', 'qr'].includes(format)) {
    return NextResponse.json({ error: 'Formato inválido' }, { status: 400 })
  }
  if (!['vertical', 'horizontal'].includes(orientation)) {
    return NextResponse.json({ error: 'Orientación inválida' }, { status: 400 })
  }

  const serviceClient = createServiceClient()

  const { data: cardRaw } = await serviceClient
    .from('loyalty_cards')
    .select(`
      id,
      slug,
      name,
      stamps_required,
      design_config,
      poster_reward_text,
      businesses ( id, owner_id, name, poster_bg_color, poster_bg_image_url )
    `)
    .eq('id', params.cardId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!cardRaw) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  const card = cardRaw as unknown as {
    id: string
    slug: string
    stamps_required: number
    name: string
    poster_reward_text: string | null
    design_config: Record<string, unknown> | null
    businesses: {
      id: string
      owner_id: string
      name: string
      poster_bg_color: string
      poster_bg_image_url: string | null
    } | null
  }

  if (!card.businesses || card.businesses.owner_id !== user.id) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  const biz = card.businesses
  const appUrl = siteUrl()
  const joinUrl = `${appUrl}/c/${card.slug}`

  try {
    if (format === 'qr') {
      const qr = await QRCode.toBuffer(joinUrl, { width: 900, margin: 2, color: { dark: '#000000', light: '#FFFFFF' } })
      return new NextResponse(Uint8Array.from(qr), {
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="qr.png"',
          'Cache-Control': 'no-store',
          'X-Join-Url': joinUrl,
        },
      })
    }

    const qrDataUrl = await buildQrDataUrl(joinUrl)

    const posterData = {
      businessName: biz.name,
      cardName: card.name,
      stampIcon: (card.design_config?.stamp_icon as string) ?? 'ph:star',
      rewardText: card.poster_reward_text ?? '',
      stampsRequired: card.stamps_required,
      qrDataUrl,
      bgColor: biz.poster_bg_color,
      bgImageUrl: biz.poster_bg_image_url,
      orientation: orientation as 'vertical' | 'horizontal',
    }

    if (format === 'pdf') {
      const pdf = await generatePosterPdf(posterData)
      return new NextResponse(Uint8Array.from(pdf), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="cartel.pdf"',
          'Cache-Control': 'no-store',
        },
      })
    }

    const png = await generatePosterPng(posterData)
    return new NextResponse(Uint8Array.from(png), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': 'attachment; filename="cartel.png"',
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[mobile poster] generation error:', err)
    return NextResponse.json({ error: 'Error generando el cartel' }, { status: 500 })
  }
}
