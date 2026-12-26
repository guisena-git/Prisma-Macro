import type { Point } from '../src/types.ts'

export function monthEnd(date: string): string {
  const [y, m] = date.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

function nextMonthEnd(date: string): string {
  const [y, m] = date.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)
}

/** Ordena por data e remove datas repetidas (fica a última recebida). */
export function normalize(points: Point[]): Point[] {
  return [...new Map(points)].sort(([a], [b]) => (a < b ? -1 : 1))
}

export function toMonthEnd(points: Point[]): Point[] {
  return normalize(points.map(([d, v]) => [monthEnd(d), v]))
}

/** O datos.gob.ar data cada trimestre pelo primeiro dia dele; o site usa o último. */
export function toQuarterEnd(points: Point[]): Point[] {
  return normalize(points.map(([d, v]) => {
    const [y, m] = d.split('-').map(Number) as [number, number]
    return [new Date(Date.UTC(y, m + 2, 0)).toISOString().slice(0, 10), v]
  }))
}

/** Para séries datadas pelo dia seguinte ao fim do período. */
export function dayBefore(points: Point[]): Point[] {
  return normalize(points.map(([d, v]) => {
    const date = new Date(`${d}T00:00Z`)
    date.setUTCDate(date.getUTCDate() - 1)
    return [date.toISOString().slice(0, 10), v]
  }))
}

/** Lança erro se um valor já conferido não estiver na data esperada, sinal de que a fonte mudou a forma de datar. */
export function assertAnchor(points: Point[], [date, value]: Point): Point[] {
  const found = points.find(([d]) => d === date)?.[1]
  if (found === undefined || Math.abs(found - value) > 0.05)
    throw new Error(`esperava ${value} em ${date} e encontrei ${found ?? 'nada'}: a fonte pode ter mudado as datas`)
  return points
}

/** Soma dos últimos 12 meses. Exige 12 meses seguidos. */
export function rolling12(points: Point[]): Point[] {
  return points.flatMap(([d], i): Point[] => {
    const window = points.slice(i - 11, i + 1)
    if (i < 11 || monthsBetween(window[0]![0], d) !== 11) return []
    return [[d, sum(window.map(([, v]) => v))]]
  })
}

function monthsBetween(a: string, b: string): number {
  const [ya, ma] = a.split('-').map(Number) as [number, number]
  const [yb, mb] = b.split('-').map(Number) as [number, number]
  return (yb - ya) * 12 + mb - ma
}

/** Reescala para 100 na data dada. */
export function indexTo(points: Point[], date: string): Point[] {
  const base = points.find(([d]) => d === date)?.[1]
  if (!base) throw new Error(`sem valor em ${date} para servir de base`)
  return points.map(([d, v]) => [d, (v / base) * 100])
}

function byMonth(points: Point[]): Map<string, number[]> {
  const months = new Map<string, number[]>()
  for (const [d, v] of points) {
    const key = monthEnd(d)
    const list = months.get(key)
    if (list) list.push(v)
    else months.set(key, [v])
  }
  return months
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

export const monthlySum = (points: Point[]): Point[] =>
  [...byMonth(points)].map(([d, v]) => [d, sum(v)])

export const monthlyMean = (points: Point[]): Point[] =>
  [...byMonth(points)].map(([d, v]) => [d, sum(v) / v.length])

/** Variação % entre meses consecutivos. Meses sem o anterior são omitidos. */
export function monthlyChange(index: Point[]): Point[] {
  const out: Point[] = []
  for (let i = 1; i < index.length; i++) {
    const [prevDate, prev] = index[i - 1]!
    const [date, value] = index[i]!
    if (nextMonthEnd(prevDate) === date) out.push([date, (value / prev - 1) * 100])
  }
  return out
}

/**
 * Prolonga um índice mensal com as variações % publicadas depois do último mês dele.
 * O BCRA divulga a inflação do mês antes de o índice chegar ao datos.gob.ar.
 */
export function extendIndex(index: Point[], changes: Point[]): Point[] {
  const out = [...index]
  const rate = new Map(changes)
  for (;;) {
    const last = out.at(-1)
    if (!last) return out
    const date = nextMonthEnd(last[0])
    const change = rate.get(date)
    if (change === undefined) return out
    out.push([date, last[1] * (1 + change / 100)])
  }
}

/** Leva cada ponto mensal `months` meses para trás, até o mês em que ele foi medido. */
export function shiftBack(points: Point[], months: number): Point[] {
  return points.map(([d, v]) => {
    const [y, m] = d.split('-').map(Number) as [number, number]
    return [new Date(Date.UTC(y, m - months, 0)).toISOString().slice(0, 10), v]
  })
}

/** Média de cada mês com os dois anteriores. Exige três meses seguidos. */
export function rolling3(points: Point[]): Point[] {
  return points.flatMap(([d], i): Point[] => {
    const window = points.slice(i - 2, i + 1)
    if (i < 2 || monthsBetween(window[0]![0], d) !== 2) return []
    return [[d, sum(window.map(([, v]) => v)) / 3]]
  })
}

/** Leva valores nominais mensais a preços do último mês do índice. Meses sem índice são omitidos. */
export function deflate(nominal: Point[], index: Point[]): Point[] {
  const base = index.at(-1)?.[1]
  if (base === undefined) throw new Error('índice de preços vazio')
  const level = new Map(index)
  return nominal.flatMap(([d, v]): Point[] => {
    const l = level.get(d)
    return l === undefined ? [] : [[d, (v * base) / l]]
  })
}

/** Lança erro se a nova coleta parecer truncada ou inválida em relação ao arquivo atual. */
export function assertPlausible(next: Point[], previous?: Point[]): void {
  if (next.length === 0) throw new Error('a fonte devolveu uma série vazia')
  const bad = next.find(([d, v]) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(v))
  if (bad) throw new Error(`ponto inválido: ${JSON.stringify(bad)}`)
  if (!previous?.length) return
  if (next.at(-1)![0] < previous.at(-1)![0])
    throw new Error(`a série recuou de ${previous.at(-1)![0]} para ${next.at(-1)![0]}`)
  if (next.length < previous.length * 0.95)
    throw new Error(`a série encolheu de ${previous.length} para ${next.length} pontos`)
}
