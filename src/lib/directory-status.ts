import { isProPlan } from '@/lib/plan-features'

// Qué le falta a un negocio para salir en "Tiendas cercanas" (app y /tiendas).
// Las dos primeras condiciones son las mismas que aplica queryDirectory()
// (src/lib/directory.ts); las demás no bloquean, pero sin ellas casi nadie te encuentra.
export type DirectoryCheck = {
  key: 'plan' | 'card' | 'location' | 'city' | 'category'
  label: string
  hint: string
  done: boolean
  required: boolean
  href: string
  cta: string
}

export type DirectoryStatusInput = {
  plan: string
  subscriptionStatus: string | null
  hasLiveCard: boolean
  latitude: number | null
  longitude: number | null
  city: string | null
  category: string | null
}

export function getDirectoryStatus(b: DirectoryStatusInput) {
  const planOk = isProPlan(b.plan) && b.subscriptionStatus === 'active'
  const checks: DirectoryCheck[] = [
    {
      key: 'plan',
      label: 'Plan Pro o Premium activo',
      hint: 'Tiendas cercanas viene incluido desde el plan Pro.',
      done: planOk,
      required: true,
      href: '/settings?tab=suscripcion',
      cta: 'Ver planes',
    },
    {
      key: 'card',
      label: 'Una tarjeta activa',
      hint: 'Es lo que los clientes ven y activan desde el directorio.',
      done: b.hasLiveCard,
      required: true,
      href: '/cards',
      cta: 'Mis tarjetas',
    },
    {
      key: 'location',
      label: 'Ubicación en el mapa',
      hint: 'Para salirle a quien está cerca, ordenado por distancia.',
      done: b.latitude != null && b.longitude != null,
      required: false,
      href: '/settings#datos-negocio',
      cta: 'Fijar ubicación',
    },
    {
      key: 'city',
      label: 'Ciudad',
      hint: 'Para salir cuando busquen tiendas en tu ciudad.',
      done: !!b.city,
      required: false,
      href: '/settings#datos-negocio',
      cta: 'Elegir ciudad',
    },
    {
      key: 'category',
      label: 'Categoría del negocio',
      hint: 'Para salir en los filtros (Cafetería, Barbería, Gimnasio…).',
      done: !!b.category,
      required: false,
      href: '/settings#datos-negocio',
      cta: 'Elegir categoría',
    },
  ]
  const listed = checks.filter((c) => c.required).every((c) => c.done)
  const doneCount = checks.filter((c) => c.done).length
  return { checks, listed, doneCount, total: checks.length, planOk }
}
