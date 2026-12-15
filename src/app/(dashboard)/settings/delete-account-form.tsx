'use client'

import { useState } from 'react'
import { useFormState, useFormStatus } from 'react-dom'
import { AlertCircle, Loader2, Trash2 } from '@/components/ui/icons'
import { deleteAccountAction } from './delete-account-actions'

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="flex items-center justify-center gap-2 bg-red-600 text-white font-bold rounded-xl py-2.5 px-4 text-sm hover:bg-red-700 disabled:opacity-50 transition-colors"
    >
      {pending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
      {pending ? 'Eliminando...' : 'Eliminar cuenta para siempre'}
    </button>
  )
}

export function DeleteAccountForm() {
  const [state, formAction] = useFormState(deleteAccountAction, {})
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-semibold text-red-600 hover:underline"
      >
        Eliminar cuenta…
      </button>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Se borran tu negocio, tus tarjetas, las tarjetas y sellos de tus clientes, tus campañas e
        imágenes. Si tienes una suscripción activa, la cancelamos en MercadoPago. No se puede
        deshacer.
      </p>
      <label className="text-sm text-foreground">
        Escribe <strong>ELIMINAR</strong> para confirmar
        <input
          name="confirm"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="off"
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
        />
      </label>
      {state.error && (
        <p className="flex items-center gap-1.5 text-sm text-red-600">
          <AlertCircle size={14} /> {state.error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <SubmitButton disabled={confirm.trim() !== 'ELIMINAR'} />
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted-foreground hover:underline">
          Cancelar
        </button>
      </div>
    </form>
  )
}
