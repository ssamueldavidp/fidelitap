import { publicRateLimit, rateLimited, getIP } from '@/lib/rate-limit'
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { MULTI_LEVEL_ENABLED } from '@/lib/card-levels'
import { generateApplePass } from '@/lib/wallet/apple'

interface CustomerCardRow {
  id: string
  wallet_auth_token: string | null
  wallet_pass_serial: string | null
  unique_code: string
  current_stamps: number
  loyalty_cards: {
    id: string
    name: string
    benefit_description: string
    stamps_required: number
    expires_at: string | null
    design_config: unknown
    logo_url: string | null
    business_id: string
    businesses: { name: string } | null
  } | null
}

export async function GET(
  request: NextRequest,
  { params }: { params: { customerCardId: string } }
) {
  const limited = await rateLimited(publicRateLimit, `pub:${getIP(request)}`)
  if (limited) return limited

  const token = request.nextUrl.searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Token requerido' }, { status: 401 })

  const supabase = createServiceClient()

  const { data: ccRaw, error: ccError } = await supabase
    .from('customer_cards')
    .select(`
      id,
      wallet_auth_token,
      wallet_pass_serial,
      unique_code,
      current_stamps,
      loyalty_cards (
        id,
        name,
        benefit_description,
        stamps_required,
        expires_at,
        design_config,
        logo_url,
        business_id,
        businesses (name)
      )
    `)
    .eq('id', params.customerCardId)
    .single()

  if (ccError && ccError.code !== 'PGRST116') {
    // PGRST116 = row not found, treat as 401
    return NextResponse.json({ error: 'Error de base de datos' }, { status: 500 })
  }

  const cc = ccRaw as CustomerCardRow | null
  const storedToken = cc?.wallet_auth_token ?? ''

  if (
    !cc ||
    storedToken.length !== token.length ||
    !timingSafeEqual(Buffer.from(storedToken), Buffer.from(token))
  ) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const card = cc.loyalty_cards as {
    id: string
    name: string
    benefit_description: string
    stamps_required: number
    expires_at: string | null
    design_config: unknown
    logo_url: string | null
    business_id: string
    businesses: { name: string } | null
  } | null
  if (!card) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  const businessName = card.businesses?.name ?? 'FideliTap'

  // Fetch next reward label for multi-level rewards
  const { data: rewards } = await supabase
    .from('card_rewards')
    .select('stamps_required, reward_label')
    .eq('loyalty_card_id', card.id)
    .order('stamps_required', { ascending: true })

  const nextReward = (rewards ?? []).find((r) => r.stamps_required > cc.current_stamps)
  const nextRewardLabel = MULTI_LEVEL_ENABLED ? (nextReward?.reward_label ?? null) : null

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://fidelitap.app'

  if (!process.env.APPLE_PASS_TYPE_ID || !process.env.APPLE_TEAM_ID) {
    return NextResponse.json({ error: 'Configuración de Apple Wallet incompleta' }, { status: 503 })
  }

  try {
    const passBuffer = await generateApplePass({
      passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID,
      teamIdentifier: process.env.APPLE_TEAM_ID,
      serialNumber: cc.wallet_pass_serial ?? cc.id,
      authenticationToken: cc.wallet_auth_token!,
      organizationName: businessName,
      description: card.name,
      stampsCurrent: cc.current_stamps,
      stampsRequired: card.stamps_required,
      benefitDescription: card.benefit_description,
      expiresAt: card.expires_at,
      uniqueCode: cc.unique_code,
      appUrl,
      color: (card.design_config as Record<string, unknown>)?.color as string | null,
      logoUrl: (() => {
        // Las tarjetas creadas en la app guardan el logo en loyalty_cards.logo_url.
        const url = ((card.design_config as Record<string, unknown>)?.logo_url as string | null) ?? card.logo_url
        return url?.startsWith('https') ? url : null
      })(),
      nextRewardLabel,
    })

    return new NextResponse(Uint8Array.from(passBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': 'attachment; filename="fidelitap.pkpass"',
        'Content-Length': String(passBuffer.length),
      },
    })
  } catch (err) {
    console.error('Apple pass generation error:', err)
    return NextResponse.json({ error: 'Error generando el pass' }, { status: 500 })
  }
}
