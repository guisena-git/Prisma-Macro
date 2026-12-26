import { day, num } from './format.ts'
import type { Point, SeriesFile } from './types.ts'

/** Regras da página "A Argentina melhorou com Milei?". Sem React, para poder ser testado no Node. */

export type StartId = 'antes' | 'ano'
export type Status = 'melhor' | 'pior' | 'igual'
export type Verdict = Status | 'misto' | 'divergem'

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

/** Os dois lados do botão "Mas tem um truque...". */
export type Side = 'amo' | 'odeio'
export const SIDES: { id: Side; label: string }[] = [
  { id: 'amo', label: 'Eu amo o Milei' },
  { id: 'odeio', label: 'Eu odeio o Milei' },
]

/** Os posts e textos citados no truque. Números do INDEC no dia da publicação; os testes conferem com a série. */
export const POVERTY_CLAIM = {
  before: ['2023-12-31', 41.7], peak: ['2024-06-30', 52.9], low: ['2025-12-31', 28.2], then: ['2026-06-30', 32.3],
  post: 'https://x.com/LuisCaputoAR/status/2103205810708824503',
  critic: 'https://www.brasil247.com/america-latina/em-tres-anos-milei-mergulha-a-argentina-na-pobreza/',
  report: 'https://www.infobae.com/economia/2026/09/24/que-dijo-caputo-tras-el-aumento-de-la-pobreza-y-la-indigencia-en-el-primer-semestre-de-2026/',
} as const
/** Exercício da UCA que corrige a melhora na captação de renda da pesquisa do INDEC: queda da pobreza do 2º tri de 2023 ao 2º tri de 2026, em pontos.
 * `full`: com a renda e também a cesta corrigidas (p. 10 e 12), a queda na versão moderada (V1) e a alta na mais exigente (V2). */
export const POVERTY_DOUBT = {
  official: 6.9, adjusted: 2.0, full: { fall: 0.2, rise: 1.6, page: 12 },
  report: 'https://wadmin.uca.edu.ar/public/ckeditor/Observatorio%20Deuda%20Social/Presentaciones/2026/Observatorio_Nota_Pobreza_oficial_revision.pdf',
} as const
/**
 * Pobreza no 3º trimestre, estimada com a mesma pesquisa do INDEC, enquanto a taxa oficial só vai até junho. Vale só para "Há um ano".
 * Deixa de valer sozinha quando sair a taxa oficial do 2º semestre (31/03/2027). Em 04/02/2027 saem os microdados do trimestre: conferir o 32%.
 */
export const POVERTY_RECENT = {
  official: '2026-06-30', from: 26.9, to: 32,
  fromReport: 'https://www.infobae.com/economia/2026/02/05/el-gobierno-aseguro-que-la-pobreza-se-redujo-a-269-en-el-tercer-trimestre-de-2025/',
  toReport: 'https://www.lanacion.com.ar/economia/tras-la-polemica-estiman-que-la-pobreza-habria-vuelto-a-aumentar-en-la-argentina-nid23122026/',
} as const
/** Fontes do debate sobre o salário dos informais. Renda média mensal dos assalariados com e sem desconto para a aposentadoria, em pesos. */
export const INFORMAL_DEBATE = {
  real: 'https://chequeado.com/el-explicador/dia-del-trabajador-lo-que-dice-y-lo-que-omite-el-presidente-milei-sobre-salarios-y-empleo/',
  formal: 1433794, informal: 706204,
  income: 'https://www.indec.gob.ar/uploads/informesdeprensa/ingresos2trim26B36ABAB2C6.pdf',
} as const

export interface Measure {
  id: string
  label: string
  /** Nome curto, para quando vários indicadores dividem uma linha. */
  short: string
  /** Nome com artigo, para entrar no meio de uma frase. */
  named: string
  /** O que é, em linguagem comum. */
  explain: string
  better: 'sobe' | 'cai'
  /** Diferenças menores que esta contam como "quase igual". Em pontos ou em %, conforme `change`. */
  tolerance: number
  change: 'pontos' | '%' | 'valor'
  format: (v: number) => string
  /** Medido uma vez por ano, em meses que variam: mostra só o ano. */
  yearly?: boolean
  /** Sem ajuste sazonal: só se compara com o mesmo período do ano. */
  seasonal?: boolean
  /** A direção é clara, mas o tamanho da mudança é discutido. */
  disputed?: boolean
}

export interface Topic {
  id: string
  title: string
  question: string
  measures: Measure[]
  /** Outra medição da mesma coisa. O veredito segue a oficial, mas vira "Fontes divergem" se esta mostrar uma mudança clara que a oficial não mostra, ou a acompanha se uma estimativa mais recente a confirmar. */
  other?: Measure
  note?: string
}

const pct = (v: number) => `${num(v, 1)}%`

export const TOPICS: Topic[] = [
  {
    id: 'precos', title: 'Preços', question: 'E os preços?',
    measures: [
      { id: 'inflacao-12m', named: 'a inflação em 12 meses', short: 'Em 12 meses', label: 'Inflação em 12 meses', explain: 'Quanto os preços subiram em um ano.', better: 'cai', tolerance: 1, change: 'pontos', format: pct },
      { id: 'inflacao-mensal', named: 'a inflação do mês', short: 'No mês', label: 'Inflação no mês', explain: 'Quanto os preços subiram em um mês.', better: 'cai', tolerance: 0.3, change: 'pontos', format: pct },
    ],
  },
  {
    id: 'pobreza', title: 'Pobreza', question: 'E a pobreza?',
    measures: [
      // O INDEC considerou 0,7 ponto não significativo e 4,1 significativo.
      { id: 'pobreza', named: 'a pobreza oficial', short: 'INDEC', label: 'Medição oficial, do INDEC', explain: 'Pessoas em lares cuja renda não paga uma cesta básica de alimentos e serviços. O INDEC é o IBGE argentino.', better: 'cai', tolerance: 2, change: 'pontos', format: pct },
    ],
    other: {
      id: 'pobreza-uca', named: 'a pobreza medida pela UCA', short: 'UCA', label: 'Medição da UCA', explain: 'A mesma pergunta, feita uma vez por ano por uma universidade católica, com amostra menor e mais periferias. Diferenças de até 2,2 pontos cabem na margem de erro.', better: 'cai',
      // Erro amostral do relatório: ±1,3 ponto até 2023 e ±1,8 desde 2024. Na diferença entre dois anos, cerca de 2,2.
      tolerance: 2.2, change: 'pontos', format: pct, yearly: true,
    },
  },
  {
    id: 'trabalho', title: 'Trabalho e renda', question: 'E o trabalho e a renda?',
    note: 'Faltam aqui os aposentados. O motivo está em “O que ainda não dá para saber”.',
    measures: [
      { id: 'desemprego', named: 'o desemprego', short: 'Desemprego', label: 'Desemprego', explain: 'De cada 100 pessoas que trabalham ou procuram trabalho, quantas não encontram.', better: 'cai', tolerance: 0.5, change: 'pontos', format: pct, seasonal: true },
      { id: 'salario-real', named: 'o salário formal', short: 'Salário', label: 'Poder de compra do salário formal', explain: 'Salário com carteira no setor privado, descontada a inflação. Novembro de 2023 vale 100.', better: 'sobe', tolerance: 1, change: '%', format: (v) => num(v, 1) },
      { id: 'salario-informal', named: 'o salário dos informais', short: 'Informais', label: 'Salário dos informais', explain: 'Quanto ganha por hora o empregado sem carteira, descontada a inflação. Média de três meses, até o mês indicado. Setembro a novembro de 2023 vale 100.', better: 'sobe', tolerance: 2, change: '%', format: (v) => num(v, 1), disputed: true },
      { id: 'emprego-formal', named: 'as vagas formais', short: 'Vagas', label: 'Vagas formais no setor privado', explain: 'Empregados com carteira.', better: 'sobe', tolerance: 0.5, change: '%', format: (v) => `${num(v, 2)} mi` },
    ],
  },
  {
    id: 'contas', title: 'Contas do país', question: 'E as contas do país?',
    measures: [
      { id: 'resultado-fiscal', named: 'o resultado do governo', short: 'Fiscal', label: 'Resultado do governo em 12 meses', explain: 'O que o governo arrecadou menos o que gastou, incluindo juros. Negativo é déficit. Em pesos, já descontada a inflação.', better: 'sobe', tolerance: 1, change: 'valor', format: (v) => `${v < 0 ? '−' : ''}${num(Math.abs(v), 1)} ${Math.abs(v) < 2 ? 'trilhão' : 'trilhões'}` },
      { id: 'pib', named: 'o PIB', short: 'PIB', label: 'Tamanho da economia (PIB)', explain: 'Tudo o que o país produz. O 3º trimestre de 2023 vale 100.', better: 'sobe', tolerance: 0.5, change: '%', format: (v) => num(v, 1) },
      { id: 'investimento', named: 'o investimento', short: 'Investimento', label: 'Investimento', explain: 'Gasto em máquinas e obras, que ajuda a economia a crescer depois. O 3º trimestre de 2023 vale 100.', better: 'sobe', tolerance: 2, change: '%', format: (v) => num(v, 1) },
      { id: 'reservas-brutas', named: 'as reservas brutas em dólar', short: 'Reservas', label: 'Reservas brutas em dólar', explain: 'Dólares no Banco Central, sem descontar o que ele deve. Parte veio de empréstimos.', better: 'sobe', tolerance: 2, change: '%', format: (v) => `US$ ${num(v / 1000, 1)} bi` },
    ],
  },
]

export const EXTRA_IDS = ['ipc', 'risco-pais']
export const SERIES_IDS = [...TOPICS.flatMap((t) => [...t.measures, ...(t.other ? [t.other] : [])].map((m) => m.id)), ...EXTRA_IDS]

const INAUGURATION = '2023-12-10'

export interface Comparison {
  from: Point
  to: Point
  status: Status
}

export function startPoint(file: SeriesFile, start: StartId): Point {
  const { points, frequency } = file
  const last = points.at(-1)!
  // O semestre da posse terminou três semanas depois dela; é o mais próximo de "antes".
  const cut = frequency === 'S' ? '2023-12-31' : INAUGURATION
  const before = points.findLast(([d]) => (frequency === 'S' ? d <= cut : d < cut))
  if (!before) throw new Error(`${file.id}: sem dado anterior à posse`)
  if (start === 'antes') return before
  const date = `${Number(last[0].slice(0, 4)) - 1}${last[0].slice(4)}`
  return points.findLast(([d]) => d <= date) ?? before
}

export function difference(measure: Measure, from: number, to: number): number {
  return measure.change === '%' ? (to / from - 1) * 100 : to - from
}

function compareFrom(measure: Measure, from: Point, to: Point): Comparison {
  const diff = difference(measure, from[1], to[1])
  const gain = measure.better === 'sobe' ? diff : -diff
  const status: Status = Math.abs(diff) < measure.tolerance ? 'igual' : gain > 0 ? 'melhor' : 'pior'
  return { from, to, status }
}

export const compare = (file: SeriesFile, measure: Measure, start: StartId): Comparison =>
  compareFrom(measure, startPoint(file, start), file.points.at(-1)!)

/** Seis meses. Menos que isso entre as duas datas já não é uma comparação do governo. */
const MIN_DAYS = 180

/**
 * A data que mais ajuda um lado: o pior dado para quem ama, o melhor para quem odeia. A regra é a mesma para os dois.
 * Vale qualquer data desde o último dado antes de Milei. No empate fica a mais recente.
 */
export function handpicked(file: SeriesFile, measure: Measure, side: Side): Comparison {
  const to = file.points.at(-1)!
  const before = startPoint(file, 'antes')
  const options = file.points.filter(([d]) =>
    d >= before[0] && Date.parse(to[0]) - Date.parse(d) >= MIN_DAYS * 86_400_000 && (!measure.seasonal || d.slice(5) === to[0].slice(5)))
  const highest = (measure.better === 'cai') === (side === 'amo')
  const from = options.reduce((best, p) => ((highest ? p[1] >= best[1] : p[1] <= best[1]) ? p : best), options[0] ?? before)
  return compareFrom(measure, from, to)
}

/** O que a estimativa mais recente mostra, se ela ainda for mais nova que o dado oficial. */
export function recentStatus(topic: Topic, file: SeriesFile, start: StartId): Status | undefined {
  if (topic.id !== 'pobreza' || start !== 'ano' || file.points.at(-1)![0] !== POVERTY_RECENT.official) return undefined
  const diff = POVERTY_RECENT.to - POVERTY_RECENT.from
  return Math.abs(diff) < topic.measures[0]!.tolerance ? 'igual' : diff > 0 ? 'pior' : 'melhor'
}

export function verdict(statuses: Status[], other?: Status, recent?: Status): Verdict {
  // A oficial está parada, e a outra medição e a estimativa mais recente mudaram para o mesmo lado.
  if (other && other !== 'igual' && other === recent && statuses.every((s) => s === 'igual')) return other
  if (other && other !== 'igual' && !statuses.includes(other)) return 'divergem'
  if (new Set(statuses).size === 1) return statuses[0]!
  return 'misto'
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  melhor: 'Melhorou', pior: 'Piorou', igual: 'Quase igual', misto: 'Misto', divergem: 'Fontes divergem',
}

/** "Caiu 9,4 pontos", "Subiu 2,1%", "Mudou pouco: +0,7 ponto". */
export function changeText(measure: Measure, c: Comparison): string {
  const diff = difference(measure, c.from[1], c.to[1])
  if (measure.change === 'valor') {
    // Quando troca de sinal, a diferença sozinha não diz que o déficit virou sobra, ou o contrário.
    if (c.from[1] < 0 !== c.to[1] < 0) return `De ${measure.format(c.from[1])} para ${measure.format(c.to[1])}`
    return `${diff > 0 ? 'Subiu' : 'Caiu'} ${measure.format(Math.abs(diff))}`
  }
  const size = `${num(Math.abs(diff), 1)}${measure.change === '%' ? '%' : Math.abs(diff) < 2 ? ' ponto' : ' pontos'}`
  if (c.status === 'igual') return `Mudou pouco: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${size}`
  return `${diff > 0 ? 'Subiu' : 'Caiu'} ${size}`
}

/** A ressalva logo abaixo do veredito, quando há duas medições da mesma coisa. Se elas divergem, o veredito já diz. */
export function doubt(official: { status: Status; fell: boolean }, other: Status, recent?: Status): string | undefined {
  if (official.status === 'igual' && other !== 'igual' && other === recent) {
    return `O dado oficial, até junho, ${official.fell ? 'caiu' : 'subiu'} pouco. Medições mais recentes mostram ${other === 'pior' ? 'alta' : 'queda'} clara.`
  }
  if (other !== 'igual' && official.status !== other) return undefined
  if (official.status === 'igual') return 'As duas medições veem estabilidade.'
  return `O tamanho da ${official.fell ? 'queda' : 'alta'} é discutido.`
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

export type Files = Record<string, SeriesFile>

const measureOf = (id: string) => TOPICS.flatMap((t) => [...t.measures, ...(t.other ? [t.other] : [])]).find((m) => m.id === id)!
export const sinceBefore = (files: Files, id: string) => compare(files[id]!, measureOf(id), 'antes')

/** A resposta em uma frase, sempre em relação a antes de Milei. Cada trecho só aparece se os dados o sustentam. */
export function answer(files: Files): string {
  const status = (id: string) => sinceBefore(files, id).status
  const good = [
    status('inflacao-12m') === 'melhor' && 'a inflação caiu muito',
    status('pobreza') === 'melhor' && 'a pobreza oficial diminuiu',
  ].filter((s) => s !== false)
  const bad = [
    status('desemprego') === 'pior' && 'o desemprego subiu',
    status('investimento') === 'pior' && 'o investimento caiu',
  ].filter((s) => s !== false)
  const text = [join(good), join(bad)].filter(Boolean).join('. Mas ')
  if (!text) return 'Os principais indicadores estão perto do nível de antes de Milei.'
  return `Desde antes de Milei, ${text}.`
}

/** O exemplo que leva do "o quê" ao "desde quando". Some se a pobreza deixar de mudar de lado. `unofficial`: a piora vem de estimativas, não da taxa oficial. */
export function startExample(before: Verdict, year: Verdict, unofficial = false): string {
  const example = before === 'melhor' && year === 'pior' ? `A pobreza, por exemplo, melhorou desde antes de Milei, mas piorou no último ano${unofficial ? ', segundo estimativas não oficiais' : ''}. ` : ''
  return `${example}Troque o ponto de partida e veja o que muda.`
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
      ...show('salario-informal', 'melhor', (_a, _b, c) => `O salário por hora dos informais subiu ${drop(c)}% acima da inflação. O tamanho dessa alta é discutido.`),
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

/**
 * Os indicadores que nem o truque muda: "o desemprego e as vagas formais pioram, e as reservas brutas em dólar melhoram".
 * Se a data que mais ajuda e a que mais atrapalha dão o mesmo resultado, qualquer outra também dá.
 */
export function unmovable(files: Record<string, SeriesFile | undefined>, measures = TOPICS.flatMap((t) => t.measures)): string {
  const fixed = measures.flatMap((m) => {
    const status = handpicked(files[m.id]!, m, 'amo').status
    return status === handpicked(files[m.id]!, m, 'odeio').status ? [{ name: m.named, status }] : []
  })
  const verbs = [['pior', 'piora', 'pioram'], ['melhor', 'melhora', 'melhoram'], ['igual', 'fica quase igual', 'ficam quase iguais']] as const
  return verbs.flatMap(([status, one, many]) => {
    const names = fixed.filter((f) => f.status === status).map((f) => f.name)
    return names.length ? [`${join(names)} ${names.length > 1 || /^[ao]s /.test(names[0]!) ? many : one}`] : []
  }).join(', e ')
}
