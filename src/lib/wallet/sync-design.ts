import 'server-only'
// Cuando el negocio edita una tarjeta, los pases que sus clientes ya guardaron en Apple Wallet y
// Google Wallet deben mostrar el diseño nuevo (color, fondo, ícono, logo). Igual que las
// actualizaciones por sello, es una función de los planes pagos.
import { createServiceClient } from '@/lib/supabase/service'
import { sendApnsPush } from '@/lib/wallet/apns'
import { syncGoogleWalletCardDesign } from '@/lib/wallet/google'

export async function syncWalletCardDesign(loyaltyCardId: string): Promise<void> {
  try {
    const supabase = createServiceClient()
    const { data: card } = await supabase
      .from('loyalty_cards')
      .select('id, businesses(plan)')
      .eq('id', loyaltyCardId)
      .is('deleted_at', null)
      .maybeSingle()
    const plan = (card?.businesses as unknown as { plan: string } | null)?.plan
    if (!card || plan === 'free') return

    const apple = async () => {
      // Apple vuelve a pedir el pase solo si cambió updated_at y le llega un push.
      const { data: passes } = await supabase
        .from('customer_cards')
        .update({ updated_at: new Date().toISOString() })
        .eq('loyalty_card_id', loyaltyCardId)
        .not('wallet_pass_serial', 'is', null)
        .select('wallet_pass_serial')
      const serials = (passes ?? []).map((p) => p.wallet_pass_serial).filter((s): s is string => !!s)
      if (serials.length === 0) return
      const { data: regs } = await supabase
        .from('device_registrations')
        .select('push_token')
        .in('serial_number', serials)
      const tokens = Array.from(new Set((regs ?? []).map((r) => r.push_token)))
      if (tokens.length > 0) await sendApnsPush(tokens)
    }

    // Con tope de tiempo: en Vercel lo que queda suelto tras responder se corta.
    await Promise.race([
      Promise.allSettled([apple(), syncGoogleWalletCardDesign(loyaltyCardId)]),
      new Promise((r) => setTimeout(r, 12_000)),
    ])
  } catch (err) {
    console.error('[wallet] design sync error', err)
  }
}
