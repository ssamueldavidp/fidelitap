'use client'

import { useEffect } from 'react'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-black">Algo salió mal</h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm">
        Tuvimos un problema cargando esta página. Intenta de nuevo; si sigue pasando, escríbenos.
      </p>
      {error.digest && <p className="mt-2 text-xs text-muted-foreground">Código: {error.digest}</p>}
      <div className="mt-8 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-black hover:bg-primary/90"
        >
          Reintentar
        </button>
        <a href="/" className="rounded-xl border border-border px-5 py-2.5 text-sm font-semibold hover:bg-muted">
          Ir al inicio
        </a>
      </div>
    </main>
  )
}
