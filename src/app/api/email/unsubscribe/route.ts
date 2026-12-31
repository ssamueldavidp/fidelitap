import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyUnsubscribe } from '@/lib/email/unsubscribe'

export const dynamic = 'force-dynamic'

// Baja de los avisos por correo de un cliente.
// - POST: baja en un clic (RFC 8058) que hacen Gmail/Outlook desde el botón "Anular suscripción",
//   y el botón de la página de abajo.
// - GET: solo muestra la página con el botón (los antivirus de correo abren los enlaces solos y no
//   deben dar de baja a nadie).

function page(body: string, status = 200) {
  return new NextResponse(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Avisos por correo · FideliTap</title><meta name="robots" content="noindex"></head><body style="font-family:system-ui,-apple-system,sans-serif;background:#F4F6FA;color:#12161C;margin:0;padding:48px 16px"><main style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;text-align:center">${body}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  )
}

const INVALID = page('<h1 style="font-size:20px">Enlace no válido</h1><p>Puedes apagar los avisos desde la app, en Perfil.</p>', 400)

async function unsubscribe(customerId: string): Promise<boolean> {
  const { error } = await createServiceClient().from('customers').update({ notify_reminders: false }).eq('id', customerId)
  return !error
}

export async function GET(req: NextRequest) {
  const c = req.nextUrl.searchParams.get('c')
  const s = req.nextUrl.searchParams.get('s')
  if (!verifyUnsubscribe(c, s)) return INVALID
  const action = `/api/email/unsubscribe?c=${encodeURIComponent(c!)}&s=${encodeURIComponent(s!)}`
  return page(
    `<h1 style="font-size:20px">¿Dejar de recibir avisos por correo?</h1><p style="color:#5B6676">Ya no te escribiremos cuando te falte un sello para tu premio. Tus tarjetas y sellos no cambian.</p><form method="post" action="${action}"><button style="background:#087A47;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-size:15px;font-weight:700;cursor:pointer">Dejar de recibirlos</button></form>`,
  )
}

export async function POST(req: NextRequest) {
  const c = req.nextUrl.searchParams.get('c')
  const s = req.nextUrl.searchParams.get('s')
  if (!verifyUnsubscribe(c, s)) return INVALID
  if (!(await unsubscribe(c!))) {
    return page('<h1 style="font-size:20px">No pudimos guardar el cambio</h1><p>Inténtalo de nuevo en un momento.</p>', 500)
  }
  return page('<h1 style="font-size:20px">Listo</h1><p style="color:#5B6676">Ya no recibirás estos avisos por correo. Puedes volver a activarlos desde la app, en Perfil.</p>')
}
