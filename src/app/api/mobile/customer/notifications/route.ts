// GET/PUT /api/mobile/customer/notifications
// Preferencias de avisos del cliente: promociones, sellos y premios, y cercanía.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { apiRateLimit, rateLimited } from '@/lib/rate-limit'

const COLUMNS = 'notify_promotions, notify_reminders, notify_proximity'

type Prefs = { notify_promotions: boolean; notify_reminders: boolean; notify_proximity: boolean }

const bodySchema = z
  .object({
    promotions: z.boolean().optional(),
    reminders: z.boolean().optional(),
    proximity: z.boolean().optional(),
  })
  .strict()

function toJson(p: Prefs) {
  return { promotions: p.notify_promotions, reminders: p.notify_reminders, proximity: p.notify_proximity }
}

export async function GET(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const db = createServiceClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (db.from('customers') as any)
    .select(COLUMNS)
    .eq('auth_user_id', user.id)
    .maybeSingle() as { data: Prefs | null }

  if (!data) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 })
  return NextResponse.json(toJson(data))
}

export async function PUT(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const limited = await rateLimited(apiRateLimit, `notif:${user.id}`)
  if (limited) return limited

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })

  const update: Partial<Prefs> = {}
  if (parsed.data.promotions !== undefined) update.notify_promotions = parsed.data.promotions
  if (parsed.data.reminders !== undefined) update.notify_reminders = parsed.data.reminders
  if (parsed.data.proximity !== undefined) update.notify_proximity = parsed.data.proximity
  if (Object.keys(update).length === 0) return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 })

  const db = createServiceClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (db.from('customers') as any)
    .update(update)
    .eq('auth_user_id', user.id)
    .select(COLUMNS)
    .maybeSingle() as { data: Prefs | null; error: unknown }

  if (error) return NextResponse.json({ error: 'No se pudo guardar' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 })
  return NextResponse.json(toJson(data))
}

// La app usa PATCH para actualizaciones parciales.
export const PATCH = PUT
