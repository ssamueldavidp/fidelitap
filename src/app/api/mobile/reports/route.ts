import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getBusinessReport, parsePeriod, reportAccess } from '@/lib/dashboard/report'

export const dynamic = 'force-dynamic'

// Reporte del negocio para la app del dueño: los mismos agregados que /reports en la web
// (sin datos personales de clientes). El negocio sale del usuario autenticado, nunca del cliente.
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const service = createServiceClient()
  const { data: business } = await service
    .from('businesses')
    .select('id, plan')
    .eq('owner_id', user.id)
    .maybeSingle()
  if (!business) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 })

  const access = reportAccess(business.plan)
  const days = parsePeriod(req.nextUrl.searchParams.get('days') ?? undefined, business.plan)
  const report = await getBusinessReport(business.id, days)
  if (!report) return NextResponse.json({ error: 'No se pudo generar el reporte' }, { status: 500 })

  return NextResponse.json(
    { report, periods: access.periods, can_export: access.canExport },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
