'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { claimRewardAction } from '@/app/(dashboard)/scanner/actions'

/**
 * "¿Ya entregaste el premio?" — marca el premio como entregado. Si la tarjeta se renueva,
 * vuelve a 0 sellos; si la tienda puso un límite y ya se alcanzó, queda cerrada.
 */
export function ClaimRewardButton({ customerCardId, customerName }: { customerCardId: string; customerName: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  function onClick() {
    if (!window.confirm(`¿Ya le entregaste el premio a ${customerName}?`)) return
    setMsg(null)
    startTransition(async () => {
      const res = await claimRewardAction(customerCardId)
      if ('error' in res) {
        setMsg({ ok: false, text: res.error })
        return
      }
      setMsg({
        ok: true,
        text: res.renewed ? 'Premio entregado. La tarjeta empezó de nuevo.' : 'Premio entregado. Esta tarjeta ya no se renueva.',
      })
      router.refresh()
    })
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-amber-950 hover:bg-amber-300 disabled:opacity-60"
      >
        {pending ? 'Guardando…' : 'Entregar premio'}
      </button>
      {msg && <span className={`text-xs ${msg.ok ? 'text-primary' : 'text-destructive'}`}>{msg.text}</span>}
    </span>
  )
}
