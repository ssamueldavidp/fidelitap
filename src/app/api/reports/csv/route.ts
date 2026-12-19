import { NextRequest, NextResponse } from 'next/server'
import { getBusinessReport, getOwnBusiness, parsePeriod, PLAN_LABEL, redactReport, reportAccess, reportToCsv } from '@/lib/dashboard/report'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const business = await getOwnBusiness()
  if (!business) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  const access = reportAccess(business.plan)
  if (!access.canExport) {
    return NextResponse.json(
      { error: `Exportar reportes está disponible desde el plan ${PLAN_LABEL[access.unlocks.export]}` },
      { status: 403 }
    )
  }

  const days = parsePeriod(req.nextUrl.searchParams.get('days') ?? undefined, business.plan)
  const report = await getBusinessReport(business.id, days)
  if (!report) return NextResponse.json({ error: 'No se pudo generar el reporte' }, { status: 500 })

  const date = new Date().toISOString().slice(0, 10)
  return new NextResponse(reportToCsv(redactReport(report, access), business.name), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="fidelitap-reporte-${days}d-${date}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
