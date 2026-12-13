import Link from 'next/link'
import { LEGAL } from '@/lib/legal'

// Página pública que Google Play exige ("URL para solicitar la eliminación de la cuenta")
// y que Apple revisa junto con la opción de borrar la cuenta dentro de la app.
export const metadata = {
  title: 'Eliminar tu cuenta — FideliTap',
  description: 'Cómo eliminar tu cuenta de FideliTap y qué datos se borran.',
}

export default function DeleteAccountPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center py-16 px-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-xl font-black tracking-tight block mb-12">
          fideli<span className="text-[#00C896]">tap</span>
        </Link>

        <h1 className="text-3xl font-black mb-8">Eliminar tu cuenta</h1>

        <div className="flex flex-col gap-8 text-sm text-slate-300 leading-relaxed">
          <section>
            <h2 className="text-lg font-bold text-white mb-2">Desde la app FideliTap</h2>
            <ul className="list-disc list-inside flex flex-col gap-1">
              <li>
                <strong>Clientes:</strong> abre la app → pestaña <em>Perfil</em> → <em>Eliminar mi
                cuenta</em> y confirma.
              </li>
              <li>
                <strong>Negocios:</strong> abre la app → <em>Ajustes</em> → <em>Eliminar cuenta del
                negocio</em> y confirma.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">Desde la web (negocios)</h2>
            <p>
              Inicia sesión en{' '}
              <Link href="/settings" className="text-[#00C896] underline">
                fidelitap.co/settings
              </Link>{' '}
              → pestaña <em>Cuenta</em> → <em>Eliminar cuenta</em>.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">Por correo</h2>
            <p>
              Si no tienes la app o activaste tu tarjeta solo en la web, escríbenos a{' '}
              <a href={`mailto:${LEGAL.contactEmail}`} className="text-[#00C896] underline">
                {LEGAL.contactEmail}
              </a>{' '}
              desde el correo con el que te registraste, con el asunto &quot;Eliminar mi
              cuenta&quot;. Respondemos en un máximo de 15 días hábiles (Ley 1581 de 2012).
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">Qué se borra</h2>
            <ul className="list-disc list-inside flex flex-col gap-1">
              <li>
                <strong>Cliente:</strong> tus datos personales, tus tarjetas, sellos, premios,
                suscripciones a notificaciones y tu acceso. Los pases que tengas en Apple o Google
                Wallet dejan de actualizarse; puedes quitarlos desde tu Wallet.
              </li>
              <li>
                <strong>Negocio:</strong> el negocio, sus tarjetas, las tarjetas y sellos de tus
                clientes en tu negocio, campañas, imágenes y tu acceso. Si tienes una suscripción activa, se cancela en
                MercadoPago para que no se te vuelva a cobrar.
              </li>
              <li>
                El borrado es inmediato y no se puede deshacer. Los comprobantes de tus pagos los
                conserva MercadoPago según sus propias obligaciones legales.
              </li>
            </ul>
          </section>
        </div>

        <div className="border border-slate-800 rounded-xl p-6 text-center mt-12">
          <p className="text-xs text-slate-600">© 2026 FideliTap · fidelitap.co</p>
        </div>
      </div>
    </div>
  )
}
