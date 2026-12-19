import { LEGAL } from '@/lib/legal'
import { A, Bullets, LegalPage, ResponsableBlock, Section } from '@/components/legal/legal-page'

export const metadata = {
  title: 'Política de tratamiento de datos personales — FideliTap',
  description:
    'Política de tratamiento de datos personales de FideliTap, conforme a la Ley 1581 de 2012 y el Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015).',
}

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de tratamiento de datos personales" current="/privacy">
      <p>
        Esta política explica cómo FideliTap recolecta, usa, guarda, comparte y elimina datos personales,
        y cómo puedes ejercer tus derechos. Se expide en cumplimiento del artículo 15 de la Constitución
        Política, la Ley Estatutaria 1581 de 2012, el Decreto 1377 de 2013 (compilado en el Decreto Único
        1074 de 2015) y las instrucciones de la Superintendencia de Industria y Comercio (SIC).
      </p>

      <Section title="1. Responsable del tratamiento">
        <ResponsableBlock />
      </Section>

      <Section title="2. Definiciones">
        <Bullets>
          <li>
            <strong>Titular:</strong> la persona natural cuyos datos se tratan (un cliente que activa una
            tarjeta o el dueño o empleado de un negocio).
          </li>
          <li>
            <strong>Tratamiento:</strong> cualquier operación sobre datos personales: recolección,
            almacenamiento, uso, circulación o supresión.
          </li>
          <li>
            <strong>Responsable:</strong> quien decide sobre la base de datos y el tratamiento.
          </li>
          <li>
            <strong>Encargado:</strong> quien trata datos por cuenta del responsable.
          </li>
          <li>
            <strong>Autorización:</strong> consentimiento previo, expreso e informado del titular.
          </li>
          <li>
            <strong>Dato sensible:</strong> el que afecta la intimidad o puede generar discriminación
            (salud, origen étnico, orientación política o religiosa, datos biométricos, entre otros).
            FideliTap no solicita datos sensibles.
          </li>
        </Bullets>
      </Section>

      <Section title="3. Quién es responsable de cada dato">
        <Bullets>
          <li>
            <strong>Datos de negocios y de sus dueños:</strong> FideliTap es responsable.
          </li>
          <li>
            <strong>Datos de clientes de un negocio:</strong> cada negocio es responsable de los datos de
            sus clientes y FideliTap actúa como encargado, tratándolos solo para prestar el servicio,
            según el <A href="/encargo-datos">acuerdo de tratamiento de datos para negocios</A>. FideliTap
            es responsable de esos mismos datos en lo que toca a la cuenta del cliente en la app, la
            seguridad de la plataforma y la prevención de fraude.
          </li>
        </Bullets>
      </Section>

      <Section title="4. Datos que recolectamos">
        <Bullets>
          <li>
            <strong>Clientes:</strong> nombre, correo electrónico y, si decides darlos, teléfono, fecha de
            nacimiento, género y ciudad. Historial de sellos, premios y canjes de cada tarjeta, y tus
            preferencias de notificaciones (por tienda y por tipo de aviso).
          </li>
          <li>
            <strong>Negocios:</strong> nombre y categoría del negocio, correo y contraseña cifrada del
            dueño, logo e imágenes, departamento, ciudad y ubicación del local (si la configura), y el
            estado de su suscripción. No guardamos números de tarjetas de pago: los procesa Mercado Pago.
          </li>
          <li>
            <strong>App móvil:</strong> identificador del dispositivo para notificaciones push. La cámara
            solo se usa para escanear códigos QR y la galería solo para subir imágenes del negocio. Si
            activas los avisos de proximidad, la app usa tu ubicación (también en segundo plano) para
            detectar cuándo estás cerca de un negocio donde tienes tarjeta; esa ubicación se procesa en
            tu dispositivo y no guardamos tu historial de ubicaciones.
          </li>
          <li>
            <strong>Datos técnicos:</strong> dirección IP y datos del navegador, de forma temporal, para
            limitar intentos abusivos y bloquear bots. Las cookies se explican en la{' '}
            <A href="/cookies">política de cookies</A>.
          </li>
        </Bullets>
        <p>
          FideliTap no está dirigida a menores de edad. Un menor de 18 años solo puede activar una
          tarjeta con autorización de su padre, madre o representante legal, y trataremos sus datos
          respetando su interés superior. Si detectamos datos de un menor sin esa autorización, los
          eliminaremos.
        </p>
      </Section>

      <Section title="5. Finalidades del tratamiento">
        <Bullets>
          <li>Crear y administrar tu cuenta y tus tarjetas de fidelización.</li>
          <li>Registrar sellos, premios y canjes, y mostrarle al negocio tu progreso.</li>
          <li>Enviarte el pase de Apple Wallet o Google Wallet y mantenerlo actualizado.</li>
          <li>Verificar tu correo con códigos de un solo uso y recuperar tu cuenta.</li>
          <li>Enviarte avisos sobre tu tarjeta (sellos, premios, vencimiento) que hacen parte del servicio.</li>
          <li>
            Solo si lo autorizaste: enviarte promociones del negocio por correo o notificación push, y
            avisos cuando estés cerca de un negocio. Puedes apagarlos cuando quieras.
          </li>
          <li>
            Permitir a los negocios administrar sus tarjetas, clientes, campañas y suscripción, y darles
            reportes de uso.
          </li>
          <li>Cobrar las suscripciones de los negocios y emitir los soportes correspondientes.</li>
          <li>Prevenir fraude y abuso, y proteger la seguridad de la plataforma.</li>
          <li>
            Generar estadísticas agregadas y anónimas para mejorar el servicio. Esas estadísticas no
            identifican a ninguna persona.
          </li>
          <li>Atender consultas, reclamos y requerimientos de autoridades competentes.</li>
        </Bullets>
        <p>No vendemos tus datos personales ni los usamos para publicidad de terceros.</p>
      </Section>

      <Section title="6. Autorización">
        <p>
          Pedimos tu autorización antes de recolectar tus datos, con una casilla que debes marcar al
          activar tu tarjeta o registrarte, y guardamos prueba de ella. La autorización para recibir
          promociones es independiente y opcional: no es requisito para usar tu tarjeta.
        </p>
      </Section>

      <Section title="7. Derechos del titular">
        <p>Como titular tienes derecho a:</p>
        <Bullets>
          <li>Conocer, actualizar y rectificar tus datos.</li>
          <li>Pedir prueba de la autorización que otorgaste.</li>
          <li>Ser informado sobre el uso que se ha dado a tus datos.</li>
          <li>Presentar quejas ante la Superintendencia de Industria y Comercio, después de agotar el trámite ante nosotros.</li>
          <li>
            Revocar la autorización o pedir la supresión de tus datos cuando no exista un deber legal o
            contractual de conservarlos.
          </li>
          <li>Acceder gratis a tus datos personales.</li>
        </Bullets>
      </Section>

      <Section id="consultas-reclamos" title="8. Cómo ejercer tus derechos">
        <p>
          Escribe a <strong>{LEGAL.contactEmail}</strong>, que atiende {LEGAL.areaDatos}. Indica tu nombre,
          el correo con el que te registraste, el negocio donde activaste tu tarjeta (si eres cliente) y
          tu solicitud. Si actúas en nombre de otra persona, adjunta el documento que lo acredite.
        </p>
        <Bullets>
          <li>
            <strong>Consultas:</strong> se responden en máximo 10 días hábiles desde que las recibimos. Si
            no es posible en ese plazo, te diremos el motivo y responderemos en máximo 5 días hábiles más.
          </li>
          <li>
            <strong>Reclamos</strong> (corrección, actualización, supresión o incumplimiento): se
            responden en máximo 15 días hábiles. Si falta información, te la pediremos dentro de los 5
            días hábiles siguientes; si no la envías en 2 meses, entenderemos que desististe. Si no es
            posible responder en el plazo, te informaremos y responderemos en máximo 8 días hábiles más.
          </li>
        </Bullets>
        <p>
          También puedes corregir tus datos y apagar las notificaciones desde la app, y eliminar tu
          cuenta en cualquier momento desde la app o siguiendo los pasos de{' '}
          <A href="/eliminar-cuenta">fidelitap.co/eliminar-cuenta</A>. Si tu solicitud es sobre los datos
          que tiene un negocio específico, también puedes dirigirte a ese negocio.
        </p>
      </Section>

      <Section title="9. Encargados y transferencia internacional">
        <p>
          Usamos proveedores que tratan datos por cuenta nuestra, con servidores que pueden estar fuera de
          Colombia (principalmente en Estados Unidos): Supabase (base de datos y autenticación), Vercel
          (hosting), Resend (correos), Google Firebase (notificaciones push), Apple y Google (pases de
          Wallet), Mercado Pago (cobros), Upstash (límites de uso) y Cloudflare (protección anti-bots).
          Les exigimos medidas de seguridad y confidencialidad adecuadas. Al aceptar esta política
          autorizas esa transmisión, que se hace con las garantías exigidas por la Ley 1581 de 2012.
        </p>
      </Section>

      <Section title="10. Seguridad de la información">
        <Bullets>
          <li>Cifrado en tránsito (HTTPS) y contraseñas guardadas con hash, nunca en texto plano.</li>
          <li>
            Acceso a la base de datos limitado por reglas por fila y por columna: cada negocio solo ve
            los datos de sus propios clientes, y los datos más sensibles solo se leen desde el servidor.
          </li>
          <li>Códigos de verificación por correo, límites de intentos y protección anti-bots.</li>
        </Bullets>
        <p>
          Si ocurre un incidente de seguridad que afecte tus datos, lo informaremos a la Superintendencia
          de Industria y Comercio y a los titulares afectados, según la ley.
        </p>
      </Section>

      <Section title="11. Conservación">
        <p>
          Conservamos tus datos mientras tu cuenta o tus tarjetas estén activas y mientras sean necesarios
          para las finalidades de esta política. Al eliminar tu cuenta borramos tus datos personales,
          tarjetas e historial, salvo lo que debamos guardar por obligación legal (por ejemplo, soportes
          contables de los pagos de los negocios, por el plazo que fija la ley). Los datos técnicos de
          límites de uso se borran solos en minutos u horas.
        </p>
      </Section>

      <Section title="12. Cambios a esta política">
        <p>
          Si hacemos cambios importantes, los publicaremos en esta página con su nueva fecha y te
          avisaremos por correo o en la app antes de que apliquen. Si el cambio afecta las finalidades
          para las que autorizaste el tratamiento, pediremos de nuevo tu autorización.
        </p>
      </Section>

      <Section title="13. Vigencia">
        <p>
          Esta política rige desde el {LEGAL.lastUpdated} y estará vigente mientras FideliTap preste el
          servicio. Las bases de datos estarán vigentes durante el mismo tiempo. Consulta también el{' '}
          <A href="/aviso-privacidad">aviso de privacidad</A> y los{' '}
          <A href="/terms">términos y condiciones</A>.
        </p>
      </Section>
    </LegalPage>
  )
}
