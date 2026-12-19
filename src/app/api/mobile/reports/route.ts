import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { getBusinessReport, parsePeriod, PLAN_LABEL, PLAN_REPORT_FEATURES, redactReport, reportAccess } from '@/lib/dashboard/report'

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

  // Lo que el plan no incluye no se manda; la app muestra el candado con el plan que lo abre.
  return NextResponse.json(
    {
      report: redactReport(report, access),
      plan: access.plan,
      plan_label: access.planLabel,
      periods: access.periods,
      sections: access.sections,
      can_export: access.canExport,
      unlocks: {
        periods: Object.fromEntries(Object.entries(access.unlocks.periods).map(([d, p]) => [d, PLAN_LABEL[p]])),
        sections: Object.fromEntries(Object.entries(access.unlocks.sections).map(([k, p]) => [k, PLAN_LABEL[p]])),
        export: PLAN_LABEL[access.unlocks.export],
      },
      plan_table: PLAN_REPORT_FEATURES,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
