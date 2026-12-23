'use client'

import { useEffect, useState } from 'react'
import { PhoneFrame } from './phone-frame'
import { Reveal } from './reveal'
import { StampIcon } from '@/components/cards/stamp-icon'
import './nearby.css'

// "Tiendas cercanas" en la página principal: el visitante elige su tipo de negocio y ve
// cómo aparece en la pestaña Tiendas de la app (misma tarjeta que pinta
// mobile/lib/customer/stores_screen.dart). Las tiendas son ejemplos, no datos reales.

type Demo = {
  category: string
  name: string
  benefit: string
  stamps: number
  color: string
  icon: string
  distance: string
}

const STORES: Demo[] = [
  { category: 'Cafetería', name: 'La Molienda', benefit: 'Un café gratis', stamps: 8, color: '#6B3E26', icon: 'ph:coffee', distance: '350 m' },
  { category: 'Barbería', name: 'El Bigote', benefit: 'Un corte gratis', stamps: 6, color: '#12161C', icon: 'ph:scissors', distance: '600 m' },
  { category: 'Panadería', name: 'Doña Rosa', benefit: 'Pan de bono gratis', stamps: 10, color: '#C2410C', icon: 'ph:bread', distance: '450 m' },
  { category: 'Gimnasio', name: 'Fuerza Gym', benefit: 'Una clase gratis', stamps: 12, color: '#1F4FD8', icon: 'ph:barbell', distance: '1,2 km' },
  { category: 'Mascotas', name: 'Patitas', benefit: 'Un baño gratis', stamps: 8, color: '#7C3AED', icon: 'ph:paw-print', distance: '800 m' },
  { category: 'Belleza y spa', name: 'Spa Serena', benefit: 'Un masaje gratis', stamps: 10, color: '#BE185D', icon: 'ph:flower-lotus', distance: '1,5 km' },
]

const BENEFITS = [
  { t: 'Publicidad incluida', d: 'Tu negocio se muestra en la app y en fidelitap.co/tiendas sin pagar anuncios.' },
  { t: 'Te encuentra quien está cerca', d: 'Los clientes ven las tiendas a su alrededor, filtran por categoría o buscan su ciudad.' },
  { t: 'Se unen en un toque', d: 'Ven tu premio, tocan "Unirme" y empiezan a sumar sellos contigo.' },
]

export function NearbyStores() {
  const [sel, setSel] = useState(0)
  const [auto, setAuto] = useState(true)

  useEffect(() => {
    if (!auto || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (!document.hidden) setSel((s) => (s + 1) % STORES.length)
    }, 3200)
    return () => window.clearInterval(id)
  }, [auto])

  const pick = (i: number) => {
    setAuto(false)
    setSel(i)
  }

  const store = STORES[sel]
  const others = [1, 2].map((k) => STORES[(sel + k) % STORES.length])

  return (
    <section id="tiendas-cercanas" className="lp-sec">
      <div className="lp-wrap">
        <Reveal className="lp-center">
          <div className="lp-kicker">Tiendas cercanas</div>
          <h2 className="lp-h2">Que nuevos clientes te encuentren</h2>
          <p className="lp-lead">Tu negocio aparece en la app de Fidelitap para quienes están cerca de ti.</p>
        </Reveal>

        <div className="lp-how lp-near">
          <div className="lp-phonecell" aria-hidden="true">
            <div className="lp-pscale">
              <PhoneFrame>
                <div className="lpn-app">
                  <div className="lpn-loc">
                    <span className="lpn-pin"><PinIcon /></span>
                    <div>
                      <div className="lpn-loc-k">Cerca de</div>
                      <div className="lpn-loc-v">Tu ubicación actual ⌄</div>
                    </div>
                  </div>
                  <div className="lpn-search">Busca tiendas o premios</div>
                  <div className="lpn-chips">
                    {/* Deja la categoría elegida siempre a la vista, como al desplazar los filtros en la app. */}
                    {STORES.slice(Math.max(0, sel - 1)).map((s) => (
                      <span key={s.category} className={s === store ? 'on' : ''}>{s.category}</span>
                    ))}
                  </div>
                  <div className="lpn-title">Tiendas cerca de ti</div>
                  <div key={sel} className="lpn-list">
                    <StoreTile s={store} mine />
                    {others.map((s) => <StoreTile key={s.name} s={s} />)}
                  </div>
                </div>
              </PhoneFrame>
            </div>
          </div>

          <div>
            <div className="lpn-pick-k">Elige tu tipo de negocio</div>
            <div className="lpn-pick" role="group" aria-label="Tipo de negocio">
              {STORES.map((s, i) => (
                <button key={s.category} type="button" aria-pressed={i === sel} onClick={() => pick(i)}>
                  <StampIcon value={s.icon} size={18} />
                  {s.category}
                </button>
              ))}
            </div>

            <ul className="lpn-benefits">
              {BENEFITS.map((b, i) => (
                <li key={b.t}>
                  <span className="lpn-n">{i + 1}</span>
                  <div>
                    <div className="lpn-bt">{b.t}</div>
                    <p className="lpn-bd">{b.d}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="lpn-cta">
              <span className="lpn-tag">Incluido en Pro y Premium</span>
              <a href="#precios" className="lp-btn-link">Ver planes →</a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function StoreTile({ s, mine = false }: { s: Demo; mine?: boolean }) {
  const dots = Math.min(s.stamps, 8)
  return (
    <div className={`lpn-tile${mine ? ' mine' : ''}`}>
      {mine && <span className="lpn-mine">Tu negocio aquí</span>}
      <div className="lpn-cover" style={{ background: `linear-gradient(135deg, ${s.color}, color-mix(in srgb, ${s.color} 62%, black))` }}>
        <span className="lpn-pill dark">{s.category} · Bogotá</span>
        <span className="lpn-pill light">{s.distance}</span>
        <div className="lpn-dots">
          {Array.from({ length: dots }).map((_, i) => <i key={i} className={i < Math.round(dots * 0.6) ? 'f' : ''} />)}
        </div>
      </div>
      <div className="lpn-body">
        <span className="lpn-badge" style={{ background: s.color }}>
          <StampIcon value={s.icon} size={18} color="#fff" />
        </span>
        <div className="lpn-txt">
          <div className="lpn-name">{s.name}</div>
          <div className="lpn-benefit">{s.benefit}</div>
        </div>
        <span className="lpn-join">Unirme</span>
      </div>
    </div>
  )
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}
