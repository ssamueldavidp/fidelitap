import { EmailLayout, Hero, Panel, Paragraph, PillButton } from './layout'

// Avisos de cobro al dueño del negocio. Tono amable: un aviso cuando falla el cobro y otro
// cuando la cuenta pasa a Gratis. Nada más.
export function PaymentFailedEmail({
  businessName,
  graceUntil,
  appUrl,
}: {
  businessName: string
  graceUntil: string
  appUrl: string
}) {
  return (
    <EmailLayout preview="No pudimos cobrar tu plan de Fidelitap" appUrl={appUrl}>
      <Hero eyebrow="Tu suscripción" title="No pudimos cobrar tu plan" />
      <Panel>
        <Paragraph>
          Hola <strong style={{ color: '#12161C' }}>{businessName}</strong>, Mercado Pago no pudo hacer el cobro de tu
          plan. Suele pasar por una tarjeta vencida o sin cupo. Mercado Pago lo volverá a intentar en los próximos días.
        </Paragraph>
        <Paragraph>
          Para no perder nada, revisa tu medio de pago en Mercado Pago antes del{' '}
          <strong style={{ color: '#12161C' }}>{graceUntil}</strong>. Si para esa fecha no se logra el cobro, tu cuenta
          pasará al plan Gratis: tus clientes y tarjetas no se borran, pero las que pasen del límite de Gratis
          quedarán en pausa hasta que actualices tu plan.
        </Paragraph>
        <PillButton href={`${appUrl}/settings?tab=suscripcion`}>Ver mi suscripción</PillButton>
      </Panel>
    </EmailLayout>
  )
}

export function MovedToFreeEmail({
  businessName,
  pausedCards,
  pausedCustomers,
  appUrl,
}: {
  businessName: string
  pausedCards: number
  pausedCustomers: number
  appUrl: string
}) {
  const paused = [
    pausedCards > 0 ? (pausedCards === 1 ? '1 tarjeta' : `${pausedCards} tarjetas`) : null,
    pausedCustomers > 0 ? (pausedCustomers === 1 ? '1 cliente' : `${pausedCustomers} clientes`) : null,
  ].filter(Boolean).join(' y ')
  return (
    <EmailLayout preview="Tu cuenta de Fidelitap pasó al plan Gratis" appUrl={appUrl}>
      <Hero eyebrow="Tu suscripción" title="Tu cuenta pasó al plan Gratis" />
      <Panel>
        <Paragraph>
          Hola <strong style={{ color: '#12161C' }}>{businessName}</strong>, tu plan pago terminó y tu cuenta ahora está
          en el plan Gratis (1 tarjeta y hasta 20 clientes).
        </Paragraph>
        {paused ? (
          <Paragraph>
            No borramos nada: <strong style={{ color: '#12161C' }}>{paused}</strong> quedaron en pausa y no pueden
            recibir sellos. Vuelven a funcionar apenas actives un plan.
          </Paragraph>
        ) : (
          <Paragraph>Todo lo que tienes cabe en el plan Gratis, así que sigue funcionando igual.</Paragraph>
        )}
        <PillButton href={`${appUrl}/settings?tab=suscripcion`}>Ver planes</PillButton>
      </Panel>
    </EmailLayout>
  )
}
