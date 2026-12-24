import { LEGAL } from '@/lib/legal'
import { A, Bullets, LegalPage, Section } from '@/components/legal/legal-page'

export const metadata = {
  title: 'Términos y condiciones — FideliTap',
  description: 'Términos y condiciones de uso de la plataforma FideliTap.',
}

export default function TermsPage() {
  return (
    <LegalPage title="Términos y condiciones" current="/terms">
      <p>
        Estos términos regulan el uso de FideliTap, operada por {LEGAL.razonSocial} (NIT {LEGAL.nit}). Al
        registrarte como negocio, activar una tarjeta o usar la app aceptas estos términos, la{' '}
        <A href="/privacy">política de tratamiento de datos</A> y, si eres un negocio, el{' '}
        <A href="/encargo-datos">acuerdo de tratamiento de datos para negocios</A>.
      </p>

      <Section title="1. Objeto">
        <p>
          FideliTap es una plataforma que permite a negocios crear tarjetas de fidelización digitales y a sus
          clientes activarlas, acumular sellos y reclamar premios desde la web, la app y Apple Wallet o
          Google Wallet.
        </p>
      </Section>

      <Section title="2. Cuentas de negocio y planes">
        <p>
          Los negocios se registran eligiendo un plan (Gratis, Básico, Pro o Premium), cada uno con límites de
          tarjetas, clientes y funciones. Los planes pagos son suscripciones mensuales o anuales que se cobran a través
          de Mercado Pago y se renuevan automáticamente, según la sección 3. El negocio debe dar información
          veraz y es responsable de lo que se haga con su cuenta.
        </p>
      </Section>

      <Section id="suscripciones" title="3. Suscripción, renovación automática y cancelación">
            <ul className="list-disc pl-5 flex flex-col gap-2">
              <li>
                <strong>Renovación automática.</strong> Al suscribirte a un plan pago autorizas el cobro
                recurrente del valor del plan cada mes, o cada año si eliges el pago anual, en la misma
                fecha del primer cobro (la &quot;fecha de corte&quot;), hasta que canceles.
              </li>
              <li>
                <strong>Cómo cancelar.</strong> Puedes cancelar en cualquier momento desde Ajustes →
                Suscripción en la versión web. Si no cancelas antes de la fecha de corte, la suscripción
                se renueva y se cobra el periodo siguiente (un mes o un año, según tu forma de pago).
              </li>
              <li>
                <strong>Efecto de la cancelación.</strong> Al cancelar dejamos de cobrarte. Mantienes tu
                plan hasta el final del período ya pagado (si cancelas a mitad de mes, usas el resto de
                ese mes); después tu cuenta pasa al plan Gratis y se aplican sus límites. Te recordamos
                por correo unos 3 días antes de que termine tu plan.
              </li>
              <li>
                <strong>Cobros fallidos.</strong> Si un cobro no se puede realizar, te avisamos por correo
                para que actualices tu medio de pago, y Mercado Pago intentará cobrarlo de nuevo. Tienes 3
                días de gracia desde la fecha de corte; el día anterior a que terminen te enviamos otro
                aviso. Si el pago no se logra, tu cuenta pasa al plan Gratis y te lo confirmamos por correo.
              </li>
              <li id="plan-gratis">
                <strong>Al pasar al plan Gratis.</strong> No se borra nada: tus tarjetas, clientes y sellos
                quedan guardados. Se aplican los límites del plan Gratis: 1 tarjeta y 20
                clientes, así que no puedes crear tarjetas nuevas por encima de ese tope. Si tenías más clientes, siguen sellando los 20 más antiguos (los primeros que
                activaron una tarjeta en tu negocio) y los demás quedan en pausa: conservan sus sellos, pero
                no reciben sellos nuevos ni entran clientes nuevos. Los premios que ya estaban completos sí
                se pueden entregar. Al volver a un plan pago, todos tus clientes siguen sellando de nuevo.
              </li>
              <li>
                <strong>Cambio de plan.</strong> Cambiar de plan, o pasar de pago mensual a anual, inicia una
                nueva suscripción con su propia fecha de corte; la suscripción anterior se cancela cuando se
                activa la nueva.
              </li>
              <li id="pago-anual">
                <strong>Pago anual.</strong> El plan anual se paga por adelantado por 12 meses, con el
                descuento que se muestre al contratarlo (por ejemplo, un mes gratis). Estas reglas aplican
                a ese pago:
                <ul className="mt-2 list-[circle] pl-5 flex flex-col gap-1.5">
                  <li>
                    Puedes cancelar en cualquier momento desde Ajustes → Suscripción. Cancelar apaga la
                    renovación: no se te vuelve a cobrar y conservas tu plan hasta el final del año pagado.
                  </li>
                  <li>
                    <strong>5 días de prueba gratis.</strong> La primera vez que contratas el plan anual,
                    MercadoPago guarda tu medio de pago pero no te cobra durante los primeros 5 días. Si
                    cancelas desde Ajustes → Suscripción antes de que terminen, no pagas nada y al final de
                    la prueba tu cuenta pasa al plan Gratis. Si no cancelas, al terminar la prueba se cobra
                    el año completo. La prueba es una sola vez por negocio y no aplica a las renovaciones.
                  </li>
                  <li>
                    Una vez hecho el cobro anual, no se reembolsa por los meses que no uses: conservas el
                    plan hasta el final del año pagado.
                  </li>
                  <li>
                    Para subir de plan durante el año pagado, escríbenos a {LEGAL.contactEmail}: hacemos el
                    cambio y descontamos del nuevo plan la parte del año que no hayas usado.
                  </li>
                  <li>
                    No se puede pasar de anual a mensual a mitad de año. Si lo prefieres, cancela la
                    renovación y, al terminar el año, elige el pago mensual.
                  </li>
                  <li>
                    El precio anual queda fijo durante el año pagado. Si cambia, se aplica desde la
                    siguiente renovación y te avisamos antes, según el punto sobre cambios de precio.
                  </li>
                </ul>
              </li>
              <li>
                <strong>Reembolsos.</strong> Los cobros de períodos ya iniciados no se reembolsan, sin
                perjuicio de los derechos que la ley reconozca a los consumidores.
              </li>
              <li>
                <strong>Cambios de precio.</strong> Si modificamos el precio de un plan, te lo
                notificaremos antes de que se aplique a tu siguiente cobro.
              </li>
            </ul>
          </Section>

      <Section title="4. Premios, sellos y promociones">
        <Bullets>
          <li>
            Cada negocio define sus tarjetas, premios, vigencia, límite de renovaciones y condiciones, y es el
            único responsable de entregar los premios y de cumplir las promociones que anuncia, según el
            Estatuto del Consumidor (Ley 1480 de 2011).
          </li>
          <li>
            Los sellos y premios no son dinero, no se pueden cambiar por dinero ni transferir a otra persona,
            y solo valen en el negocio que los otorga.
          </li>
          <li>
            Una tarjeta vencida no acepta sellos ni canjes. Si el negocio limita las renovaciones, la tarjeta
            no se reinicia después del último premio permitido.
          </li>
          <li>FideliTap actúa solo como proveedor tecnológico y no es parte de la relación entre el negocio y su cliente.</li>
        </Bullets>
      </Section>

      <Section title="5. Uso por parte de clientes">
        <p>
          Un cliente puede tener una tarjeta por negocio, asociada a su correo verificado. El
          cliente puede apagar las promociones y notificaciones de cada tienda cuando quiera.
        </p>
      </Section>

      <Section title="6. Uso aceptable">
        <p>No está permitido:</p>
        <Bullets>
          <li>Crear cuentas o tarjetas falsas, o sellar tarjetas sin una compra o visita real, para obtener premios indebidamente.</li>
          <li>Enviar campañas engañosas, ofensivas o a personas que no las autorizaron.</li>
          <li>Subir contenido que infrinja derechos de terceros o la ley.</li>
          <li>Intentar acceder a datos de otros negocios o clientes, o afectar la seguridad de la plataforma.</li>
        </Bullets>
        <p>FideliTap puede suspender o cerrar las cuentas que incumplan estas reglas.</p>
      </Section>

      <Section title="7. Propiedad intelectual">
        <p>
          La plataforma, la marca FideliTap y su diseño pertenecen a su titular. El negocio conserva los
          derechos sobre su marca, logo e imágenes, y nos autoriza a usarlos solo para mostrar sus tarjetas,
          pases, carteles y su perfil en el directorio de tiendas.
        </p>
      </Section>

      <Section title="8. Disponibilidad y responsabilidad">
        <p>
          Hacemos esfuerzos razonables para mantener la plataforma disponible y segura, pero no garantizamos
          un funcionamiento ininterrumpido. Algunas funciones dependen de terceros (Apple, Google, Mercado
          Pago, proveedores de correo y notificaciones). En la medida que la ley lo permita, no respondemos
          por daños indirectos ni por interrupciones fuera de nuestro control razonable.
        </p>
      </Section>

      <Section title="9. Terminación">
        <p>
          Puedes eliminar tu cuenta cuando quieras, como se explica en{' '}
          <A href="/eliminar-cuenta">fidelitap.co/eliminar-cuenta</A>. Si eres un negocio con plan pago,
          primero cancelamos tu suscripción.
        </p>
      </Section>

      <Section title="10. Cambios a estos términos">
        <p>
          Si cambiamos estos términos de forma importante, te avisaremos por correo o en la app antes de que
          apliquen. Si sigues usando FideliTap después de esa fecha, entendemos que los aceptas.
        </p>
      </Section>

      <Section title="11. Ley aplicable y contacto">
        <p>
          Estos términos se rigen por las leyes de la República de Colombia. Para preguntas, quejas o
          solicitudes escríbenos a {LEGAL.contactEmail}. Como consumidor también puedes acudir a la
          Superintendencia de Industria y Comercio.
        </p>
      </Section>
    </LegalPage>
  )
}
