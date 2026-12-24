// Reembolso manual del pago anual, para cuando un negocio lo pide a soporte.
// Usa la misma lógica probada del botón (src/lib/subscriptions/refund.ts, pnpm test:refund):
// revisa el plazo de 5 días hábiles, cancela la renovación en MercadoPago, devuelve el último
// cobro anual y pasa la cuenta a Gratis.
//
//   pnpm refund:annual correo@negocio.com            → solo revisa (no cambia nada)
//   pnpm refund:annual correo@negocio.com --confirmar → hace el reembolso
//   … --escribio=2027-01-04   → evalúa el plazo con la fecha en que escribió a soporte
//                                (los términos cuentan esa fecha, no el día en que se procesa)
//
// Contra producción: correr con las variables de producción (NEXT_PUBLIC_SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY, MP_ACCESS_TOKEN), p. ej. desde un archivo .env.production.local:
//   node --env-file=.env.production.local --import tsx scripts/refund-annual.ts correo --confirmar
// Guía completa: docs/reembolso-anual.md
import { createClient } from '@supabase/supabase-js'
import { MercadoPagoConfig, PreApproval, PaymentRefund } from 'mercadopago'
import type { Database } from '../src/types/database'
import { checkAnnualRefund, requestAnnualRefund } from '../src/lib/subscriptions/refund'

const args = process.argv.slice(2)
const email = args.find((a) => !a.startsWith('--'))
const flag = args.includes('--confirmar') ? '--confirmar' : undefined
const escribio = args.find((a) => a.startsWith('--escribio='))?.split('=')[1]
// Fecha en que escribió: se toma el mediodía de ese día en Colombia.
const requestedAt = escribio ? new Date(`${escribio}T12:00:00-05:00`) : undefined
if (requestedAt && Number.isNaN(requestedAt.getTime())) {
  console.error('--escribio debe ser una fecha AAAA-MM-DD')
  process.exit(1)
}
if (!email) {
  console.error('Uso: pnpm refund:annual correo@negocio.com [--confirmar] [--escribio=AAAA-MM-DD]')
  process.exit(1)
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const db = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const mp = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN ?? '' })
const cop = (n: number) => `$${n.toLocaleString('es-CO')}`
const fecha = (d: Date) => d.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' })

async function main() {
  console.log(`Base: ${url}  ·  MercadoPago: ${process.env.MP_ACCESS_TOKEN?.startsWith('TEST-') ? 'PRUEBA' : 'REAL'}`)
  const { data: biz } = await db.from('businesses').select('id, name, plan, email').ilike('email', email!).maybeSingle()
  if (!biz) throw new Error(`No hay un negocio con el correo ${email}`)
  console.log(`Negocio: ${biz.name} (${biz.email}) · plan ${biz.plan}`)

  if (requestedAt) console.log(`Fecha en que escribió: ${escribio}`)
  const check = await checkAnnualRefund(db, biz.id, requestedAt)
  if (!check.eligible) {
    console.log(`✗ No aplica: ${check.reason}${check.deadline ? ` (plazo hasta ${fecha(check.deadline)})` : ''}`)
    process.exit(2)
  }
  console.log(`✓ Aplica: reembolso de ${cop(check.amount)} (plan ${check.plan}), plazo hasta ${fecha(check.deadline)}`)

  if (flag !== '--confirmar') {
    console.log('Solo revisión. Para hacerlo, repite el comando con --confirmar')
    return
  }
  const res = await requestAnnualRefund(db, biz.id, {
    requestedAt,
    cancelSubscription: async (id) => { await new PreApproval(mp).update({ id, body: { status: 'cancelled' } }) },
    refundPayment: async (id) => {
      await new PaymentRefund(mp).create({ payment_id: id, requestOptions: { idempotencyKey: `fidelitap-refund-${id}` } })
    },
  })
  if (!res.ok) {
    console.log(`✗ ${res.error}`)
    process.exit(3)
  }
  console.log(`✓ Listo: devueltos ${cop(res.amount)}. Renovación cancelada y cuenta en plan Gratis.`)
}

main().catch((e) => { console.error('✗', e.message ?? e); process.exit(1) })
