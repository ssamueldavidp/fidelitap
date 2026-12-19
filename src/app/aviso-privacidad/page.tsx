import { LEGAL } from '@/lib/legal'
import { A, Bullets, LegalPage, ResponsableBlock, Section } from '@/components/legal/legal-page'

export const metadata = {
  title: 'Aviso de privacidad — FideliTap',
  description: 'Aviso de privacidad de FideliTap (artículo 14 del Decreto 1377 de 2013).',
}

export default function AvisoPrivacidadPage() {
  return (
    <LegalPage title="Aviso de privacidad" current="/aviso-privacidad">
      <Section title="Responsable">
        <ResponsableBlock />
      </Section>

      <Section title="Para qué usamos tus datos">
        <Bullets>
          <li>Crear y administrar tu tarjeta de fidelización y registrar tus sellos y premios.</li>
          <li>Enviarte el pase de Wallet y avisos sobre tu tarjeta.</li>
          <li>Verificar tu correo y prevenir fraude.</li>
          <li>Solo si lo autorizas: enviarte promociones del negocio por correo o notificación push.</li>
        </Bullets>
        <p>
          El negocio donde activas tu tarjeta ve tu nombre, tu correo y tu progreso. Cuando actuamos por
          cuenta de un negocio, lo hacemos según el{' '}
          <A href="/encargo-datos">acuerdo de tratamiento de datos para negocios</A>.
        </p>
      </Section>

      <Section title="Tus derechos">
        <p>
          Puedes conocer, actualizar, rectificar y suprimir tus datos, revocar tu autorización, pedir
          prueba de ella y quejarte ante la Superintendencia de Industria y Comercio. No estás obligado a
          responder preguntas sobre datos sensibles ni sobre datos de menores de edad.
        </p>
      </Section>

      <Section title="Cómo ejercerlos">
        <p>
          Escribe a <strong>{LEGAL.contactEmail}</strong>, elimina tu cuenta desde la app o sigue los pasos
          de <A href="/eliminar-cuenta">fidelitap.co/eliminar-cuenta</A>.
        </p>
      </Section>

      <Section title="Política completa">
        <p>
          Puedes leer la <A href="/privacy">política de tratamiento de datos personales</A> completa en
          fidelitap.co/privacy. Si cambia de forma importante, te avisaremos antes de aplicar los cambios.
        </p>
      </Section>
    </LegalPage>
  )
}
