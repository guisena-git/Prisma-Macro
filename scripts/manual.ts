import type { Point } from '../src/types.ts'

/**
 * Dados copiados à mão de publicações oficiais, porque não existem em nenhuma API testada.
 * Ao atualizar, troque também a data de conferência e confira o número no documento original.
 */
export const CHECKED_AT = '25/12/2026'

export const GDP_SOURCE = 'https://www.indec.gob.ar/ftp/cuadros/economia/sh_oferta_demanda_desest_12_26.xls'

/** INDEC, séries dessazonalizadas, milhões de pesos de 2004: [fim do trimestre, PIB, investimento (FBCF)]. */
const NATIONAL_ACCOUNTS: [string, number, number][] = [
  ['2015-03-31', 711460.3, 138226.1],
  ['2015-06-30', 727758.5, 141525.0],
  ['2015-09-30', 727443.7, 142909.8],
  ['2015-12-31', 719286.1, 140959.9],
  ['2016-03-31', 712739.8, 134540.7],
  ['2016-06-30', 701285.3, 131402.5],
  ['2016-09-30', 703785.2, 131209.8],
  ['2016-12-31', 708101.1, 133899.2],
  ['2017-03-31', 714039.5, 139335.5],
  ['2017-06-30', 722205.4, 146861.4],
  ['2017-09-30', 730979.7, 154581.2],
  ['2017-12-31', 738335.2, 161332.0],
  ['2018-03-31', 735252.5, 161246.0],
  ['2018-06-30', 702841.1, 149642.6],
  ['2018-09-30', 700577.5, 135923.8],
  ['2018-12-31', 690838.7, 120702.6],
  ['2019-03-31', 690987.8, 121376.7],
  ['2019-06-30', 697788.0, 123719.3],
  ['2019-09-30', 697217.0, 121553.1],
  ['2019-12-31', 686902.4, 110338.4],
  ['2020-03-31', 657200.8, 100837.4],
  ['2020-06-30', 562047.6, 76398.5],
  ['2020-09-30', 623881.5, 109863.9],
  ['2020-12-31', 655235.2, 127564.7],
  ['2021-03-31', 677436.7, 137727.2],
  ['2021-06-30', 678701.6, 136026.0],
  ['2021-09-30', 693631.8, 135019.6],
  ['2021-12-31', 709469.6, 146946.2],
  ['2022-03-31', 726774.7, 152769.1],
  ['2022-06-30', 741389.4, 159702.1],
  ['2022-09-30', 736247.3, 153323.4],
  ['2022-12-31', 720955.2, 148014.7],
  ['2023-03-31', 728647.4, 151247.2],
  ['2023-06-30', 709501.8, 156727.5],
  ['2023-09-30', 726011.4, 153712.0],
  ['2023-12-31', 707062.3, 136887.6],
  ['2024-03-31', 693910.6, 118608.6],
  ['2024-06-30', 690195.6, 108896.0],
  ['2024-09-30', 717946.3, 126503.4],
  ['2024-12-31', 729899.0, 139633.1],
  ['2025-03-31', 734563.8, 150002.2],
  ['2025-06-30', 735415.4, 146657.5],
  ['2025-09-30', 741724.8, 141002.2],
  ['2025-12-31', 747211.0, 136011.4],
  ['2026-03-31', 752157.5, 132596.3],
  ['2026-06-30', 744989.5, 130211.9],
  ['2026-09-30', 733370.3, 124834.8],
]

export const UCA_SOURCE =
  'https://wadmin.uca.edu.ar/public/ckeditor/Prensa/Informes/2026-12-Prensa-ODSA-Informe-Pasado-Sin-Futuro.pdf'

/** ODSA-UCA, pobreza por renda, % das pessoas, 3º trimestre de cada ano (relatório de dezembro de 2026, p. 19). */
export const UCA_POVERTY: Point[] = [
  ['2017-09-30', 28.2],
  ['2018-09-30', 33.6],
  ['2019-09-30', 39.9],
  ['2020-09-30', 44.7],
  ['2021-09-30', 42.4],
  ['2022-09-30', 43.1],
  ['2023-09-30', 44.7],
  ['2024-09-30', 45.0],
  ['2025-09-30', 36.3],
  ['2026-09-30', 43.4],
]

/** Trimestres que o INDEC já publicou e o datos.gob.ar ainda não tem. A API prevalece assim que os trouxer. */
export const UNEMPLOYMENT_AHEAD: Point[] = [
  // https://www.indec.gob.ar/uploads/informesdeprensa/mercado_trabajo_eph_3trim26391DC18BAC.pdf
  ['2026-09-30', 8.3],
]

const BASE = '2023-09-30'
const indexed = (column: 1 | 2): Point[] => {
  const base = NATIONAL_ACCOUNTS.find(([d]) => d === BASE)![column]
  return NATIONAL_ACCOUNTS.map((row) => [row[0], (row[column] / base) * 100])
}
export const gdpIndex = () => indexed(1)
export const investmentIndex = () => indexed(2)

/**
 * INDEC, Índice de Salários, privado não registrado: [mês do índice, valor]. Meses que ainda não chegaram ao datos.gob.ar;
 * quando chegarem, o valor da API substitui estes.
 * https://www.indec.gob.ar/ftp/cuadros/sociedad/variaciones_salarios_12_26.xls
 */
export const INFORMAL_WAGES_AHEAD: Point[] = [
  ['2026-09-30', 11910.13],
  ['2026-10-31', 11888.9],
]
