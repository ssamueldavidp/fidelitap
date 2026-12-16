'use client'
// src/components/cards/stamp-icon-picker.tsx
// Selector de ícono de sello: buscador, áreas (Videojuegos, Comida, Belleza…) y cuadrícula de íconos de línea.
import { useMemo, useState } from 'react'
import { Search } from '@/components/ui/icons'
import { STAMP_AREAS, STAMP_ICONS, STAMP_PREFIX, stampIconDef } from '@/lib/stamp-icons'
import { StampIcon } from './stamp-icon'

const ALL = 'Todos'

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function StampIconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const current = stampIconDef(value)
  const [area, setArea] = useState<string>(current?.area ?? ALL)
  const [query, setQuery] = useState('')

  const icons = useMemo(() => {
    const q = normalize(query.trim())
    return STAMP_ICONS.filter(i =>
      q
        ? normalize(`${i.label} ${i.area} ${i.key.replace(/-/g, ' ')}`).includes(q)
        : area === ALL || i.area === area,
    )
  }, [area, query])

  return (
    <div className="flex flex-col gap-3">
      {!current && value && (
        <p className="rounded-2xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          Tu tarjeta usa el ícono {value}. Elige uno de línea para el nuevo estilo de Fidelitap.
        </p>
      )}
      <label className="flex h-11 items-center gap-2 rounded-full border border-border bg-muted px-4 text-sm focus-within:border-primary">
        <Search size={16} className="text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar: café, consola, perro…"
          aria-label="Buscar ícono"
          className="w-full bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
      </label>
      {!query && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Áreas">
          {[ALL, ...STAMP_AREAS].map(a => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={area === a}
              onClick={() => setArea(a)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                area === a
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      )}
      <div className="grid max-h-60 grid-cols-5 gap-x-2 gap-y-3 overflow-y-auto pr-1 sm:grid-cols-7 md:grid-cols-5">
        {icons.map(i => {
          const v = `${STAMP_PREFIX}${i.key}`
          const active = value === v
          return (
            <button
              key={i.key}
              type="button"
              onClick={() => onChange(v)}
              aria-label={i.label}
              aria-pressed={active}
              title={i.label}
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                  active ? 'border-primary bg-accent text-primary' : 'border-border text-foreground hover:border-foreground/30'
                }`}
              >
                <StampIcon value={v} size={22} />
              </span>
              <span className={`w-full truncate text-center text-[10.5px] ${active ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>
                {i.label}
              </span>
            </button>
          )
        })}
        {icons.length === 0 && (
          <p className="col-span-full py-4 text-center text-sm text-muted-foreground">No encontramos ese ícono.</p>
        )}
      </div>
    </div>
  )
}
