'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Reveal } from './reveal'
import {
  annualPerMonth, annualSavings, formatCOP, PLAN_PRICES, pricePerDay, twelveMonthsPrice,
  type Billing, type PaidPlanSlug,
} from '@/lib/plan-pricing'

type Feature = { text: string; included?: boolean }

const PLANS: {
  key: PaidPlanSlug
  name: string
  note: string
  cta: string
  pro?: boolean
  features: Feature[]
}[] = [
  {
    key: 'basic',
    name: 'Básico',
    note: 'Para empezar a fidelizar a tus clientes.',
    cta: 'Elegir Básico',
    features: [
      { text: 'Hasta 3 tarjetas de fidelización' },
      { text: 'Hasta 500 clientes activos' },
      { text: 'Apple & Google Wallet' },
      { text: 'Escaneo QR ilimitado' },
      { text: 'Cartel QR imprimible' },
      { text: 'Soporte por email' },
      { text: 'Estadísticas de retención', included: false },
      { text: 'Aparecer en Tiendas cercanas', included: false },
      { text: 'Notificaciones push a tus clientes', included: false },
    ],
  },
  {
    key: 'pro',
    name: 'Pro',
    note: 'Tiendas cercanas te trae clientes nuevos.',
    cta: 'Quiero el Pro →',
    pro: true,
    features: [
      { text: '10 tarjetas de fidelización' },
      { text: 'Hasta 2.000 clientes activos' },
      { text: 'Apple & Google Wallet' },
      { text: 'Escaneo QR ilimitado' },
      { text: 'Cartel QR imprimible' },
      { text: 'Estadísticas de retención' },
      { text: 'Soporte prioritario' },
      { text: 'Aparecer en Tiendas cercanas' },
      { text: 'Notificaciones push y alertas de proximidad' },
      { text: 'Diseño personalizado avanzado' },
    ],
  },
  {
    key: 'premium',
    name: 'Premium',
    note: 'Tarjetas y clientes sin límite, para crecer sin pensarlo.',
    cta: 'Elegir Premium',
    features: [
      { text: 'Tarjetas ilimitadas' },
      { text: 'Clientes ilimitados' },
      { text: 'Apple & Google Wallet' },
      { text: 'Escaneo QR ilimitado' },
      { text: 'Cartel QR imprimible' },
      { text: 'Estadísticas avanzadas y exportar' },
      { text: 'Soporte dedicado por WhatsApp' },
      { text: 'Todo lo de Pro, con Tiendas cercanas y push' },
      { text: 'Acceso anticipado a novedades' },
    ],
  },
]

export function PricingSection() {
  // El anual se muestra primero: el precio por mes se ve más bajo y el ahorro, en pesos.
  const [billing, setBilling] = useState<Billing>('annual')
  const annual = billing === 'annual'

  return (
    <section id="precios" className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-center">
          <div className="lp-kicker">Precios</div>
          <h2 className="lp-h2">Elige el plan de tu negocio</h2>
          <p className="lp-lead">Se cobra de forma automática. Cancela cuando quieras.</p>
          <div className="lp-billing" role="group" aria-label="Forma de pago">
            <button type="button" aria-pressed={!annual} onClick={() => setBilling('monthly')}>Mensual</button>
            <button type="button" aria-pressed={annual} onClick={() => setBilling('annual')}>
              Anual <span className="lp-save">1 mes gratis</span>
            </button>
          </div>
        </Reveal>

        <Reveal>
          <div className="lp-free">
            <div>
              <h3 className="lp-free-t">Plan Gratis, para siempre</h3>
              <p className="lp-free-d">1 tarjeta, hasta 20 clientes, Apple y Google Wallet, escaneo QR.</p>
            </div>
            <Link href="/register" className="lp-btn lp-btn-outline">Empezar gratis</Link>
          </div>
        </Reveal>

        <div className="lp-plans">
          {PLANS.map((p, i) => (
            <Reveal key={p.key} delay={i * 0.08}>
              <div className={`lp-plan lp-lift${p.pro ? ' pro' : ''}`}>
                <div>
                  <div className="lp-plan-head">
                    <h3 className="lp-plan-name">{p.name}</h3>
                    {p.pro && <span className="lp-pop">Más popular</span>}
                  </div>
                  <div className="lp-price">
                    <b>{formatCOP(annual ? annualPerMonth(p.key) : PLAN_PRICES[p.key].monthly)}</b>
                    <span>/mes</span>
                  </div>
                  {annual ? (
                    <p className="lp-bill-note">
                      <s>{formatCOP(twelveMonthsPrice(p.key))}</s>{' '}
                      <strong>{formatCOP(PLAN_PRICES[p.key].annual)} al año</strong>
                      <br />
                      Ahorras {formatCOP(annualSavings(p.key))}: un mes gratis
                      <br />
                      5 días de prueba sin cobro
                    </p>
                  ) : (
                    <p className="lp-bill-note">Menos de {formatCOP(pricePerDay(p.key, 'monthly'))} al día</p>
                  )}
                  <p className="lp-plan-note">{p.note}</p>
                </div>
                <ul className="lp-list">
                  {p.features.map((f) => (
                    <li key={f.text} className={`lp-li${f.included === false ? ' no' : ''}`}>{f.text}</li>
                  ))}
                </ul>
                <Link href={`/register?plan=${p.key}&billing=${billing}`} className="lp-btn lp-plan-cta">{p.cta}</Link>
              </div>
            </Reveal>
          ))}
        </div>

        <p className="lp-fine">
          Precios en pesos colombianos. Los planes pagos se renuevan automáticamente cada mes, o cada año si eliges el pago anual,
          hasta que canceles desde Ajustes. Lee la <Link href="/terms#suscripciones">política de cancelación</Link>.
        </p>
      </div>
    </section>
  )
}
