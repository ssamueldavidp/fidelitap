import { LEGAL } from '@/lib/legal'
import { A, Bullets, LegalPage, Section } from '@/components/legal/legal-page'

export const metadata = {
  title: 'Política de cookies — FideliTap',
  description: 'Qué cookies y almacenamiento local usa FideliTap y para qué.',
}

export default function CookiesPage() {
  return (
    <LegalPage title="Política de cookies" current="/cookies">
      <p>
        Una cookie es un archivo pequeño que el sitio guarda en tu navegador. FideliTap solo usa las
        cookies y el almacenamiento local necesarios para que el servicio funcione y sea seguro. No usamos
        cookies de publicidad ni de seguimiento entre sitios, y no vendemos información de navegación.
      </p>

      <Section title="1. Cookies que usamos">
        <Bullets>
          <li>
            <strong>Sesión (necesarias):</strong> mantienen iniciada la sesión del negocio en el panel web.
            Son <em>HttpOnly</em> (el código de la página no puede leerlas), seguras y de primera parte, y
            se borran al cerrar sesión o cuando vencen.
          </li>
          <li>
            <strong>Seguridad (necesarias):</strong> Cloudflare Turnstile puede usar cookies o datos
            técnicos para distinguir personas de bots en el registro y al enviar códigos por correo.
          </li>
          <li>
            <strong>Pagos:</strong> cuando pasas al checkout de Mercado Pago, ese sitio usa sus propias
            cookies, según su política de privacidad.
          </li>
        </Bullets>
      </Section>

      <Section title="2. Almacenamiento local">
        <p>
          Guardamos en tu navegador si ya respondiste la invitación a recibir notificaciones, para no
          volver a preguntarte. Si aceptas notificaciones, el navegador guarda una suscripción push que
          puedes revocar en cualquier momento desde sus ajustes.
        </p>
      </Section>

      <Section title="3. App móvil">
        <p>
          La app no usa cookies. Guarda en tu teléfono tu sesión, tu rol (cliente o negocio) y tus
          preferencias. Esos datos se borran al cerrar sesión, al eliminar tu cuenta o al desinstalar la app.
        </p>
      </Section>

      <Section title="4. Cómo controlarlas">
        <p>
          Puedes borrar o bloquear las cookies desde la configuración de tu navegador. Si bloqueas las
          cookies necesarias, no podrás iniciar sesión en el panel web.
        </p>
      </Section>

      <Section title="5. Más información">
        <p>
          El tratamiento de datos se rige por la{' '}
          <A href="/privacy">política de tratamiento de datos personales</A>. Si tienes preguntas,
          escríbenos a {LEGAL.contactEmail}.
        </p>
      </Section>
    </LegalPage>
  )
}
