import type { Point, SeriesMeta } from '../src/types.ts'
import {
  argentinaDatosUrl, bcra, bcraUrl, countryRisk, datosGobAr, datosUrl, dollar,
} from './sources.ts'
import {
  CHECKED_AT, GDP_SOURCE, gdpIndex, INFORMAL_WAGES_AHEAD, investmentIndex, UCA_POVERTY, UCA_SOURCE, UNEMPLOYMENT_AHEAD,
} from './manual.ts'
import {
  assertAnchor, dayBefore, deflate, extendIndex, indexTo, monthlyChange, monthlyMean, monthlySum, normalize, rolling12, rolling3, shiftBack, toMonthEnd, toQuarterEnd,
} from './transform.ts'

export interface Definition extends SeriesMeta {
  load: () => Promise<Point[]>
  /** Completa a unidade com o mês-base dos valores reais. */
  unitFor?: (points: Point[]) => string
}

const IPC = '148.3_INIVELNAL_DICI_M_26'
const IPC_CORE = '148.3_INUCLEONAL_DICI_M_19'
const POVERTY = '64.2_POBLACION_NUA_0_0_34_74'
const UNEMPLOYMENT = '42.3_EPH_PUNTUATAL_0_M_30'
const WAGES = '149.1_SOR_PRIADO_OCTU_0_25'
const INFORMAL_WAGES = '149.1_SOR_PRIADO_OCTU_0_28'
const JOBS = '151.1_AARIADOTAC_2012_M_26'
const FISCAL = '452.3_RESULTADO_ERO_0_M_20_25'
const EMAE = '143.3_NO_PR_2004_A_31'

const fromBcra = (seriesId: string) => ({ name: 'BCRA', url: bcraUrl(seriesId), seriesId })
const fromDatos = (seriesId: string) => ({ name: 'INDEC, via datos.gob.ar', url: datosUrl(seriesId), seriesId })
const fromArgentinaDatos = (path: string, seriesId = path) => ({ name: 'ArgentinaDatos', url: argentinaDatosUrl(path), seriesId })

const priceIndex = async () => extendIndex(toMonthEnd(await datosGobAr(IPC)), toMonthEnd(await bcra('27')))

/** Saldo diário em milhões de ARS → média mensal em trilhões de ARS a preços do último IPC. */
const realTrillions = (id: string) => async (): Promise<Point[]> =>
  deflate(monthlyMean(await bcra(id)), await priceIndex()).map(([d, v]) => [d, v / 1e6])

/** O BCRA publica a banda com semanas de antecedência; o site mostra só até hoje, no fuso de Buenos Aires. */
const untilToday = (id: string) => async (): Promise<Point[]> => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
  return (await bcra(id)).filter(([d]) => d <= today)
}

const realUnit = (points: Point[]) => {
  const [y, m] = points.at(-1)![0].split('-')
  return `trilhões de pesos de ${m}/${y}`
}

const percent = (points: Point[]): Point[] => points.map(([d, v]) => [d, v * 100])
const BEFORE_MILEI = '2023-11-30'
const MANUAL_CAVEAT = `Copiada à mão da publicação original e conferida em ${CHECKED_AT}. Não se atualiza sozinha.`

const REAL_CAVEAT =
  'Média mensal dos saldos diários, descontada a inflação pelo IPC nacional do INDEC. Termina no último mês com inflação publicada.'
const BASKET_CAVEAT = 'A cesta do IPC ainda reflete os gastos das famílias em 2004.'
const COMMUNITY_CAVEAT = 'Fonte comunitária, não oficial.'

export const catalog: Definition[] = [
  {
    id: 'inflacao-mensal', title: 'Inflação mensal', unit: '% no mês', kind: 'taxa', frequency: 'M', decimals: 1,
    source: fromBcra('27'), indexable: false,
    caveats: [BASKET_CAVEAT, 'Entre 2007 e 2015 as estatísticas oficiais de preços foram amplamente contestadas.'],
    load: async () => toMonthEnd(await bcra('27')),
  },
  {
    id: 'inflacao-nucleo', title: 'Inflação núcleo', unit: '% no mês', kind: 'taxa', frequency: 'M', decimals: 1,
    source: fromDatos(IPC_CORE), indexable: false,
    caveats: ['Calculada a partir do índice núcleo do INDEC. Costuma chegar um mês depois da inflação geral.', BASKET_CAVEAT],
    load: async () => monthlyChange(toMonthEnd(await datosGobAr(IPC_CORE))),
  },
  {
    id: 'inflacao-12m', title: 'Inflação em 12 meses', unit: '% em 12 meses', kind: 'taxa', frequency: 'M', decimals: 1,
    source: fromBcra('28'), indexable: false,
    caveats: [BASKET_CAVEAT, 'Entre 2007 e 2015 as estatísticas oficiais de preços foram amplamente contestadas.'],
    load: async () => toMonthEnd(await bcra('28')),
  },
  {
    id: 'inflacao-esperada', title: 'Inflação esperada', unit: '% nos próximos 12 meses', kind: 'taxa', frequency: 'M', decimals: 1,
    source: fromBcra('29'), indexable: false,
    caveats: ['Mediana da pesquisa de expectativas do BCRA (REM). Olha para a frente: cada ponto é a previsão feita naquele mês.'],
    load: async () => toMonthEnd(await bcra('29')),
  },
  {
    id: 'ipc', title: 'Nível de preços (IPC)', unit: 'índice, dez/2016 = 100', kind: 'indice', frequency: 'M', decimals: 0,
    source: fromDatos(IPC), indexable: true,
    caveats: ['Os meses que ainda não chegaram ao datos.gob.ar são estimados com a inflação mensal publicada pelo BCRA (série 27).', BASKET_CAVEAT],
    load: priceIndex,
  },
  {
    id: 'dolar-atacado', title: 'Dólar atacado', unit: 'pesos por dólar', kind: 'preco', frequency: 'D', decimals: 0,
    source: fromBcra('5'), indexable: true, caveats: ['Taxa de referência do BCRA.'],
    load: () => bcra('5'),
  },
  {
    id: 'dolar-blue', title: 'Dólar blue', unit: 'pesos por dólar', kind: 'preco', frequency: 'D', decimals: 0,
    source: fromArgentinaDatos('cotizaciones/dolares', 'blue'), indexable: true,
    caveats: ['Mercado informal, preço de venda.', COMMUNITY_CAVEAT],
    load: () => dollar('blue'),
  },
  {
    id: 'dolar-ccl', title: 'Dólar CCL', unit: 'pesos por dólar', kind: 'preco', frequency: 'D', decimals: 0,
    source: fromArgentinaDatos('cotizaciones/dolares', 'contadoconliqui'), indexable: true,
    caveats: ['Contado con liquidación: câmbio implícito em ativos negociados aqui e no exterior, preço de venda.', COMMUNITY_CAVEAT],
    load: () => dollar('contadoconliqui'),
  },
  {
    id: 'banda-piso', title: 'Piso da banda', unit: 'pesos por dólar', kind: 'preco', frequency: 'D', decimals: 0,
    source: fromBcra('1187'), indexable: false, caveats: ['Regime de bandas iniciado em 14/04/2025. Desde janeiro de 2026, os limites acompanham a inflação passada.'],
    load: untilToday('1187'),
  },
  {
    id: 'banda-teto', title: 'Teto da banda', unit: 'pesos por dólar', kind: 'preco', frequency: 'D', decimals: 0,
    source: fromBcra('1188'), indexable: false, caveats: ['Regime de bandas iniciado em 14/04/2025. Desde janeiro de 2026, os limites acompanham a inflação passada.'],
    load: untilToday('1188'),
  },
  {
    id: 'reservas-brutas', title: 'Reservas internacionais brutas', unit: 'milhões de US$', kind: 'saldo', frequency: 'D', decimals: 0,
    source: fromBcra('1'), indexable: false,
    caveats: ['Valor BRUTO: inclui obrigações do BCRA, como swaps e depósitos em dólares. As reservas líquidas são menores.', 'Dado provisório, que o BCRA pode revisar.'],
    load: () => bcra('1'),
  },
  {
    id: 'compras-bcra', title: 'Compras de dólares pelo BCRA', unit: 'milhões de US$ no mês', kind: 'fluxo', frequency: 'M', decimals: 0,
    source: fromBcra('78'), indexable: false,
    caveats: ['Soma mensal dos fluxos diários. Valor negativo significa venda. O mês corrente é parcial.'],
    load: async () => monthlySum(await bcra('78')),
  },
  {
    id: 'risco-pais', title: 'Risco-país', unit: 'pontos-base', kind: 'taxa', frequency: 'D', decimals: 0,
    source: fromArgentinaDatos('finanzas/indices/riesgo-pais'), indexable: false,
    caveats: ['Diferença entre os juros da dívida argentina em dólares e os dos títulos dos EUA. 100 pontos = 1 ponto percentual.', COMMUNITY_CAVEAT],
    load: countryRisk,
  },
  {
    id: 'atividade', title: 'Atividade econômica (EMAE)', unit: 'índice, 2004 = 100', kind: 'indice', frequency: 'M', decimals: 1,
    source: fromDatos(EMAE), indexable: true,
    caveats: ['Com ajuste sazonal. O INDEC revisa os meses anteriores a cada divulgação.', 'O datos.gob.ar costuma publicar com atraso em relação ao INDEC.'],
    load: async () => toMonthEnd(await datosGobAr(EMAE)),
  },
  {
    id: 'credito-real', title: 'Crédito ao setor privado, real', unit: '', kind: 'saldo', frequency: 'M', decimals: 1,
    source: fromBcra('26'), indexable: false,
    caveats: [REAL_CAVEAT, 'Inclui empréstimos em dólares convertidos a pesos, então a alta do câmbio também aumenta o saldo.'],
    load: realTrillions('26'), unitFor: realUnit,
  },
  {
    id: 'base-monetaria-real', title: 'Base monetária, real', unit: '', kind: 'saldo', frequency: 'M', decimals: 1,
    source: fromBcra('15'), indexable: false, caveats: [REAL_CAVEAT],
    load: realTrillions('15'), unitFor: realUnit,
  },
  {
    id: 'juros-tamar', title: 'Juros TAMAR', unit: '% ao ano, nominal', kind: 'taxa', frequency: 'D', decimals: 1,
    source: fromBcra('44'), indexable: false,
    caveats: ['Taxa nominal anual (TNA) que os bancos privados pagam em grandes depósitos em pesos. Não desconta a inflação.'],
    load: () => bcra('44'),
  },
  {
    id: 'pobreza', title: 'Pobreza (INDEC)', unit: '% das pessoas', kind: 'taxa', frequency: 'S', decimals: 1,
    source: fromDatos(POVERTY), indexable: false,
    caveats: [
      'Pessoas em lares cuja renda não paga a cesta básica total, em 31 áreas urbanas.',
      'Pesquisadores contestam o tamanho da queda: a cesta reflete hábitos de 2004 e a pesquisa passou a captar melhor a renda.',
      'O datos.gob.ar data cada semestre pelo dia seguinte ao fim dele. Aqui a data foi corrigida e conferida com o relatório do INDEC.',
    ],
    // Sem a correção, os 52,9% do 1º semestre de 2024 apareceriam no 2º.
    load: async () => assertAnchor(dayBefore(percent(await datosGobAr(POVERTY))), ['2024-06-30', 52.9]),
  },
  {
    id: 'pobreza-uca', title: 'Pobreza (UCA)', unit: '% das pessoas', kind: 'taxa', frequency: 'T', decimals: 1,
    source: { name: 'Observatório da Dívida Social, Universidade Católica Argentina', url: UCA_SOURCE, seriesId: 'EDSA' }, indexable: false,
    caveats: ['Medida uma vez por ano, entre julho e outubro. Em 2026, a pesquisa foi a campo em outubro e novembro. Usa a mesma cesta do INDEC, com outra pesquisa: amostra menor e mais periferias.', MANUAL_CAVEAT],
    load: async () => UCA_POVERTY,
  },
  {
    id: 'desemprego', title: 'Desemprego', unit: '% de quem trabalha ou procura trabalho', kind: 'taxa', frequency: 'T', decimals: 1,
    source: fromDatos(UNEMPLOYMENT), indexable: false,
    caveats: ['Pesquisa do INDEC em 31 áreas urbanas.', 'Os trimestres que ainda não chegaram ao datos.gob.ar são copiados do relatório do INDEC.'],
    load: async () => normalize([...UNEMPLOYMENT_AHEAD, ...toQuarterEnd(percent(await datosGobAr(UNEMPLOYMENT)))]),
  },
  {
    id: 'salario-real', title: 'Salário formal privado, real', unit: 'índice, nov/2023 = 100', kind: 'indice', frequency: 'M', decimals: 1,
    source: fromDatos(WAGES), indexable: true,
    caveats: ['Índice de salários do INDEC para empregados registrados do setor privado, descontada a inflação. Não inclui informais, servidores nem aposentados.', BASKET_CAVEAT],
    load: async () => indexTo(deflate(toMonthEnd(await datosGobAr(WAGES)), await priceIndex()), BEFORE_MILEI),
  },
  {
    id: 'salario-informal', title: 'Salário informal por hora, real', unit: 'índice, set a nov/2023 = 100', kind: 'indice', frequency: 'M', decimals: 1,
    source: fromDatos(INFORMAL_WAGES), indexable: true,
    caveats: [
      'Índice de salários do INDEC para empregados sem registro do setor privado, por hora, descontada a inflação. Não inclui quem trabalha por conta própria.',
      'Os dados dos informais saem com cinco meses de atraso; já ajustamos. Cada ponto é a média de três meses, até o mês indicado, e desconta a inflação desses mesmos meses.',
      'Vem de perguntas sobre renda feitas às famílias, em uma pesquisa por amostra. O salário formal privado vem de outra pesquisa do INDEC, feita todo mês com empresas.',
      BASKET_CAVEAT,
    ],
    // O índice de outubro usa o trimestre centrado em maio, que termina em junho: quatro meses antes.
    load: async () => {
      const index = normalize([...INFORMAL_WAGES_AHEAD, ...toMonthEnd(await datosGobAr(INFORMAL_WAGES))])
      return indexTo(deflate(shiftBack(index, 4), rolling3(await priceIndex())), BEFORE_MILEI)
    },
  },
  {
    id: 'emprego-formal', title: 'Empregos formais no setor privado', unit: 'milhões de pessoas', kind: 'saldo', frequency: 'M', decimals: 2,
    source: { ...fromDatos(JOBS), name: 'Secretaria de Trabalho (SIPA), via datos.gob.ar' }, indexable: false,
    caveats: ['Com ajuste sazonal. Não inclui informais, autônomos nem servidores.'],
    load: async () => toMonthEnd(await datosGobAr(JOBS)).map(([d, v]) => [d, v / 1000]),
  },
  {
    id: 'resultado-fiscal', title: 'Resultado do governo em 12 meses, real', unit: '', kind: 'fluxo', frequency: 'M', decimals: 1,
    source: { ...fromDatos(FISCAL), name: 'Ministério da Economia (IMIG), via datos.gob.ar' }, indexable: false,
    caveats: [
      'Resultado financeiro do governo nacional: receitas menos gastos, já com os juros pagos. Soma de 12 meses, descontada a inflação.',
      'Conta o dinheiro que entrou e saiu. Juros que se acumulam na dívida sem ser pagos não aparecem.',
    ],
    load: async () => {
      const nominal = toMonthEnd(await datosGobAr(FISCAL))
      const last = nominal.at(-1)![0]
      // O fisco sai depois do IPC: a base de preços é o último mês da própria série, o mesmo que a unidade informa.
      const prices = (await priceIndex()).filter(([d]) => d <= last)
      return rolling12(deflate(nominal, prices)).map(([d, v]) => [d, v / 1e6])
    },
    unitFor: realUnit,
  },
  {
    id: 'pib', title: 'PIB', unit: 'índice, 3º tri/2023 = 100', kind: 'indice', frequency: 'T', decimals: 1,
    source: { name: 'INDEC', url: GDP_SOURCE, seriesId: 'PIB dessazonalizado' }, indexable: false,
    caveats: ['Tudo o que o país produz, descontados os preços e o efeito da época do ano. O INDEC revisa os trimestres anteriores.', MANUAL_CAVEAT],
    load: async () => gdpIndex(),
  },
  {
    id: 'investimento', title: 'Investimento', unit: 'índice, 3º tri/2023 = 100', kind: 'indice', frequency: 'T', decimals: 1,
    source: { name: 'INDEC', url: GDP_SOURCE, seriesId: 'FBCF dessazonalizada' }, indexable: false,
    caveats: ['Gasto em máquinas, obras e equipamentos, descontados os preços e o efeito da época do ano.', MANUAL_CAVEAT],
    load: async () => investmentIndex(),
  },
]
