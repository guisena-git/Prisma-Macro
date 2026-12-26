import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertAnchor, assertPlausible, dayBefore, deflate, extendIndex, indexTo, monthEnd, monthlyChange, monthlyMean, monthlySum, normalize, rolling12, rolling3, shiftBack,
  toMonthEnd, toQuarterEnd,
} from './transform.ts'

test('monthEnd trata fevereiro bissexto e dezembro', () => {
  assert.equal(monthEnd('2024-02-01'), '2024-02-29')
  assert.equal(monthEnd('2026-12-05'), '2026-12-31')
})

test('normalize ordena e remove datas repetidas', () => {
  assert.deepEqual(normalize([['2026-01-02', 2], ['2026-01-01', 1], ['2026-01-02', 3]]), [['2026-01-01', 1], ['2026-01-02', 3]])
})

test('as fontes mensais convergem para a mesma data', () => {
  assert.deepEqual(toMonthEnd([['2026-10-01', 5]]), toMonthEnd([['2026-10-31', 5]]))
})

test('agregações mensais', () => {
  const daily: [string, number][] = [['2026-01-05', 10], ['2026-01-20', 20], ['2026-02-03', -4]]
  assert.deepEqual(monthlySum(daily), [['2026-01-31', 30], ['2026-02-28', -4]])
  assert.deepEqual(monthlyMean(daily), [['2026-01-31', 15], ['2026-02-28', -4]])
})

test('monthlyChange não calcula variação sobre um mês faltante', () => {
  const out = monthlyChange([['2026-01-31', 100], ['2026-02-28', 110], ['2026-04-30', 121]])
  assert.equal(out.length, 1)
  assert.ok(Math.abs(out[0]![1] - 10) < 1e-9)
})

test('extendIndex só acrescenta meses consecutivos posteriores ao índice', () => {
  const out = extendIndex([['2026-10-31', 200]], [['2026-10-31', 99], ['2026-11-30', 1.5], ['2027-01-31', 5]])
  assert.deepEqual(out.map(([d]) => d), ['2026-10-31', '2026-11-30'])
  assert.ok(Math.abs(out[1]![1] - 203) < 1e-9)
})

test('deflate leva tudo a preços do último mês e omite meses sem IPC', () => {
  const out = deflate([['2026-01-31', 50], ['2026-02-28', 100], ['2026-03-31', 100]], [['2026-01-31', 100], ['2026-02-28', 200]])
  assert.deepEqual(out, [['2026-01-31', 100], ['2026-02-28', 100]])
})

test('assertPlausible recusa séries vazias, inválidas, atrasadas ou truncadas', () => {
  const prev: [string, number][] = [['2026-01-01', 1], ['2026-01-02', 2]]
  assert.throws(() => assertPlausible([]))
  assert.throws(() => assertPlausible([['2026-01-01', NaN]]))
  assert.throws(() => assertPlausible([['2026-01-01', 1]], prev))
  assert.throws(() => assertPlausible([['2026-01-02', 1]], prev))
  assert.doesNotThrow(() => assertPlausible([...prev, ['2026-01-05', 3]], prev))
})

test('trimestres e semestres vão para o último dia do período', () => {
  assert.deepEqual(toQuarterEnd([['2023-07-01', 5.7], ['2023-10-01', 5.7]]), [['2023-09-30', 5.7], ['2023-12-31', 5.7]])
  assert.deepEqual(dayBefore([['2024-01-01', 41.7], ['2024-07-01', 52.9]]), [['2023-12-31', 41.7], ['2024-06-30', 52.9]])
})

test('assertAnchor acusa mudança de data na fonte', () => {
  assert.doesNotThrow(() => assertAnchor([['2024-06-30', 52.9]], ['2024-06-30', 52.9]))
  assert.throws(() => assertAnchor([['2023-12-31', 52.9]], ['2024-06-30', 52.9]), /mudado as datas/)
})

test('rolling12 exige 12 meses seguidos', () => {
  const months = Array.from({ length: 13 }, (_, i): [string, number] => [monthEnd(`${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`), 1])
  assert.deepEqual(rolling12(months), [['2025-12-31', 12], ['2026-01-31', 12]])
  assert.deepEqual(rolling12(months.toSpliced(5, 1)), [])
})

test('indexTo usa a data pedida como 100', () => {
  assert.deepEqual(indexTo([['2023-11-30', 50], ['2023-12-31', 40]], '2023-11-30'), [['2023-11-30', 100], ['2023-12-31', 80]])
})

test('shiftBack volta ao mês medido e rolling3 exige três meses seguidos', () => {
  assert.deepEqual(shiftBack([['2026-10-31', 1], ['2024-03-31', 2], ['2026-06-30', 3]], 4), [['2026-06-30', 1], ['2023-11-30', 2], ['2026-02-28', 3]])
  assert.deepEqual(rolling3([['2025-12-31', 1], ['2026-01-31', 2], ['2026-02-28', 6], ['2026-04-30', 9]]), [['2026-02-28', 3]])
})
