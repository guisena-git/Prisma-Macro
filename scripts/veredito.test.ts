import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { answer, compare, doubt, fallingStreak, handpicked, POVERTY_CLAIM, recentStatus, SERIES_IDS, startExample, startPoint, TOPICS, unmovable, verdict, type Measure } from '../src/veredito.ts'
import type { Frequency, Point, SeriesFile } from '../src/types.ts'

const file = (points: Point[], frequency: Frequency = 'M') => ({ id: 'x', frequency, points }) as SeriesFile
const rate: Measure = { id: 'x', label: '', short: '', named: 'o x', explain: '', better: 'cai', tolerance: 1, change: 'pontos', format: String }

const monthly = file([
  ['2023-11-30', 10], ['2023-12-31', 25], ['2024-04-30', 20], ['2025-11-30', 4], ['2026-11-30', 4.5],
])

test('cada ponto de partida escolhe a data certa', () => {
  assert.deepEqual(startPoint(monthly, 'antes'), ['2023-11-30', 10])
  assert.deepEqual(startPoint(monthly, 'ano'), ['2025-11-30', 4])
})

test('antes de Milei: trimestre encerrado antes da posse, semestre que a contém', () => {
  assert.equal(startPoint(file([['2023-09-30', 1], ['2023-12-31', 2], ['2024-03-31', 3]], 'T'), 'antes')[0], '2023-09-30')
  assert.equal(startPoint(file([['2023-06-30', 1], ['2023-12-31', 2], ['2024-06-30', 3]], 'S'), 'antes')[0], '2023-12-31')
})

test('status respeita a tolerância e o sentido do indicador', () => {
  assert.equal(compare(monthly, rate, 'antes').status, 'melhor')
  assert.equal(compare(monthly, rate, 'ano').status, 'igual')
  assert.equal(compare(monthly, { ...rate, better: 'sobe' }, 'antes').status, 'pior')
})

test('o truque escolhe a data que mais ajuda cada lado, com a mesma regra', () => {
  assert.deepEqual(handpicked(monthly, rate, 'amo').from, ['2023-12-31', 25])
  assert.deepEqual(handpicked(monthly, rate, 'odeio').from, ['2025-11-30', 4])
  assert.equal(handpicked(monthly, { ...rate, better: 'sobe' }, 'amo').from[1], 4)
  // Menos de seis meses não vale; um semestre inteiro vale.
  const half = file([['2023-12-31', 41.7], ['2025-12-31', 28.2], ['2026-06-30', 32.3]], 'S')
  assert.equal(handpicked(half, rate, 'odeio').from[0], '2025-12-31')
  assert.equal(handpicked(file([['2023-11-30', 5], ['2026-09-30', 1], ['2026-11-30', 8]]), rate, 'odeio').from[0], '2023-11-30')
  // Sem ajuste sazonal, só o mesmo período do ano.
  const quarters = file([['2023-09-30', 5.7], ['2024-03-31', 7.7], ['2024-09-30', 6.9], ['2026-09-30', 8.3]], 'T')
  assert.equal(handpicked(quarters, { ...rate, seasonal: true }, 'amo').from[0], '2024-09-30')
})

test('a frase do truque lista só o que nenhuma data muda', () => {
  const up = file([['2023-11-30', 5], ['2024-11-30', 6], ['2026-11-30', 8]])
  assert.equal(unmovable({ x: up }, [rate]), 'o x piora')
  assert.equal(unmovable({ x: up }, [rate, { ...rate, named: 'as vagas' }, { ...rate, named: 'as reservas', better: 'sobe' }]), 'o x e as vagas pioram, e as reservas melhoram')
  assert.equal(unmovable({ x: file([['2023-11-30', 5], ['2024-11-30', 9], ['2026-11-30', 7]]) }, [rate]), '')
})

test('veredito', () => {
  assert.equal(verdict(['melhor', 'melhor']), 'melhor')
  assert.equal(verdict(['melhor', 'pior']), 'misto')
})

test('fontes divergem só com mudança clara que a oficial não mostra', () => {
  assert.equal(verdict(['igual'], 'pior'), 'divergem')
  assert.equal(verdict(['melhor'], 'pior'), 'divergem')
  assert.equal(verdict(['melhor'], 'igual'), 'melhor')
  assert.equal(verdict(['melhor'], 'melhor'), 'melhor')
  assert.equal(doubt({ status: 'igual', fell: false }, 'pior'), undefined)
  // Uma estimativa mais recente desempata, mas só quando a oficial está parada.
  assert.equal(verdict(['igual'], 'pior', 'pior'), 'pior')
  assert.equal(verdict(['igual'], 'pior', 'igual'), 'divergem')
  assert.equal(verdict(['melhor'], 'pior', 'pior'), 'divergem')
  assert.equal(doubt({ status: 'igual', fell: false }, 'pior', 'pior'), 'O dado oficial, até junho, subiu pouco. Medições mais recentes mostram alta clara.')
  assert.equal(doubt({ status: 'melhor', fell: true }, 'igual'), 'O tamanho da queda é discutido.')
  assert.equal(doubt({ status: 'melhor', fell: true }, 'pior'), undefined)
})

test('a estimativa recente da pobreza vale só para "Há um ano" e até sair a próxima taxa oficial', () => {
  const topic = TOPICS.find((t) => t.id === 'pobreza')!
  const file = (date: string) => ({ id: 'pobreza', points: [[date, 32.3]] }) as unknown as SeriesFile
  assert.equal(recentStatus(topic, file('2026-06-30'), 'ano'), 'pior')
  assert.equal(recentStatus(topic, file('2026-06-30'), 'antes'), undefined)
  assert.equal(recentStatus(topic, file('2026-12-31'), 'ano'), undefined)
})

test('o exemplo da pobreza só aparece se ela mudar de lado', () => {
  assert.match(startExample('melhor', 'pior'), /^A pobreza, por exemplo.* no último ano\. /)
  assert.match(startExample('melhor', 'pior', true), /no último ano, segundo estimativas não oficiais\. /)
  assert.equal(startExample('melhor', 'igual'), 'Troque o ponto de partida e veja o que muda.')
})

test('sequência de quedas para no primeiro avanço', () => {
  assert.deepEqual(fallingStreak([['a', 100], ['b', 110], ['c', 99], ['d', 98.01]]).map((s) => s.date), ['c', 'd'])
  assert.deepEqual(fallingStreak([['a', 100], ['b', 110]]), [])
})

test('os arquivos publicados sustentam todos os cartões', async () => {
  const files = Object.fromEntries(await Promise.all(SERIES_IDS.map(async (id) =>
    [id, JSON.parse(await readFile(new URL(`../public/data/${id}.json`, import.meta.url), 'utf8')) as SeriesFile] as const)))
  for (const t of TOPICS) for (const m of [...t.measures, ...(t.other ? [t.other] : [])]) for (const s of ['antes', 'ano'] as const) compare(files[m.id]!, m, s)
  const value = (id: string, date: string) => files[id]!.points.find(([d]) => d === date)?.[1]
  for (const [date, v] of [POVERTY_CLAIM.before, POVERTY_CLAIM.peak, POVERTY_CLAIM.low, POVERTY_CLAIM.then]) assert.equal(value('pobreza', date), v)
  assert.match(answer(files), /^(Desde antes de Milei, |Os principais indicadores ).*\.$/)
})
