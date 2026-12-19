import { LEGAL } from '@/lib/legal'
import { A, Bullets, LegalPage, Section } from '@/components/legal/legal-page'

export const metadata = {
  title: 'Acuerdo de tratamiento de datos para negocios — FideliTap',
  description:
    'Condiciones en las que FideliTap trata, como encargado, los datos personales de los clientes de cada negocio.',
}

export default function EncargoDatosPage() {
  return (
    <LegalPage title="Acuerdo de tratamiento de datos para negocios" current="/encargo-datos">
      <p>
        Este acuerdo hace parte de los <A href="/terms">términos y condiciones</A> y lo acepta todo negocio
        que se registra en FideliTap. Regula cómo FideliTap ({LEGAL.razonSocial}, NIT {LEGAL.nit}) trata los
        datos personales de los clientes del negocio, en los términos del artículo 25 del Decreto 1377 de
        2013.
      </p>

      <Section title="1. Roles">
        <Bullets>
          <li>
            <strong>El negocio es el responsable</strong> de los datos de sus clientes: decide para qué los
            usa, por ejemplo para su programa de fidelización y sus promociones.
          </li>
          <li>
            <strong>FideliTap es el encargado:</strong> trata esos datos solo por cuenta del negocio y para
            prestar el servicio contratado.
          </li>
        </Bullets>
      </Section>

      <Section title="2. Qué datos y para qué">
        <p>
          Nombre, correo, teléfono opcional, datos de perfil que el cliente decida dar, historial de sellos y
          canjes, y preferencias de notificaciones. Los tratamos para activar y administrar tarjetas, registrar
          sellos y premios, actualizar los pases de Wallet, enviar las campañas que el negocio programe a
          clientes que lo autorizaron, y dar al negocio reportes de uso.
        </p>
      </Section>

      <Section title="3. Obligaciones de FideliTap">
        <Bullets>
          <li>Tratar los datos solo según las instrucciones del negocio y esta política.</li>
          <li>No vender los datos ni usarlos para fines propios distintos a operar y asegurar el servicio.</li>
          <li>
            Pedir la autorización del cliente al activar su tarjeta, guardar prueba de ella y separar la
            autorización de promociones, que es opcional.
          </li>
          <li>
            Aplicar medidas de seguridad: cifrado en tránsito, acceso restringido por negocio y límites contra
            abuso.
          </li>
          <li>Guardar confidencialidad, también después de terminado el servicio.</li>
          <li>
            Usar subencargados (hosting, base de datos, correo, notificaciones, Wallet, pagos) con garantías
            de seguridad equivalentes. Están listados en la{' '}
            <A href="/privacy">política de tratamiento de datos</A>.
          </li>
          <li>
            Ayudar al negocio a atender consultas y reclamos de sus clientes, y avisarle sin demora si ocurre
            un incidente de seguridad que afecte esos datos.
          </li>
          <li>Respetar el límite de clientes y las funciones de cada plan.</li>
        </Bullets>
      </Section>

      <Section title="4. Obligaciones del negocio">
        <Bullets>
          <li>Usar los datos de sus clientes solo para su programa de fidelización y fines lícitos.</li>
          <li>
            No exportar ni compartir los datos con terceros sin una base legal y, si aplica, sin la
            autorización del cliente.
          </li>
          <li>Enviar promociones solo a clientes que aceptaron recibirlas.</li>
          <li>Tener su propia política de tratamiento de datos si la ley se lo exige.</li>
          <li>Proteger el acceso a su cuenta y no compartir su contraseña.</li>
          <li>Atender en máximo los plazos legales las solicitudes de sus clientes que reciba directamente.</li>
        </Bullets>
      </Section>

      <Section title="5. Terminación">
        <p>
          Si el negocio elimina su cuenta, FideliTap borra sus tarjetas, clientes e historial, salvo lo que la
          ley obligue a conservar. Antes de hacerlo, el negocio puede consultar o exportar desde el panel la
          información que necesite. Los clientes que tengan cuenta propia en la app conservan su cuenta, pero sin las tarjetas
          de ese negocio.
        </p>
      </Section>

      <Section title="6. Contacto">
        <p>Para dudas sobre este acuerdo escribe a {LEGAL.contactEmail}.</p>
      </Section>
    </LegalPage>
  )
}
