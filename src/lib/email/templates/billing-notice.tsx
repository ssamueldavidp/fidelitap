import { EmailLayout, Hero, Panel, Paragraph, PillButton } from './layout'

export type BillingNoticeKind = 'payment_failed' | 'downgrade_soon' | 'downgraded' | 'cancel_ending'

const strong = { color: '#12161C' }

// Avisos de cobro y de fin de plan: tono amable, una sola acción clara.
export function BillingNoticeEmail({
  kind,
  businessName,
  planName,
  date,
  appUrl,
}: {
  kind: BillingNoticeKind
  businessName: string
  planName: string
  date: string | null
  appUrl: string
}) {
  const settings = `${appUrl}/settings?tab=suscripcion`
  const copy = {
    payment_failed: {
      preview: 'No pudimos cobrar tu plan de Fidelitap',
      eyebrow: 'Revisa tu medio de pago',
      title: 'No pudimos cobrar tu plan',
      body: (
        <>
          Hola <strong style={strong}>{businessName}</strong>, MercadoPago no pudo hacer el cobro de tu plan{' '}
          <strong style={strong}>{planName}</strong>. Lo volverá a intentar en los próximos días. Revisa que tu
          tarjeta tenga cupo y esté vigente para que tu plan siga sin interrupciones.
        </>
      ),
      button: 'Revisar mi suscripción',
    },
    downgrade_soon: {
      preview: 'Mañana tu cuenta pasa al plan Gratis',
      eyebrow: 'Tu plan está por terminar',
      title: 'Mañana pasas al plan Gratis',
      body: (
        <>
          Hola <strong style={strong}>{businessName}</strong>, todavía no hemos podido cobrar tu plan{' '}
          <strong style={strong}>{planName}</strong>. Si no se logra el pago, mañana tu cuenta pasará al plan
          Gratis y perderás las funciones de tu plan. Puedes actualizar tu pago en un minuto.
        </>
      ),
      button: 'Actualizar mi pago',
    },
    downgraded: {
      preview: 'Tu cuenta pasó al plan Gratis',
      eyebrow: 'Cambio de plan',
      title: 'Tu cuenta pasó al plan Gratis',
      body: (
        <>
          Hola <strong style={strong}>{businessName}</strong>, tu plan <strong style={strong}>{planName}</strong>{' '}
          terminó y tu cuenta pasó al plan Gratis. Tus tarjetas, clientes y sellos siguen guardados. Vuelve a tu
          plan cuando quieras para recuperar todas sus funciones.
        </>
      ),
      button: 'Volver a mi plan',
    },
    cancel_ending: {
      preview: `Tu plan ${planName} termina pronto`,
      eyebrow: 'Recordatorio',
      title: `Tu plan termina${date ? ` el ${date}` : ' pronto'}`,
      body: (
        <>
          Hola <strong style={strong}>{businessName}</strong>, cancelaste tu plan{' '}
          <strong style={strong}>{planName}</strong>, así que no te volveremos a cobrar. Lo sigues usando
          {date ? <> hasta el <strong style={strong}>{date}</strong></> : ' unos días más'} y después tu cuenta
          pasará al plan Gratis. Si cambias de opinión, puedes reactivarlo antes.
        </>
      ),
      button: 'Mantener mi plan',
    },
  }[kind]

  return (
    <EmailLayout preview={copy.preview} appUrl={appUrl}>
      <Hero eyebrow={copy.eyebrow} title={copy.title} />
      <Panel>
        <Paragraph>{copy.body}</Paragraph>
        <PillButton href={settings}>{copy.button}</PillButton>
      </Panel>
    </EmailLayout>
  )
}
