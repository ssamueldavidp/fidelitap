'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { deleteAccount } from '@/lib/account-deletion'
import { billingRateLimit } from '@/lib/rate-limit'

export async function deleteAccountAction(
  _prev: { error?: string },
  formData: FormData
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  if (String(formData.get('confirm') ?? '').trim() !== 'ELIMINAR') {
    return { error: 'Escribe ELIMINAR para confirmar.' }
  }

  const { success } = await billingRateLimit.limit(`delete:${user.id}`)
  if (!success) return { error: 'Demasiados intentos. Espera unos minutos.' }

  const result = await deleteAccount(user.id)
  if (!result.ok) return { error: result.error }

  await supabase.auth.signOut()
  redirect('/?cuenta=eliminada')
}
