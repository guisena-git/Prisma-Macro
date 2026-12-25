/** [data AAAA-MM-DD, valor]. Séries mensais, trimestrais e semestrais usam o último dia do período. */
export type Point = [string, number]

export type Kind = 'taxa' | 'saldo' | 'fluxo' | 'preco' | 'indice'

/** Diária, mensal, trimestral ou semestral. */
export type Frequency = 'D' | 'M' | 'T' | 'S'

export interface SeriesMeta {
  id: string
  title: string
  unit: string
  kind: Kind
  frequency: Frequency
  decimals: number
  source: { name: string; url: string; seriesId: string }
  caveats: string[]
  /** Pode entrar na comparação em base 100. Nunca vale para taxas, saldos ou fluxos. */
  indexable: boolean
}

export interface SeriesFile extends SeriesMeta {
  points: Point[]
}

export interface ManifestEntry extends SeriesMeta {
  lastDate: string
  lastValue: number
  /** Última coleta bem-sucedida desta série (ISO 8601). */
  fetchedAt: string
  /** Presente quando a última tentativa falhou e o arquivo anterior foi mantido. */
  error?: string
}

export interface Manifest {
  /** Última execução da coleta, com ou sem falhas. */
  checkedAt: string
  series: ManifestEntry[]
}
