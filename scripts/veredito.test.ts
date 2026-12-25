import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { answer, compare, fallingStreak, POVERTY_CLAIM, PRICE_CLAIM, SERIES_IDS, startPoint, TOPICS, verdict, type Measure } from '../src/veredito.ts'
import type { Frequency, Point, SeriesFile } from '../src/types.ts'

const file = (points: Point[], frequency: Frequency = 'M') => ({ id: 'x', frequency, points }) as SeriesFile
const rate: Measure = { id: 'x', label: '', short: '', explain: '', better: 'cai', tolerance: 1, change: 'pontos', format: String }

const monthly = file([
  ['2023-11-30', 10], ['2023-12-31', 25], ['2024-04-30', 20], ['2025-11-30', 4], ['2026-11-30', 4.5],
])

test('cada ponto de partida escolhe a data certa', () => {
  assert.deepEqual(startPoint(monthly, 'antes', 'cai'), ['2023-11-30', 10])
  assert.deepEqual(startPoint(monthly, 'pior', 'cai'), ['2023-12-31', 25])
  assert.deepEqual(startPoint(monthly, 'ano', 'cai'), ['2025-11-30', 4])
})

test('antes de Milei: trimestre encerrado antes da posse, semestre que a contém', () => {
  assert.equal(startPoint(file([['2023-09-30', 1], ['2023-12-31', 2], ['2024-03-31', 3]], 'T'), 'antes', 'cai')[0], '2023-09-30')
  assert.equal(startPoint(file([['2023-06-30', 1], ['2023-12-31', 2], ['2024-06-30', 3]], 'S'), 'antes', 'cai')[0], '2023-12-31')
})

test('status respeita a tolerância e o sentido do indicador', () => {
  assert.equal(compare(monthly, rate, 'antes').status, 'melhor')
  assert.equal(compare(monthly, rate, 'ano').status, 'igual')
  assert.equal(compare(monthly, { ...rate, better: 'sobe' }, 'antes').status, 'pior')
})

test('quando o pior momento é agora, não aparece como melhora nem como igual', () => {
  const c = compare(file([['2023-11-30', 5], ['2024-11-30', 6], ['2026-11-30', 8]]), rate, 'pior')
  assert.equal(c.isNow, true)
  assert.equal(c.status, 'pior')
})

test('veredito', () => {
  assert.equal(verdict(['melhor', 'melhor']), 'melhor')
  assert.equal(verdict(['melhor', 'pior']), 'misto')
  assert.equal(verdict(['melhor', 'igual'], true), 'contestado')
})

test('sequência de quedas para no primeiro avanço', () => {
  assert.deepEqual(fallingStreak([['a', 100], ['b', 110], ['c', 99], ['d', 98.01]]).map((s) => s.date), ['c', 'd'])
  assert.deepEqual(fallingStreak([['a', 100], ['b', 110]]), [])
})

test('os arquivos publicados sustentam todos os cartões', async () => {
  const files = Object.fromEntries(await Promise.all(SERIES_IDS.map(async (id) =>
    [id, JSON.parse(await readFile(new URL(`../public/data/${id}.json`, import.meta.url), 'utf8')) as SeriesFile] as const)))
  for (const t of TOPICS) for (const m of t.measures) for (const s of ['antes', 'pior', 'ano'] as const) compare(files[m.id]!, m, s)
  const value = (id: string, date: string) => files[id]!.points.find(([d]) => d === date)?.[1]
  for (const [date, v] of [POVERTY_CLAIM.before, POVERTY_CLAIM.peak, POVERTY_CLAIM.then]) assert.equal(value('pobreza', date), v)
  const total = (value('ipc', PRICE_CLAIM.to)! / startPoint(files['ipc']!, 'antes', 'cai')[1] - 1) * 100
  assert.equal(total.toFixed(1), String(PRICE_CLAIM.total))
  assert.match(answer(files), /^[A-ZÁÉÍÓÚ].*\.$/)
})
