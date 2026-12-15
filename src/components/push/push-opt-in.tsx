// Web Push (VAPID) opt-in for the public /c/[slug] activation flow.
// The Flutter app (mobile/) uses its own native FCM push, unrelated to this.
'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff } from '@/components/ui/icons'

interface PushOptInProps {
  customerCardId: string
  walletAuthToken: string
}

type Status = 'idle' | 'loading' | 'enabled' | 'denied' | 'unsupported' | 'error'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i)
  return outputArray
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function PushOptIn({ customerCardId, walletAuthToken }: PushOptInProps) {
  const [status, setStatus] = useState<Status>('idle')

  useEffect(() => {
    if (typeof window !== 'undefined' && localStorage.getItem('push_prompt_dismissed') === 'true') {
      setStatus('denied')
    }
  }, [])

  async function handleEnable() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported')
      return
    }
    setStatus('loading')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setStatus('denied')
        localStorage.setItem('push_prompt_dismissed', 'true')
        return
      }

      const registration = await navigator.serviceWorker.register('/sw.js')
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
      })

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerCardId,
          walletAuthToken,
          subscription: {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: arrayBufferToBase64Url(subscription.getKey('p256dh')),
              auth: arrayBufferToBase64Url(subscription.getKey('auth')),
            },
          },
        }),
      })

      if (!res.ok) throw new Error('subscribe failed')
      setStatus('enabled')
    } catch (err) {
      console.error('[push] opt-in failed', err)
      setStatus('error')
    }
  }

  function handleDismiss() {
    localStorage.setItem('push_prompt_dismissed', 'true')
    setStatus('denied')
  }

  if (status === 'enabled') {
    return (
      <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-4 py-3 text-sm text-primary">
        <Bell size={14} />
        Notificaciones activadas
      </div>
    )
  }

  if (status === 'denied') {
    return (
      <p className="flex items-center gap-2 text-[11px] text-muted-foreground px-1">
        <BellOff size={12} />
        Notificaciones desactivadas — puedes activarlas luego desde el navegador.
      </p>
    )
  }

  if (status === 'unsupported') {
    return (
      <p className="flex items-center gap-2 text-[11px] text-muted-foreground px-1">
        <BellOff size={12} />
        Tu navegador no admite notificaciones push.
      </p>
    )
  }

  if (status === 'error') {
    return (
      <p className="flex items-center gap-2 text-[11px] text-destructive px-1">
        <BellOff size={12} />
        No se pudieron activar las notificaciones. Intenta de nuevo más tarde.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2 bg-card border border-border rounded-xl px-4 py-3.5">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Bell size={14} className="text-primary" />
        Recibe un aviso cuando estés cerca de tu premio
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Te avisamos solo cuando te falte poco para completar tus sellos, o si el negocio tiene una promo. Nada más.
      </p>
      <div className="flex gap-2 mt-1">
        <button
          type="button"
          onClick={handleEnable}
          disabled={status === 'loading'}
          className="flex-1 bg-primary text-primary-foreground font-semibold text-xs rounded-lg py-2 hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {status === 'loading' ? 'Activando...' : 'Activar'}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="flex items-center gap-1 px-3 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <BellOff size={12} />
          No, gracias
        </button>
      </div>
    </div>
  )
}
