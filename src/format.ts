import type { Frequency } from './types.ts'

const cache = new Map<number, Intl.NumberFormat>()

export function num(value: number, decimals = 0): string {
  let f = cache.get(decimals)
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    cache.set(decimals, f)
  }
  return f.format(value)
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function day(date: string, frequency: Frequency = 'D'): string {
  const [y, m, d] = date.split('-')
  if (frequency === 'T') return `${Math.ceil(Number(m) / 3)}º tri/${y}`
  if (frequency === 'S') return `${Number(m) <= 6 ? 1 : 2}º sem/${y}`
  const month = MONTHS[Number(m) - 1]
  return frequency === 'M' ? `${month}/${y}` : `${d} ${month} ${y}`
}

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
