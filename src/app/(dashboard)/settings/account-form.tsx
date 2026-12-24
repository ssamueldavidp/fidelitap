'use client'

import { useState } from 'react'
import { useFormState, useFormStatus } from 'react-dom'
import { saveAccountAction } from './actions'
import { MapPin, Building2, Tag, Check, AlertCircle, Loader2 } from '@/components/ui/icons'
import { BUSINESS_CATEGORIES } from '@/lib/business-categories'
import { COLOMBIA_DEPARTMENTS, citiesOf } from '@/lib/colombia'

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex items-center justify-center gap-2 bg-primary text-black font-bold rounded-xl py-2.5 text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors"
    >
      {pending ? <Loader2 size={14} className="animate-spin" /> : null}
      {pending ? 'Guardando...' : 'Guardar cambios'}
    </button>
  )
}

interface AccountFormProps {
  name: string
  address: string | null
  department: string | null
  city: string | null
  category: string | null
  description: string | null
  whatsapp: string | null
  instagram: string | null
  latitude: number | null
  longitude: number | null
}

const initial = { error: undefined, success: false }

export function AccountForm({ name, address, department, city, category, latitude, longitude, description, whatsapp, instagram }: AccountFormProps) {
  const [state, formAction] = useFormState(saveAccountAction, initial)
  const [dept, setDept] = useState(department ?? '')
  const [lat, setLat] = useState(latitude?.toString() ?? '')
  const [lng, setLng] = useState(longitude?.toString() ?? '')
  const [detecting, setDetecting] = useState(false)

  function detectLocation() {
    if (!navigator.geolocation) return
    setDetecting(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6))
        setLng(pos.coords.longitude.toFixed(6))
        setDetecting(false)
      },
      () => setDetecting(false)
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-5 max-w-md">
      {/* Nombre */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">
          <Building2 size={12} />
          Nombre del negocio
        </label>
        <input
          name="name"
          defaultValue={name}
          required
          minLength={2}
          maxLength={100}
          className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
        />
      </div>

      {/* Región: departamento y ciudad (filtro de Tiendas cercanas) */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">
          <MapPin size={12} />
          Región del negocio
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] text-muted-foreground mb-1">Departamento</p>
            <select
              name="department"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className="w-full bg-card border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
            >
              <option value="">Elige…</option>
              {COLOMBIA_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground mb-1">Ciudad o municipio</p>
            <input
              name="city"
              list="fidelitap-cities"
              defaultValue={city ?? ''}
              maxLength={80}
              placeholder={citiesOf(dept)[0] ?? 'Ciudad'}
              className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
            <datalist id="fidelitap-cities">
              {citiesOf(dept).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-1.5">Así te encuentran los clientes que buscan tiendas en su ciudad.</p>
      </div>

      {/* Dirección */}
      <div>
        <label className="text-xs font-bold text-muted-foreground mb-2 block uppercase tracking-wider">
          Dirección del local <span className="font-normal normal-case">(opcional)</span>
        </label>
        <input
          name="address"
          defaultValue={address ?? ''}
          maxLength={200}
          placeholder="Calle 123 # 45-67, Bogotá"
          className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
        />
      </div>

      {/* Perfil corto: lo ven los clientes en Tiendas cercanas */}
      <div>
        <label className="text-xs font-bold text-muted-foreground mb-2 block uppercase tracking-wider">
          Sobre tu tienda <span className="font-normal normal-case">(opcional, lo ven tus clientes en Tiendas cercanas)</span>
        </label>
        <textarea
          name="description"
          defaultValue={description ?? ''}
          maxLength={160}
          rows={2}
          placeholder="Café de especialidad y postres caseros, a una cuadra del parque."
          className="w-full resize-none bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            name="whatsapp"
            defaultValue={whatsapp ?? ''}
            inputMode="tel"
            maxLength={20}
            placeholder="WhatsApp: 300 123 4567"
            className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
          <input
            name="instagram"
            defaultValue={instagram ?? ''}
            maxLength={60}
            placeholder="Instagram: @tutienda"
            className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Categoría */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wider">
          <Tag size={12} />
          Categoría <span className="font-normal normal-case">(para aparecer en Tiendas cercanas, plan Pro+)</span>
        </label>
        <select
          name="category"
          defaultValue={category ?? ''}
          className="w-full bg-card border border-border rounded-xl px-4 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary"
        >
          <option value="">Sin categoría</option>
          {BUSINESS_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Ubicación GPS (geofencing) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
            <MapPin size={12} />
            Coordenadas GPS <span className="font-normal normal-case">(para notificaciones de proximidad)</span>
          </label>
          <button
            type="button"
            onClick={detectLocation}
            disabled={detecting}
            className="flex items-center gap-1 text-xs text-primary hover:underline disabled:opacity-50"
          >
            {detecting ? <Loader2 size={11} className="animate-spin" /> : <MapPin size={11} />}
            {detecting ? 'Detectando...' : 'Usar mi ubicación'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] text-muted-foreground mb-1">Latitud</p>
            <input
              name="latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="4.710989"
              className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <p className="text-[10px] text-muted-foreground mb-1">Longitud</p>
            <input
              name="longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="-74.072092"
              className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
            />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          La app móvil usará estas coordenadas para avisar a tus clientes cuando estén a 300m del local (plan Pro+).
        </p>
      </div>

      {state?.error && (
        <div className="flex items-center gap-2 text-red-400 text-sm bg-red-400/10 rounded-xl p-3">
          <AlertCircle size={14} />
          {state.error}
        </div>
      )}
      {state?.success && (
        <div className="flex items-center gap-2 text-green-400 text-sm bg-green-400/10 rounded-xl p-3">
          <Check size={14} />
          Cambios guardados correctamente
        </div>
      )}

      <SubmitButton />
    </form>
  )
}
