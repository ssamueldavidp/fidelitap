// Regla de los premios multinivel, compartida por la web y la API de la app.
//
// Cada nivel pide una cantidad de sellos (1..MAX_STAMPS), distinta a la de los demás. Los
// niveles se ordenan de menor a mayor. Si el último nivel pide más sellos que el total de la
// tarjeta, el total sube hasta ese nivel: así la tarjeta siempre alcanza todos sus premios.

// Premios multinivel APAGADOS por ahora (decisión del 24 dic 2026). Con false:
// - Los editores (web y app) no muestran la opción y el servidor ignora los niveles que lleguen.
// - Los niveles ya guardados NO se borran (quedan en card_rewards), pero nadie los ve:
//   el cliente, Apple Wallet y Google Wallet muestran solo el premio de la tarjeta.
// Para volver a encenderlos basta con poner true (y en la app, mobile/lib/core/features.dart).
export const MULTI_LEVEL_ENABLED = false

export const MIN_STAMPS = 2
export const MAX_STAMPS = 20

export type Level = { stamps_required: number; reward_label: string; color: string }

export type NormalizedLevels =
  | { error: string }
  | { stampsRequired: number; levels: Level[]; adjusted: boolean }

export function normalizeLevels(stampsRequired: number, levels: Level[]): NormalizedLevels {
  const sorted = [...levels].sort((a, b) => a.stamps_required - b.stamps_required)
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i].stamps_required
    if (!Number.isInteger(n) || n < 1) {
      return { error: `Cada nivel necesita al menos 1 sello ("${sorted[i].reward_label || `nivel ${i + 1}`}").` }
    }
    if (n > MAX_STAMPS) {
      return {
        error: `El nivel "${sorted[i].reward_label || `nivel ${i + 1}`}" pide ${n} sellos y el máximo de una tarjeta es ${MAX_STAMPS}. Bájalo a ${MAX_STAMPS} o menos.`,
      }
    }
    if (i > 0 && n === sorted[i - 1].stamps_required) {
      return { error: `Dos niveles piden ${n} sellos. Cada nivel debe pedir una cantidad distinta.` }
    }
  }
  const last = sorted.length > 0 ? sorted[sorted.length - 1].stamps_required : 0
  const total = Math.max(stampsRequired, last, MIN_STAMPS)
  return { stampsRequired: total, levels: sorted, adjusted: total !== stampsRequired }
}
