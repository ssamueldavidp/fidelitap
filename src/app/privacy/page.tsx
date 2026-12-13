import Link from 'next/link'
import { LEGAL } from '@/lib/legal'

export const metadata = {
  title: 'Política de tratamiento de datos — FideliTap',
  description: 'Política de tratamiento de datos personales de FideliTap, conforme a la Ley 1581 de 2012.',
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center py-16 px-6">
      <div className="w-full max-w-2xl">
        <Link href="/" className="text-xl font-black tracking-tight block mb-12">
          fideli<span className="text-[#00C896]">tap</span>
        </Link>

        <h1 className="text-3xl font-black mb-2">Política de tratamiento de datos personales</h1>
        <p className="text-slate-500 text-sm mb-10">
          Última actualización: {LEGAL.lastUpdated}. Este documento es un borrador inicial y debe ser revisado
          por un asesor legal antes de considerarse definitivo o vinculante.
        </p>

        <div className="flex flex-col gap-8 text-sm text-slate-300 leading-relaxed">
          <section>
            <h2 className="text-lg font-bold text-white mb-2">1. Responsable del tratamiento</h2>
            <p>
              {LEGAL.razonSocial}, identificado con NIT {LEGAL.nit}, es responsable del
              tratamiento de los datos personales recolectados a través de la plataforma FideliTap.
              Canal de contacto: {LEGAL.contactEmail}.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">2. Datos que recolectamos</h2>
            <ul className="list-disc list-inside flex flex-col gap-1">
              <li>
                <strong>Clientes:</strong> nombre, correo electrónico y, opcionalmente, teléfono,
                fecha de nacimiento, género y ciudad. Registramos el historial de sellos y canjes
                de cada tarjeta.
              </li>
              <li>
                <strong>Negocios:</strong> nombre del negocio, correo y datos de acceso del dueño,
                logo, imágenes, categoría, ubicación del negocio (si la configura) y el estado de su
                suscripción. No almacenamos datos de tarjetas de pago: los procesa MercadoPago.
              </li>
              <li>
                <strong>App móvil:</strong> identificador del dispositivo para notificaciones push;
                la cámara solo se usa para escanear códigos QR y las fotos solo para subir imágenes
                del negocio. Si activas los avisos de proximidad, la app usa tu ubicación (también
                en segundo plano) para detectar cuándo estás cerca de un negocio donde tienes una
                tarjeta. Esa ubicación se procesa en tu dispositivo y no guardamos tu historial de
                ubicaciones.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">3. Finalidad del tratamiento</h2>
            <ul className="list-disc list-inside flex flex-col gap-1">
              <li>Activar y administrar tu tarjeta de fidelización digital.</li>
              <li>Registrar tus sellos y notificarte sobre tu progreso y premios.</li>
              <li>Enviarte el pase a Apple Wallet / Google Wallet y mantenerlo actualizado.</li>
              <li>Permitir a los negocios administrar sus tarjetas, clientes y suscripción.</li>
              <li>Prevenir fraude y abuso (verificación de correo, límites de uso, anti-bots).</li>
              <li>
                Si lo autorizaste expresamente, enviarte comunicaciones y promociones del negocio
                por correo electrónico o notificaciones push.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">4. Encargados y transferencia internacional</h2>
            <p>
              Para prestar el servicio usamos proveedores que tratan datos por cuenta nuestra y
              cuyos servidores pueden estar fuera de Colombia: Supabase (base de datos y
              autenticación), Vercel (hosting), Resend (correos), Google Firebase (notificaciones
              push), Apple y Google (pases de Wallet), MercadoPago (cobros), Upstash (límites de
              uso) y Cloudflare (protección anti-bots). Al aceptar esta política autorizas esa
              transferencia, que se hace con las garantías exigidas por la Ley 1581 de 2012.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">5. Derechos del titular</h2>
            <p>
              Conforme a la Ley 1581 de 2012 y sus decretos reglamentarios, tienes derecho a
              conocer, actualizar, rectificar y suprimir tus datos personales, así como a revocar
              el consentimiento otorgado. Para ejercer estos derechos, escríbenos a 
              {LEGAL.contactEmail} indicando tu nombre y el negocio donde activaste tu tarjeta.
            </p>
            <p className="mt-2">
              Puedes eliminar tu cuenta y tus datos en cualquier momento desde la app (Perfil o
              Ajustes → Eliminar cuenta) o siguiendo los pasos de 
              <Link href="/eliminar-cuenta" className="text-[#00C896] underline">
                fidelitap.co/eliminar-cuenta
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">6. Seguridad de la información</h2>
            <p>
              Tus datos se almacenan en infraestructura con controles de acceso y cifrado en
              tránsito. No vendemos tus datos ni los compartimos con terceros distintos al negocio
              con el que activaste tu tarjeta y a los encargados indicados arriba, salvo
              obligación legal.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white mb-2">7. Vigencia</h2>
            <p>
              Esta política rige a partir de su publicación y permanecerá vigente mientras se
              preste el servicio. Conservaremos tus datos mientras tu tarjeta o tu cuenta estén
              activas, o mientras sea necesario para las finalidades aquí descritas o por una
              obligación legal.
            </p>
          </section>
        </div>

        <div className="border border-slate-800 rounded-xl p-6 text-center mt-12">
          <p className="text-xs text-slate-600">© 2026 FideliTap · fidelitap.co</p>
        </div>
      </div>
    </div>
  )
}
