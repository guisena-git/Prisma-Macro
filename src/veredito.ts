import { day, num } from './format.ts'
import type { Point, SeriesFile } from './types.ts'

/** Regras da página "A Argentina melhorou com Milei?". Sem React, para poder ser testado no Node. */

export type StartId = 'antes' | 'pior' | 'ano'
export type Status = 'melhor' | 'pior' | 'igual'
export type Verdict = Status | 'misto' | 'contestado'

/** Os pontos de partida normais. O 'pior' fica fora daqui: só aparece no botão "Mas tem um truque...". */
export const STARTS: { id: StartId; label: string; why: string }[] = [
  {
    id: 'antes', label: 'Antes de Milei',
    why: 'É o ponto de partida padrão porque mostra o que mudou no governo inteiro. Usamos o último dado anterior à posse, em 10 de dezembro de 2023. A pobreza do INDEC só existe por semestre, então vale o 2º de 2023, que inclui as três primeiras semanas do governo.',
  },
  {
    id: 'ano', label: 'Há um ano',
    why: 'Compara com o mesmo período do ano anterior. Mostra a direção recente, mas esconde o que aconteceu nos dois primeiros anos de governo.',
  },
]

export const TRICK_WHY = 'Agora cada indicador é comparado com o pior dado dele no governo Milei, na data que aparece ao lado. Quem parte do fundo do poço quase sempre mostra melhora.'

/** Os posts e textos citados no truque. Números do INDEC no dia da publicação; os testes conferem com a série. */
export const POVERTY_CLAIM = {
  before: ['2023-12-31', 41.7], peak: ['2024-06-30', 52.9], then: ['2026-06-30', 32.3],
  post: 'https://x.com/LuisCaputoAR/status/2103205810708824503',
  report: 'https://www.infobae.com/economia/2026/09/24/que-dijo-caputo-tras-el-aumento-de-la-pobreza-y-la-indigencia-en-el-primer-semestre-de-2026/',
} as const
export const PRICE_CLAIM = {
  to: '2026-07-31', total: 328.8,
  post: 'https://x.com/revistaforum/status/2089736001216532829',
  report: 'https://revistaforum.com.br/economia/milei-inflacao-ipc/',
} as const

export interface Measure {
  id: string
  label: string
  /** Nome curto, para quando vários indicadores dividem uma linha. */
  short: string
  /** O que é, em linguagem comum. */
  explain: string
  better: 'sobe' | 'cai'
  /** Diferenças menores que esta contam como "quase igual". Em pontos ou em %, conforme `change`. */
  tolerance: number
  change: 'pontos' | '%' | 'valor'
  format: (v: number) => string
}

export interface Topic {
  id: string
  title: string
  question: string
  measures: Measure[]
  /** Quando os indicadores medem a mesma coisa e discordam, o tema é contestado, e não misto. */
  sameThing?: boolean
  note?: string
}

const pct = (v: number) => `${num(v, 1)}%`

export const TOPICS: Topic[] = [
  {
    id: 'precos', title: 'Preços', question: 'E os preços?',
    measures: [
      { id: 'inflacao-12m', short: 'Em 12 meses', label: 'Inflação em 12 meses', explain: 'Quanto os preços subiram em um ano.', better: 'cai', tolerance: 1, change: 'pontos', format: pct },
      { id: 'inflacao-mensal', short: 'No mês', label: 'Inflação no mês', explain: 'Quanto os preços subiram em um mês.', better: 'cai', tolerance: 0.3, change: 'pontos', format: pct },
    ],
  },
  {
    id: 'pobreza', title: 'Pobreza', question: 'E a pobreza?', sameThing: true,
    note: 'O INDEC é o IBGE argentino. A UCA, uma universidade católica, usa a mesma cesta de compras em outra pesquisa, menor e com mais periferias.',
    measures: [
      // O INDEC considerou 0,7 ponto não significativo e 4,1 significativo; a amostra da UCA é menor.
      { id: 'pobreza', short: 'INDEC', label: 'Medição oficial, do INDEC', explain: 'Pessoas em lares cuja renda não paga uma cesta básica de alimentos e serviços.', better: 'cai', tolerance: 2, change: 'pontos', format: pct },
      { id: 'pobreza-uca', short: 'UCA', label: 'Medição da UCA', explain: 'A mesma pergunta, feita por uma universidade.', better: 'cai', tolerance: 2, change: 'pontos', format: pct },
    ],
  },
  {
    id: 'trabalho', title: 'Trabalho e renda', question: 'E o trabalho e a renda?',
    note: 'Faltam aqui os informais e os aposentados. O motivo está em “O que ainda não dá para saber”.',
    measures: [
      { id: 'desemprego', short: 'Desemprego', label: 'Desemprego', explain: 'De cada 100 pessoas que trabalham ou procuram trabalho, quantas não encontram.', better: 'cai', tolerance: 0.5, change: 'pontos', format: pct },
      { id: 'salario-real', short: 'Salário', label: 'Poder de compra do salário formal', explain: 'Salário com carteira no setor privado, descontada a inflação. Novembro de 2023 vale 100.', better: 'sobe', tolerance: 1, change: '%', format: (v) => num(v, 1) },
      { id: 'emprego-formal', short: 'Vagas', label: 'Vagas formais no setor privado', explain: 'Empregados com carteira.', better: 'sobe', tolerance: 0.5, change: '%', format: (v) => `${num(v, 2)} mi` },
    ],
  },
  {
    id: 'contas', title: 'Contas do país', question: 'E as contas do país?',
    measures: [
      { id: 'resultado-fiscal', short: 'Fiscal', label: 'Resultado do governo em 12 meses', explain: 'O que o governo arrecadou menos o que gastou, incluindo juros. Negativo é déficit. Em pesos, já descontada a inflação.', better: 'sobe', tolerance: 1, change: 'valor', format: (v) => `${v < 0 ? '−' : ''}${num(Math.abs(v), 1)} ${Math.abs(v) < 2 ? 'trilhão' : 'trilhões'}` },
      { id: 'pib', short: 'PIB', label: 'Tamanho da economia (PIB)', explain: 'Tudo o que o país produz. O 3º trimestre de 2023 vale 100.', better: 'sobe', tolerance: 0.5, change: '%', format: (v) => num(v, 1) },
      { id: 'investimento', short: 'Investimento', label: 'Investimento', explain: 'Gasto em máquinas e obras, que ajuda a economia a crescer depois. O 3º trimestre de 2023 vale 100.', better: 'sobe', tolerance: 2, change: '%', format: (v) => num(v, 1) },
      { id: 'reservas-brutas', short: 'Reservas', label: 'Reservas brutas em dólar', explain: 'Dólares no Banco Central, sem descontar o que ele deve. Parte veio de empréstimos.', better: 'sobe', tolerance: 2, change: '%', format: (v) => `US$ ${num(v / 1000, 1)} bi` },
    ],
  },
]

export const EXTRA_IDS = ['ipc', 'risco-pais']
export const SERIES_IDS = [...TOPICS.flatMap((t) => t.measures.map((m) => m.id)), ...EXTRA_IDS]

const INAUGURATION = '2023-12-10'

export interface Comparison {
  from: Point
  to: Point
  status: Status
  /** O ponto de partida é o próprio dado mais recente. */
  isNow: boolean
}

export function startPoint(file: SeriesFile, start: StartId, better: 'sobe' | 'cai'): Point {
  const { points, frequency } = file
  const last = points.at(-1)!
  // O semestre da posse terminou três semanas depois dela; é o mais próximo de "antes".
  const cut = frequency === 'S' ? '2023-12-31' : INAUGURATION
  const before = points.findLast(([d]) => (frequency === 'S' ? d <= cut : d < cut))
  if (!before) throw new Error(`${file.id}: sem dado anterior à posse`)
  if (start === 'antes') return before
  if (start === 'ano') {
    const date = `${Number(last[0].slice(0, 4)) - 1}${last[0].slice(4)}`
    return points.findLast(([d]) => d <= date) ?? before
  }
  const during = points.filter(([d]) => d > before[0])
  // No empate fica o mais recente.
  return during.reduce((worst, p) => ((better === 'cai' ? p[1] >= worst[1] : p[1] <= worst[1]) ? p : worst))
}

export function difference(measure: Measure, from: number, to: number): number {
  return measure.change === '%' ? (to / from - 1) * 100 : to - from
}

export function compare(file: SeriesFile, measure: Measure, start: StartId): Comparison {
  const from = startPoint(file, start, measure.better)
  const to = file.points.at(-1)!
  const isNow = from[0] === to[0]
  const diff = difference(measure, from[1], to[1])
  const gain = measure.better === 'sobe' ? diff : -diff
  const status: Status = isNow ? 'pior' : Math.abs(diff) < measure.tolerance ? 'igual' : gain > 0 ? 'melhor' : 'pior'
  return { from, to, status, isNow }
}

export function verdict(statuses: Status[], sameThing = false): Verdict {
  if (new Set(statuses).size === 1) return statuses[0]!
  return sameThing ? 'contestado' : 'misto'
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  melhor: 'Melhorou', pior: 'Piorou', igual: 'Quase igual', misto: 'Misto', contestado: 'Contestado',
}

/** "Caiu 9,4 pontos", "Subiu 2,1%", "Está no pior ponto do governo". */
export function changeText(measure: Measure, c: Comparison): string {
  if (c.isNow) return 'Está agora no pior ponto do governo'
  const diff = difference(measure, c.from[1], c.to[1])
  if (measure.change === 'valor') {
    if (c.from[1] < 0 && c.to[1] >= 0) return 'Saiu do déficit para uma sobra'
    if (c.from[1] >= 0 && c.to[1] < 0) return 'Saiu de uma sobra para o déficit'
    return `${diff > 0 ? 'Subiu' : 'Caiu'} ${measure.format(Math.abs(diff))}`
  }
  const size = `${num(Math.abs(diff), 1)}${measure.change === '%' ? '%' : Math.abs(diff) < 2 ? ' ponto' : ' pontos'}`
  if (c.status === 'igual') return `Mudou pouco: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${size}`
  return `${diff > 0 ? 'Subiu' : 'Caiu'} ${size}`
}

/** Variações do fim da série enquanto forem quedas, da mais antiga para a mais recente. */
export function fallingStreak(points: Point[]): { date: string; change: number }[] {
  const out: { date: string; change: number }[] = []
  for (let i = points.length - 1; i > 0; i--) {
    const change = (points[i]![1] / points[i - 1]![1] - 1) * 100
    if (change >= 0) break
    out.unshift({ date: points[i]![0], change })
  }
  return out
}

const join = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`)
const NUMBERS = ['', '', 'dois', 'três', 'quatro', 'cinco', 'seis']

export type Files = Record<string, SeriesFile>

const measureOf = (id: string) => TOPICS.flatMap((t) => t.measures).find((m) => m.id === id)!
export const sinceBefore = (files: Files, id: string) => compare(files[id]!, measureOf(id), 'antes')

/** A resposta em uma frase, sempre em relação a antes de Milei. Cada trecho só aparece se os dados o sustentam. */
export function answer(files: Files): string {
  const status = (id: string) => sinceBefore(files, id).status
  const streak = fallingStreak(files['pib']!.points).length
  const good = [
    status('inflacao-12m') === 'melhor' && 'a inflação caiu muito',
    status('pobreza') === 'melhor' && 'a pobreza oficial está abaixo de 2023',
  ].filter((s) => s !== false)
  const bad = [
    streak >= 2 && `a economia encolheu nos últimos ${NUMBERS[streak] ?? streak} trimestres`,
    status('desemprego') === 'pior' && 'o desemprego subiu',
  ].filter((s) => s !== false)
  const text = [join(good), join(bad)].filter(Boolean).join(', mas ')
  if (!text) return 'Os principais indicadores estão perto do nível de antes de Milei.'
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`
}

/** Argumentos de cada lado. Um argumento some se os dados deixarem de sustentá-lo. */
export function argumentsFor(files: Files): { better: string[]; worse: string[] } {
  const show = (id: string, wanted: Status, text: (from: string, to: string, c: Comparison) => string) => {
    const m = measureOf(id)
    const c = sinceBefore(files, id)
    return c.status === wanted ? [text(m.format(c.from[1]), m.format(c.to[1]), c)] : []
  }
  const streak = fallingStreak(files['pib']!.points)
  const uca = sinceBefore(files, 'pobreza-uca')
  const drop = (c: Comparison) => num(Math.abs(c.to[1] / c.from[1] - 1) * 100, 0)
  return {
    better: [
      ...show('inflacao-12m', 'melhor', (a, b) => `A inflação em 12 meses caiu de ${a} para ${b}.`),
      ...show('pobreza', 'melhor', (a, b) => `A pobreza oficial caiu de ${a} para ${b} das pessoas.`),
      ...show('resultado-fiscal', 'melhor', (_a, _b, c) =>
        c.to[1] >= 0 ? 'O governo gastava mais do que arrecadava. Nos últimos 12 meses, sobrou dinheiro.' : 'O déficit do governo diminuiu.'),
    ],
    worse: [
      ...show('desemprego', 'pior', (a, b) => `O desemprego subiu de ${a} para ${b}.`),
      ...show('emprego-formal', 'pior', (_a, _b, c) => `Há ${num((c.from[1] - c.to[1]) * 1000)} mil vagas formais a menos no setor privado.`),
      ...(streak.length >= 2
        ? [`O PIB encolheu ${join(streak.map((s) => `${num(-s.change, 1)}% no ${day(s.date, 'T').replace(' tri/', ' trimestre de ')}`))}.`]
        : []),
      ...show('investimento', 'pior', (_a, _b, c) => `O investimento está ${drop(c)}% menor.`),
      ...(uca.status !== 'melhor' ? [`Na medição da UCA, a pobreza quase não saiu do lugar: era ${pct(uca.from[1])} e está em ${pct(uca.to[1])}.`] : []),
    ],
  }
}
