'use client'

import { useState } from 'react'
import Link from 'next/link'

// Calculadora de retorno para la sección de precios: el visitante mueve su ticket promedio y
// cuántas visitas extra le traen las tarjetas, y ve cuánto vende de más frente a lo que cuesta
// el plan. Cifras estimadas; la letra pequeña lo dice.

type Plan = { key: string; name: string; price: number }

const cop = (n: number) => '$' + Math.round(n).toLocaleString('es-CO')

export function RoiCalculator({ plans }: { plans: Plan[] }) {
  const [ticket, setTicket] = useState(15000)
  const [visits, setVisits] = useState(20)
  const [planKey, setPlanKey] = useState(plans.find((p) => p.key === 'pro')?.key ?? plans[0].key)
  const plan = plans.find((p) => p.key === planKey) ?? plans[0]

  const extra = ticket * visits
  const net = extra - plan.price
  const multiple = extra / plan.price
  const breakEven = Math.ceil(plan.price / ticket)
  const pays = net >= 0
  // Barras: la más grande ocupa todo el ancho.
  const max = Math.max(extra, plan.price)

  return (
    <div className="lp-roi">
      <div className="lp-roi-in">
        <p className="lp-roi-k">Calcula tu retorno</p>
        <h3 className="lp-roi-t">¿Cuánto te devuelve Fidelitap?</h3>

        <label className="lp-roi-field">
          <span>Lo que gasta un cliente por visita</span>
          <b>{cop(ticket)}</b>
          <input
            type="range"
            min={3000}
            max={100000}
            step={1000}
            value={ticket}
            onChange={(e) => setTicket(Number(e.target.value))}
            aria-label="Ticket promedio por visita"
          />
        </label>

        <label className="lp-roi-field">
          <span>Visitas extra al mes gracias a la tarjeta</span>
          <b>{visits}</b>
          <input
            type="range"
            min={1}
            max={150}
            step={1}
            value={visits}
            onChange={(e) => setVisits(Number(e.target.value))}
            aria-label="Visitas extra al mes"
          />
        </label>
        <p className="lp-roi-hint">Ejemplo: 10 clientes que vienen 2 veces más al mes = 20 visitas extra.</p>

        <div className="lp-roi-plans" role="group" aria-label="Plan">
          {plans.map((p) => (
            <button key={p.key} type="button" aria-pressed={p.key === planKey} onClick={() => setPlanKey(p.key)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="lp-roi-out" aria-live="polite">
        <p className="lp-roi-label">Ventas extra al mes</p>
        <p className="lp-roi-big">{cop(extra)}</p>

        <div className="lp-roi-bars">
          <div>
            <span>Lo que vendes de más</span>
            <i style={{ width: `${(extra / max) * 100}%` }} className="gain" />
          </div>
          <div>
            <span>Plan {plan.name}</span>
            <i style={{ width: `${(plan.price / max) * 100}%` }} className="cost" />
            <em>{cop(plan.price)}</em>
          </div>
        </div>

        {pays ? (
          <p className="lp-roi-result">
            Vendes <b>{cop(net)}</b> más de lo que pagas al mes.
            <br />
            Por cada $1 del plan, entran <b>${multiple.toFixed(1).replace(/\.0$/, '').replace('.', ',')}</b>.
          </p>
        ) : (
          <p className="lp-roi-result">
            Con <b>{breakEven} visitas extra</b> al mes ya pagas el plan {plan.name}. Desde ahí, todo es ganancia.
          </p>
        )}
        {pays && <p className="lp-roi-break">El plan {plan.name} se paga solo con {breakEven} visitas extra al mes.</p>}

        <Link href={`/register?plan=${plan.key}`} className="lp-btn lp-roi-cta">
          Empezar con {plan.name} →
        </Link>
        <p className="lp-roi-fine">Estimado en ventas. No descuenta tus costos ni los premios que regalas.</p>
      </div>
    </div>
  )
}
