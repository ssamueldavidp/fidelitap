import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
      <p className="text-6xl font-black text-primary">404</p>
      <h1 className="mt-4 text-2xl font-black">Esta página no existe</h1>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm">
        Puede que el enlace esté mal escrito o que la tarjeta ya no esté disponible.
      </p>
      <Link href="/" className="mt-8 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-black hover:bg-primary/90">
        Ir al inicio
      </Link>
    </main>
  )
}
