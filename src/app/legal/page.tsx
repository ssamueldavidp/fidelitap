import Link from 'next/link'
import { LEGAL, LEGAL_DOCS } from '@/lib/legal'

export const metadata = {
  title: 'Documentos legales — FideliTap',
  description: 'Política de tratamiento de datos, aviso de privacidad, términos, cookies y más.',
}

export default function LegalIndexPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center py-16 px-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-xl font-black tracking-tight block mb-12">
          fideli<span className="text-[#00C896]">tap</span>
        </Link>
        <h1 className="text-3xl font-black mb-2">Documentos legales</h1>
        <p className="text-slate-500 text-sm mb-10">
          Todo lo que necesitas saber sobre cómo usamos y protegemos tus datos. Última actualización:{' '}
          {LEGAL.lastUpdated}.
        </p>
        <ul className="flex flex-col gap-3">
          {LEGAL_DOCS.map((doc) => (
            <li key={doc.href}>
              <Link
                href={doc.href}
                className="block rounded-xl border border-slate-800 p-5 hover:border-[#00C896] transition-colors"
              >
                <p className="font-bold text-white">{doc.title}</p>
                <p className="text-sm text-slate-400 mt-1">{doc.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-400 mt-10">
          ¿Dudas o solicitudes sobre tus datos? Escríbenos a {LEGAL.contactEmail}.
        </p>
      </div>
    </div>
  )
}
