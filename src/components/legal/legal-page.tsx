import Link from 'next/link'
import type { ReactNode } from 'react'
import { LEGAL, LEGAL_DOCS } from '@/lib/legal'

/** Marco común de las páginas legales: logo, título, fecha, aviso de borrador y enlaces a los demás documentos. */
export function LegalPage({
  title,
  current,
  children,
  draftNotice = true,
}: {
  title: string
  current: string
  children: ReactNode
  draftNotice?: boolean
}) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center py-16 px-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-xl font-black tracking-tight block mb-12">
          fideli<span className="text-[#00C896]">tap</span>
        </Link>

        <h1 className="text-3xl font-black mb-2">{title}</h1>
        <p className="text-slate-500 text-sm mb-10">
          Última actualización: {LEGAL.lastUpdated}.
          {draftNotice &&
            ' Este documento es un borrador y debe ser revisado por un asesor legal antes de considerarse definitivo.'}
        </p>

        <div className="legal-body flex flex-col gap-8 text-sm text-slate-300 leading-relaxed">{children}</div>

        <nav aria-label="Documentos legales" className="border-t border-slate-800 mt-12 pt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">Documentos legales</p>
          <ul className="flex flex-col gap-2 text-sm">
            {LEGAL_DOCS.map((doc) => (
              <li key={doc.href}>
                {doc.href === current ? (
                  <span className="text-white font-semibold">{doc.title}</span>
                ) : (
                  <Link href={doc.href} className="text-[#00C896] hover:underline underline-offset-2">
                    {doc.title}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="border border-slate-800 rounded-xl p-6 text-center mt-8">
          <p className="text-xs text-slate-600">© 2026 FideliTap · fidelitap.co</p>
        </div>
      </div>
    </div>
  )
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8">
      <h2 className="text-lg font-bold text-white mb-2">{title}</h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

export function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-disc pl-5 flex flex-col gap-1.5">{children}</ul>
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-[#00C896] underline underline-offset-2">
      {children}
    </Link>
  )
}

/** Bloque con los datos del responsable, reutilizado en varias páginas. */
export function ResponsableBlock() {
  return (
    <Bullets>
      <li>
        <strong>Responsable:</strong> {LEGAL.razonSocial}, NIT {LEGAL.nit}.
      </li>
      <li>
        <strong>Domicilio y dirección:</strong> {LEGAL.direccion}, {LEGAL.ciudad}.
      </li>
      <li>
        <strong>Correo:</strong> {LEGAL.contactEmail}
        {LEGAL.telefono ? ` · Teléfono: ${LEGAL.telefono}` : ''}.
      </li>
      <li>
        <strong>Sitio web:</strong> fidelitap.co
      </li>
    </Bullets>
  )
}
