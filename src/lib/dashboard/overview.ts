import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000 // Colombia no usa horario de verano
const DAY_MS = 24 * 60 * 60 * 1000
const WEEKDAYS = ['D', 'L', 'M', 'X', 'J', 'V', 'S']

/** Clave YYYY-MM-DD del día en hora de Colombia. */
function bogotaDayKey(date: Date): string {
  return new Date(date.getTime() + BOGOTA_OFFSET_MS).toISOString().slice(0, 10)
}

export interface DayBar {
  key: string
  label: string
  count: number
  isToday: boolean
}

export interface ActivityItem {
  id: string
  who: string
  kind: 'stamp' | 'reward'
  at: string
}

export interface DashboardOverview {
  days: DayBar[]
  stampsToday: number
  stampsYesterday: number
  weekTotal: number
  rewardsThisMonth: number
  activity: ActivityItem[]
  hasAnyStamp: boolean
}

export async function getDashboardOverview(businessId: string): Promise<DashboardOverview> {
  const service = createServiceClient()
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
  // Un conteo por día en la base: traer los sellos de la semana se quedaba en 1.000 filas.
  const weekKeys = Array.from({ length: 7 }, (_, i) => bogotaDayKey(new Date(now.getTime() - (6 - i) * DAY_MS)))
  const countDay = async (key: string) => {
    const start = new Date(`${key}T00:00:00-05:00`)
    const { count } = await service
      .from('stamp_events')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('type', 'stamp')
      .gte('created_at', start.toISOString())
      .lt('created_at', new Date(start.getTime() + DAY_MS).toISOString())
    return count ?? 0
  }

  const [dayCounts, monthRewardsRes, recentRes, anyRes] = await Promise.all([
    Promise.all(weekKeys.map(countDay)),
    service
      .from('stamp_events')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('type', 'reward_claimed')
      .gte('created_at', monthStart),
    service
      .from('stamp_events')
      .select('id, type, created_at, customer_cards(customers(name))')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(5),
    service
      .from('stamp_events')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId),
  ])

  const days: DayBar[] = weekKeys.map((key, i) => ({
    key,
    label: WEEKDAYS[new Date(`${key}T00:00:00Z`).getUTCDay()],
    count: dayCounts[i],
    isToday: i === weekKeys.length - 1,
  }))

  const activity: ActivityItem[] = (recentRes.data ?? []).map((row) => {
    const cc = row.customer_cards as unknown as { customers: { name: string } | null } | null
    return {
      id: row.id,
      who: cc?.customers?.name ?? 'Cliente',
      kind: row.type === 'reward_claimed' ? 'reward' : 'stamp',
      at: row.created_at,
    }
  })

  return {
    days,
    stampsToday: days[days.length - 1].count,
    stampsYesterday: days[days.length - 2].count,
    weekTotal: days.reduce((sum, d) => sum + d.count, 0),
    rewardsThisMonth: monthRewardsRes.count ?? 0,
    activity,
    hasAnyStamp: (anyRes.count ?? 0) > 0,
  }
}

/** "hace 2 min", "hace 3 h", "hace 2 d" */
export function timeAgo(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000))
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins} min`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `hace ${hours} h`
  return `hace ${Math.round(hours / 24)} d`
}
