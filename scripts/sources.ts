import type { Point } from '../src/types.ts'
import { normalize } from './transform.ts'

export const HISTORY_START = '2003-01-01'

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      if (attempt === 4) {
        const cause = err instanceof Error && err.cause instanceof Error ? ` (${err.cause.message})` : ''
        throw new Error(`${url}: ${err instanceof Error ? err.message : err}${cause}`)
      }
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
    }
  }
}

/** Cada URL é baixada uma única vez por execução, mesmo quando várias séries dependem dela. */
function once<T>(load: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const cache = new Map<string, Promise<T>>()
  return (key) => {
    let hit = cache.get(key)
    if (!hit) cache.set(key, (hit = load(key)))
    return hit
  }
}

interface BcraResponse {
  metadata: { resultset: { count: number } }
  results: { detalle: { fecha: string; valor: number }[] }[]
}

export const bcraUrl = (id: string) => `https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/${id}`

export const bcra = once(async (id) => {
  const limit = 3000
  const points: Point[] = []
  for (let offset = 0; ; offset += limit) {
    const page = (await getJson(`${bcraUrl(id)}?desde=${HISTORY_START}&limit=${limit}&offset=${offset}`)) as BcraResponse
    const rows = page.results[0]?.detalle ?? []
    points.push(...rows.map((r): Point => [r.fecha, r.valor]))
    if (rows.length === 0 || offset + limit >= page.metadata.resultset.count) return normalize(points)
  }
})

export const datosUrl = (id: string) => `https://apis.datos.gob.ar/series/api/series/?ids=${id}`

export const datosGobAr = once(async (id) => {
  const page = (await getJson(`${datosUrl(id)}&start_date=${HISTORY_START}&limit=1000`)) as {
    data: [string, number | null][]
    count: number
  }
  if (page.count > page.data.length) throw new Error(`${id}: resposta truncada (${page.data.length} de ${page.count})`)
  return normalize(page.data.filter((p): p is Point => p[1] !== null))
})

export const argentinaDatosUrl = (path: string) => `https://api.argentinadatos.com/v1/${path}`
const argentinaDatos = once((path) => getJson(argentinaDatosUrl(path)))

export async function countryRisk(): Promise<Point[]> {
  const rows = (await argentinaDatos('finanzas/indices/riesgo-pais')) as { fecha: string; valor: number }[]
  return normalize(rows.filter((r) => r.fecha >= HISTORY_START).map((r) => [r.fecha, r.valor]))
}

/** Preço de venda. */
export async function dollar(house: string): Promise<Point[]> {
  const rows = (await argentinaDatos('cotizaciones/dolares')) as { casa: string; fecha: string; venta: number }[]
  return normalize(rows.filter((r) => r.casa === house && r.venta > 0).map((r) => [r.fecha, r.venta]))
}
