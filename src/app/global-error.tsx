'use client'

// Último recurso si falla el layout raíz: no puede depender de estilos ni del tema.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: 'system-ui, sans-serif', display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', textAlign: 'center', margin: 0 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Algo salió mal</h1>
          <p style={{ color: '#64748b', fontSize: 14 }}>Intenta de nuevo en un momento.</p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 16, padding: '10px 20px', borderRadius: 12, border: 0, background: '#00C896', fontWeight: 700, cursor: 'pointer' }}
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  )
}
