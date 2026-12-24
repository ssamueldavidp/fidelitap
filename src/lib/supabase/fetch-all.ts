// Supabase devuelve como máximo 1.000 filas por consulta y no avisa cuando recorta. Con negocios de
// 2.000 clientes (Pro) o más, contar o listar sin paginar da resultados incompletos.
const PAGE = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>

/**
 * Trae todas las filas, de a 1.000. `page` debe aplicar `.range(from, to)` y un `.order()` estable
 * (por ejemplo por id): sin orden fijo, una fila puede repetirse o perderse entre páginas.
 */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    all.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) return all
  }
}

/** Parte una lista de ids para `.in(...)`: cientos de ids juntos hacen una URL que el servidor rechaza. */
export function chunk<T>(items: T[], size = 100): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}
