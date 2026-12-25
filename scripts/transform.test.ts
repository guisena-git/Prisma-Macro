import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertPlausible, deflate, extendIndex, monthEnd, monthlyChange, monthlyMean, monthlySum, normalize, toMonthEnd,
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
