import { useEffect, useState } from 'react'
import type { Manifest, Point, SeriesFile } from './types.ts'

const cache = new Map<string, Promise<unknown>>()

function load<T>(name: string): Promise<T> {
  let hit = cache.get(name)
  if (!hit) {
    hit = fetch(`${import.meta.env.BASE_URL}data/${name}`).then((res) => {
      if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
      return res.json()
    })
    hit.catch(() => cache.delete(name))
    cache.set(name, hit)
  }
  return hit as Promise<T>
}

type State<T> = { data?: T; error?: string }

function useAsync<T>(key: string, run: () => Promise<T>): State<T> {
  const [state, setState] = useState<State<T> & { key?: string }>({})
  useEffect(() => {
    let live = true
    run().then(
      (data) => live && setState({ key, data }),
      (err: unknown) => live && setState({ key, error: err instanceof Error ? err.message : String(err) }),
    )
    return () => {
      live = false
    }
    // `key` identifica tudo o que `run` busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : {}
}

export const useManifest = () => useAsync('index.json', () => load<Manifest>('index.json'))

export const useSeries = (ids: string[]) =>
  useAsync(ids.join(), () => Promise.all(ids.map((id) => load<SeriesFile>(`${id}.json`))))

export const RANGES = [
  { id: '1a', label: '1 ano', years: 1 },
  { id: '3a', label: '3 anos', years: 3 },
  { id: '5a', label: '5 anos', years: 5 },
  { id: 'tudo', label: 'Tudo', years: undefined },
] as const
export type RangeId = (typeof RANGES)[number]['id']

/** Primeira data do período, contada a partir da última coleta. */
export function rangeStart(range: RangeId, checkedAt: string): string {
  const years = RANGES.find((r) => r.id === range)?.years
  if (!years) return '0000-00-00'
  return `${Number(checkedAt.slice(0, 4)) - years}${checkedAt.slice(4, 10)}`
}

export const since = (points: Point[], start: string) => points.filter(([d]) => d >= start)

/** Valor mais recente até `date`, inclusive. */
export const valueAt = (points: Point[], date: string) => points.findLast(([d]) => d <= date)

export function lastOfMonth(points: Point[]): Point[] {
  const months = new Map<string, Point>()
  for (const p of points) months.set(p[0].slice(0, 7), p)
  return [...months].map(([m, [, v]]) => [`${m}-01`, v])
}

/**
 * Reescala as séries para 100 na primeira data que todas têm em comum.
 * Se alguma for mensal, todas passam a usar o último valor de cada mês.
 */
export function rebase(files: SeriesFile[], start: string): { base?: string; monthly: boolean; lines: Point[][] } {
  const monthly = files.some((f) => f.frequency === 'M')
  const cut = files.map((f) => since(f.points, start)).map((p) => (monthly ? lastOfMonth(p) : p))
  const sets = cut.slice(1).map((p) => new Set(p.map(([d]) => d)))
  const base = cut[0]?.find(([d]) => sets.every((s) => s.has(d)))?.[0]
  if (!base) return { monthly, lines: files.map(() => []) }
  const lines = cut.map((points) => {
    const first = points.find(([d]) => d === base)![1]
    return points.filter(([d]) => d >= base).map(([d, v]): Point => [d, (v / first) * 100])
  })
  return { base, monthly, lines }
}
