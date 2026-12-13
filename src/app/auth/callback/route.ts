import { createClient } from '@/lib/supabase/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

// Tipos de enlace por correo que aceptamos vía token_hash.
const OTP_TYPES: EmailOtpType[] = ['recovery', 'invite', 'signup', 'email', 'email_change', 'magiclink']

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = searchParams.get('next') ?? '/dashboard'

  // Redirigir solo a rutas internas — nunca a URLs externas (bloquea // también)
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'

  const supabase = await createClient()

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    // Enlaces de las plantillas de correo de Supabase ({{ .TokenHash }}): funcionan
    // aunque el correo se abra en otro navegador o dispositivo, a diferencia de PKCE,
    // que exige la cookie code_verifier del navegador donde se pidió el enlace.
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (error) {
      const fallback = type === 'recovery' || type === 'invite' ? '/forgot-password?expired=1' : '/login'
      return NextResponse.redirect(`${origin}${fallback}`)
    }
    // Invitación o recuperación: el usuario debe elegir contraseña.
    const dest = type === 'recovery' || type === 'invite' ? '/reset-password' : safeNext
    return NextResponse.redirect(`${origin}${dest}`)
  }

  if (code) {
    await supabase.auth.exchangeCodeForSession(code)
  }

  return NextResponse.redirect(`${origin}${safeNext}`)
}
