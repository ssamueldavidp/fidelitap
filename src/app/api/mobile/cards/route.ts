import { isOptionalTrustedStorageUrl } from '@/lib/trusted-url'
import { isValidStampIconValue } from '@/lib/stamp-icons'
import { NextRequest, NextResponse } from 'next/server'
import { cardFieldsError } from '@/lib/validations/card-fields'
import { normalizeLevels, MULTI_LEVEL_ENABLED } from '@/lib/card-levels'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { generateSlug } from '@/lib/slug'
import { isCardLimitError } from '@/lib/customer-limit'
import { getPlanLimits } from '@/lib/plan-limits'

export async function GET(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const serviceClient = createServiceClient()
  const { data: business } = await serviceClient
    .from('businesses')
    .select('id')
    .eq('owner_id', user.id)
    .single()
  if (!business) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })

  const { data, error } = await serviceClient
    .from('loyalty_cards')
    .select(`
      id, name, stamps_required, benefit_description, push_notify_threshold,
      design_config, is_active, slug, logo_url, expires_at, max_uses_per_customer,
      card_rewards (
        id, stamps_required, reward_label, color, sort_order
      )
    `)
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .order('sort_order', { referencedTable: 'card_rewards', ascending: true })

  if (error) return NextResponse.json({ error: 'Error al cargar tarjetas' }, { status: 500 })

  type RawReward = { id: string; stamps_required: number; reward_label: string; color: string; sort_order: number }
  type RawCard = NonNullable<typeof data>[number]

  const cards = (data ?? []).map((c: RawCard) => {
    const cfg = (c.design_config as Record<string, string | boolean | null> | null) ?? {}
    const rewards = MULTI_LEVEL_ENABLED ? ((c.card_rewards as RawReward[] | null) ?? []) : []
    return {
      id: c.id,
      name: c.name,
      stamps_required: c.stamps_required,
      benefit_description: c.benefit_description,
      push_notify_threshold: c.push_notify_threshold ?? 1,
      is_active: c.is_active,
      slug: c.slug,
      logo_url: c.logo_url ?? null,
      expires_at: c.expires_at ?? null,
      max_uses_per_customer: c.max_uses_per_customer ?? null,
      stamp_icon: (cfg.stamp_icon as string) ?? 'ph:star',
      color: (cfg.color as string) ?? '#00C896',
      style: (cfg.style as string) ?? 'clean',
      bg_mode: (cfg.bg_mode as string) ?? 'light',
      bg_type: (cfg.bg_type as string) ?? 'solid',
      bg_value: (cfg.bg_value as string) ?? '#0f172a',
      bg_image_url: (cfg.bg_image_url as string | null) ?? null,
      font: (cfg.font as string) ?? 'default',
      multi_rewards: MULTI_LEVEL_ENABLED && ((cfg.multi_rewards as boolean) ?? false),
      rewards,
    }
  })

  return NextResponse.json(cards)
}

export async function POST(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (!MULTI_LEVEL_ENABLED && body && typeof body === 'object') {
    delete body.rewards
    delete body.multi_rewards
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  const {
    name,
    stamps_required,
    benefit_description,
    push_notify_threshold = 1,
    stamp_icon = 'ph:star',
    color = '#00C896',
    style = 'clean',
    bg_mode = 'light',
    bg_type = 'solid',
    bg_value = '#0f172a',
    bg_image_url = null,
    font = 'default',
    logo_url = null,
    expires_at = null,
    max_uses_per_customer = null,
    multi_rewards = false,
    rewards = [],
  } = body

  if (typeof name !== 'string' || !name.trim()) return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 })
  if (typeof benefit_description !== 'string') return NextResponse.json({ error: 'Premio requerido' }, { status: 400 })
  const fieldsError = cardFieldsError(body)
  if (fieldsError) return NextResponse.json({ error: fieldsError }, { status: 400 })
  if (!isOptionalTrustedStorageUrl(logo_url) || !isOptionalTrustedStorageUrl(bg_image_url))
    return NextResponse.json({ error: 'Las imágenes deben subirse a Fidelitap' }, { status: 400 })
  if (String(name).length > 50 || String(benefit_description).length > 100)
    return NextResponse.json({ error: 'Texto demasiado largo' }, { status: 400 })
  if (typeof bg_value === 'string' && bg_value.length > 64)
    return NextResponse.json({ error: 'bg_value inválido' }, { status: 400 })
  if (!isValidStampIconValue(stamp_icon))
    return NextResponse.json({ error: 'Ícono inválido' }, { status: 400 })

  const stampsNum = Number(stamps_required)
  if (!stampsNum || stampsNum < 2 || stampsNum > 20)
    return NextResponse.json({ error: 'Sellos: entre 2 y 20' }, { status: 400 })
  if (!benefit_description?.trim())
    return NextResponse.json({ error: 'Premio requerido' }, { status: 400 })
  if (typeof color === 'string' && !/^#[0-9A-Fa-f]{6}$/.test(color))
    return NextResponse.json({ error: 'Color inválido' }, { status: 400 })
  const pushThresholdNum = Number(push_notify_threshold)
  if (!Number.isInteger(pushThresholdNum) || pushThresholdNum < 1 || pushThresholdNum > 5)
    return NextResponse.json({ error: 'push_notify_threshold debe ser entre 1 y 5' }, { status: 400 })
  if (!['clean', 'modern', 'luxury', 'editorial', 'minimal'].includes(style))
    return NextResponse.json({ error: 'Estilo inválido' }, { status: 400 })
  if (!['light', 'dark'].includes(bg_mode))
    return NextResponse.json({ error: 'bg_mode inválido' }, { status: 400 })

  if (multi_rewards && Array.isArray(rewards)) {
    if (rewards.length > 20)
      return NextResponse.json({ error: 'Máximo 20 niveles de premio' }, { status: 400 })
    for (const r of rewards) {
      if (!Number.isInteger(Number(r.stamps_required)) || Number(r.stamps_required) < 1)
        return NextResponse.json({ error: 'stamps_required en reward debe ser ≥ 1' }, { status: 400 })
      if (!String(r.reward_label ?? '').trim())
        return NextResponse.json({ error: 'Todos los niveles necesitan descripción' }, { status: 400 })
    }
  }
  // Niveles ordenados; el total de sellos sube hasta el último nivel si hace falta.
  const levelsResult = normalizeLevels(
    stampsNum,
    multi_rewards && Array.isArray(rewards)
      ? rewards.map((r: { stamps_required: unknown; reward_label: unknown; color?: unknown }) => ({
          stamps_required: Number(r.stamps_required),
          reward_label: String(r.reward_label ?? '').trim(),
          color: typeof r.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(r.color) ? r.color : '#00C896',
        }))
      : []
  )
  if ('error' in levelsResult) return NextResponse.json({ error: levelsResult.error }, { status: 400 })

  const serviceClient = createServiceClient()
  const { data: business, error: bizError } = await serviceClient
    .from('businesses')
    .select('id, plan')
    .eq('owner_id', user.id)
    .single()
  if (bizError || !business) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })

  const { count } = await serviceClient
    .from('loyalty_cards')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', business.id)
    .is('deleted_at', null)

  const { maxCards } = getPlanLimits(business.plan)
  const limitReached = NextResponse.json(
    { error: `Tu plan ${business.plan} permite máximo ${maxCards} tarjeta(s)` },
    { status: 403 }
  )
  if (maxCards !== null && (count ?? 0) >= maxCards) return limitReached

  const slug = generateSlug(name.trim())

  const design_config = {
    color,
    style,
    bg_mode,
    bg_type,
    bg_value,
    bg_image_url,
    logo_url,
    stamp_icon,
    font,
    multi_rewards,
  }

  const { data, error } = await serviceClient
    .from('loyalty_cards')
    .insert({
      business_id: business.id,
      name: name.trim(),
      stamps_required: levelsResult.stampsRequired,
      benefit_description: benefit_description.trim(),
      push_notify_threshold: pushThresholdNum,
      design_config,
      slug,
      logo_url: logo_url ?? null,
      expires_at: expires_at || null,
      max_uses_per_customer: max_uses_per_customer ? Number(max_uses_per_customer) : null,
    })
    .select('id, name, stamps_required, benefit_description, push_notify_threshold, is_active, slug, logo_url, expires_at, max_uses_per_customer')
    .single()

  if (isCardLimitError(error)) return limitReached
  if (error) {
    console.error('[POST /api/mobile/cards]', error)
    return NextResponse.json({ error: 'Error al crear tarjeta' }, { status: 500 })
  }

  let persistedRewards: { id: string; stamps_required: number; reward_label: string; color: string; sort_order: number }[] = []
  if (levelsResult.levels.length > 0) {
    const rewardRows = levelsResult.levels.map((r, i) => ({
      loyalty_card_id: data.id,
      stamps_required: r.stamps_required,
      reward_label: r.reward_label,
      color: r.color,
      sort_order: i,
    }))
    const { data: insertedRewards, error: rewardError } = await serviceClient
      .from('card_rewards')
      .insert(rewardRows)
      .select('id, stamps_required, reward_label, color, sort_order')
    if (rewardError) {
      console.error('[POST /api/mobile/cards] reward insert', rewardError)
      return NextResponse.json({ error: 'Tarjeta creada pero los premios no se guardaron' }, { status: 500 })
    }
    persistedRewards = insertedRewards ?? []
  }

  return NextResponse.json({
    ...data,
    stamp_icon,
    color,
    style,
    bg_mode,
    bg_type,
    bg_value,
    bg_image_url: bg_image_url ?? null,
    font,
    multi_rewards,
    rewards: persistedRewards,
  }, { status: 201 })
}
