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

export function day(date: string, frequency: 'D' | 'M' = 'D'): string {
  const [y, m, d] = date.split('-')
  const month = MONTHS[Number(m) - 1]
  return frequency === 'M' ? `${month}/${y}` : `${d} ${month} ${y}`
}

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
