import { isOptionalTrustedStorageUrl } from '@/lib/trusted-url'
import { isValidStampIconValue } from '@/lib/stamp-icons'
import { NextRequest, NextResponse } from 'next/server'
import { cardFieldsError } from '@/lib/validations/card-fields'
import { normalizeLevels, MULTI_LEVEL_ENABLED } from '@/lib/card-levels'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import type { Database, Json } from '@/lib/supabase/database.types'

type LoyaltyCardUpdate = Database['public']['Tables']['loyalty_cards']['Update']

async function getOwnedCard(userId: string, cardId: string) {
  const serviceClient = createServiceClient()
  const { data: business } = await serviceClient
    .from('businesses')
    .select('id')
    .eq('owner_id', userId)
    .single()
  if (!business) return null

  const { data: card } = await serviceClient
    .from('loyalty_cards')
    .select('id, business_id, name, stamps_required, benefit_description, push_notify_threshold, design_config, is_active')
    .eq('id', cardId)
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .single()

  return card ? { card, serviceClient } : null
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const owned = await getOwnedCard(user.id, params.id)
  if (!owned) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  const body = await req.json().catch(() => null)
  // Multinivel apagado: se ignoran los niveles que mande una versión vieja de la app.
  if (!MULTI_LEVEL_ENABLED && body && typeof body === 'object') {
    delete body.rewards
    delete body.multi_rewards
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  const {
    name,
    stamps_required,
    benefit_description,
    push_notify_threshold,
    stamp_icon,
    color,
    style,
    bg_mode,
    bg_type,
    bg_value,
    bg_image_url,
    font,
    logo_url,
    expires_at,
    max_uses_per_customer,
    multi_rewards,
    rewards,
  } = body

  const fieldsError = cardFieldsError(body)
  if (fieldsError) return NextResponse.json({ error: fieldsError }, { status: 400 })
  if (!isOptionalTrustedStorageUrl(logo_url) || !isOptionalTrustedStorageUrl(bg_image_url))
    return NextResponse.json({ error: 'Las imágenes deben subirse a Fidelitap' }, { status: 400 })
  if ((name !== undefined && String(name).length > 50) || (benefit_description !== undefined && String(benefit_description).length > 100))
    return NextResponse.json({ error: 'Texto demasiado largo' }, { status: 400 })
  if (color !== undefined && !/^#[0-9A-Fa-f]{6}$/.test(String(color)))
    return NextResponse.json({ error: 'Color inválido' }, { status: 400 })
  if (style !== undefined && !['clean', 'modern', 'luxury', 'editorial', 'minimal'].includes(style))
    return NextResponse.json({ error: 'Estilo inválido' }, { status: 400 })
  if (bg_mode !== undefined && !['light', 'dark'].includes(bg_mode))
    return NextResponse.json({ error: 'bg_mode inválido' }, { status: 400 })
  if (push_notify_threshold !== undefined) {
    const n = Number(push_notify_threshold)
    if (!Number.isInteger(n) || n < 1 || n > 5)
      return NextResponse.json({ error: 'push_notify_threshold debe ser entre 1 y 5' }, { status: 400 })
  }

  // Validate rewards if provided
  if (Array.isArray(rewards)) {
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
  const requestedStamps =
    stamps_required && Number(stamps_required) >= 2 && Number(stamps_required) <= 20
      ? Number(stamps_required)
      : owned.card.stamps_required
  const levelsResult = normalizeLevels(
    requestedStamps,
    Array.isArray(rewards)
      ? rewards.map((r: { stamps_required: unknown; reward_label: unknown; color?: unknown }) => ({
          stamps_required: Number(r.stamps_required),
          reward_label: String(r.reward_label ?? '').trim(),
          color: typeof r.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(r.color) ? r.color : '#00C896',
        }))
      : []
  )
  if ('error' in levelsResult) return NextResponse.json({ error: levelsResult.error }, { status: 400 })

  const existingConfig = (owned.card.design_config as Record<string, Json | undefined>) ?? {}
  const update: LoyaltyCardUpdate = {}

  if (name?.trim()) update.name = name.trim()
  if (requestedStamps !== owned.card.stamps_required || levelsResult.adjusted)
    update.stamps_required = levelsResult.stampsRequired
  if (benefit_description?.trim()) update.benefit_description = benefit_description.trim()
  if (push_notify_threshold !== undefined) update.push_notify_threshold = Number(push_notify_threshold)
  if (logo_url !== undefined) update.logo_url = logo_url
  if (expires_at !== undefined) update.expires_at = expires_at || null
  if (max_uses_per_customer !== undefined)
    update.max_uses_per_customer = max_uses_per_customer ? Number(max_uses_per_customer) : null

  // Merge design_config — only override keys that were explicitly provided
  const designUpdate: Record<string, Json | undefined> = { ...existingConfig }
  if (stamp_icon !== undefined) {
    if (!isValidStampIconValue(stamp_icon)) return NextResponse.json({ error: 'Ícono inválido' }, { status: 400 })
    designUpdate.stamp_icon = stamp_icon as Json
  }
  if (color !== undefined) designUpdate.color = color as Json
  if (style !== undefined) designUpdate.style = style as Json
  if (bg_mode !== undefined) designUpdate.bg_mode = bg_mode as Json
  if (bg_type !== undefined) designUpdate.bg_type = bg_type as Json
  if (bg_value !== undefined) designUpdate.bg_value = bg_value as Json
  if (bg_image_url !== undefined) designUpdate.bg_image_url = bg_image_url as Json
  if (logo_url !== undefined) designUpdate.logo_url = logo_url as Json
  if (font !== undefined) designUpdate.font = font as Json
  if (multi_rewards !== undefined) designUpdate.multi_rewards = multi_rewards as Json
  update.design_config = designUpdate as Json

  const { data, error } = await owned.serviceClient
    .from('loyalty_cards')
    .update(update)
    .eq('id', params.id)
    .select('id, name, stamps_required, benefit_description, push_notify_threshold, is_active, slug, design_config, logo_url, expires_at, max_uses_per_customer')
    .single()

  if (error) {
    console.error('[PATCH /api/mobile/cards/[id]]', error)
    return NextResponse.json({ error: 'Error al actualizar' }, { status: 500 })
  }

  // Upsert rewards: delete-then-insert with best-effort rollback
  let persistedRewards: { id: string; stamps_required: number; reward_label: string; color: string; sort_order: number }[] = []
  if (Array.isArray(rewards)) {
    // Save existing rewards before deleting (for rollback)
    const { data: existingRewards } = await owned.serviceClient
      .from('card_rewards')
      .select('stamps_required, reward_label, color, sort_order')
      .eq('loyalty_card_id', params.id)
      .order('sort_order', { ascending: true })

    const { error: delError } = await owned.serviceClient
      .from('card_rewards')
      .delete()
      .eq('loyalty_card_id', params.id)
    if (delError) {
      console.error('[PATCH /api/mobile/cards/[id]] reward delete', delError)
      return NextResponse.json({ error: 'Error al actualizar premios' }, { status: 500 })
    }

    if (levelsResult.levels.length > 0) {
      const rows = levelsResult.levels.map((r, i) => ({
        loyalty_card_id: params.id,
        stamps_required: r.stamps_required,
        reward_label: r.reward_label,
        color: r.color,
        sort_order: i,
      }))
      const { data: inserted, error: insError } = await owned.serviceClient
        .from('card_rewards')
        .insert(rows)
        .select('id, stamps_required, reward_label, color, sort_order')
      if (insError) {
        console.error('[PATCH /api/mobile/cards/[id]] reward insert', insError)
        // Best-effort rollback: restore previous rewards
        if (existingRewards && existingRewards.length > 0) {
          await owned.serviceClient.from('card_rewards').insert(
            existingRewards.map((r) => ({ ...r, loyalty_card_id: params.id }))
          )
        }
        return NextResponse.json({ error: 'Error al guardar premios' }, { status: 500 })
      }
      persistedRewards = inserted ?? []
    }
  }

  const cfg = data.design_config as Record<string, unknown> | null
  return NextResponse.json({
    ...data,
    stamp_icon: (cfg?.stamp_icon as string) ?? '⭐',
    color: (cfg?.color as string) ?? '#00C896',
    style: (cfg?.style as string) ?? 'clean',
    bg_mode: (cfg?.bg_mode as string) ?? 'light',
    bg_type: (cfg?.bg_type as string) ?? 'solid',
    bg_value: (cfg?.bg_value as string) ?? '#0f172a',
    bg_image_url: (cfg?.bg_image_url as string | null) ?? null,
    font: (cfg?.font as string) ?? 'default',
    multi_rewards: (cfg?.multi_rewards as boolean) ?? false,
    ...(Array.isArray(rewards) ? { rewards: persistedRewards } : {}),
  })
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const owned = await getOwnedCard(user.id, params.id)
  if (!owned) return NextResponse.json({ error: 'Tarjeta no encontrada' }, { status: 404 })

  const { error } = await owned.serviceClient
    .from('loyalty_cards')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', params.id)

  if (error) return NextResponse.json({ error: 'Error al eliminar' }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
