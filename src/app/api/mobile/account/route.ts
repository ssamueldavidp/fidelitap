import { NextRequest, NextResponse } from 'next/server'
import { getMobileUser } from '@/lib/mobile/auth'
import { checkApiRateLimit } from '@/lib/mobile/customer-registration'
import { deleteAccount } from '@/lib/account-deletion'

// Eliminar cuenta desde la app (cliente o dueño). Apple y Google exigen que se pueda hacer
// dentro de la app. El cuerpo debe confirmar explícitamente: { "confirm": "ELIMINAR" }.
export async function DELETE(req: NextRequest) {
  if (!(await checkApiRateLimit(req))) {
    return NextResponse.json({ error: 'Demasiadas solicitudes. Intenta de nuevo en un momento.' }, { status: 429 })
  }

  const user = await getMobileUser(req)
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (body?.confirm !== 'ELIMINAR') {
    return NextResponse.json({ error: 'Confirma escribiendo ELIMINAR' }, { status: 400 })
  }

  const result = await deleteAccount(user.id)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ deleted: true })
}
