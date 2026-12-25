import type { EChartsCoreOption } from 'echarts/core'
import type { Theme } from './EChart.tsx'
import { day, num } from './format.ts'
import type { Point, SeriesFile } from './types.ts'

/** Cor fixa por série, para que ela não mude quando outras entram ou saem do gráfico. */
const SLOT: Record<string, number> = {
  'dolar-atacado': 0, 'dolar-blue': 1, 'dolar-ccl': 2, ipc: 3, atividade: 4,
  'inflacao-nucleo': 1, 'inflacao-esperada': 1,
}
const isBand = (id: string) => id.startsWith('banda-')

/** Mudanças de regra que ajudam a ler o gráfico do câmbio. */
const EVENTS: { date: string; label: string; align: 'left' | 'right' }[] = [
  { date: '2025-04-14', label: 'Bandas', align: 'right' },
  { date: '2026-01-02', label: 'Indexadas', align: 'left' },
]
const DAY = 86_400_000

const color = (id: string, t: Theme) => (isBand(id) ? t.muted : t.series[SLOT[id] ?? 0]!)
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

interface TooltipItem {
  seriesIndex: number
  marker: string
  value: Point
}

const tooltip = (t: Theme, row: (item: TooltipItem) => { name: string; date: string; value: string }) => ({
  trigger: 'axis',
  confine: true,
  backgroundColor: t.surface,
  borderColor: t.axis,
  textStyle: { color: t.ink, fontSize: 12 },
  formatter: (items: TooltipItem[]) =>
    items
      .map((item) => {
        const { name, date, value } = row(item)
        return `<div>${item.marker}<b>${value}</b> ${escape(name)} <span style="opacity:.7">${date}</span></div>`
      })
      .join(''),
})

const xAxis = (t: Theme) => ({
  type: 'time',
  axisLine: { lineStyle: { color: t.axis } },
  axisTick: { show: false },
  splitLine: { show: false },
  axisLabel: {
    color: t.muted,
    hideOverlap: true,
    formatter: { year: '{yyyy}', month: '{MM}/{yyyy}', day: '{dd}/{MM}' },
  },
})

const yAxis = (t: Theme, zero: boolean) => ({
  type: 'value',
  scale: !zero,
  splitNumber: 4,
  axisLabel: { color: t.muted, formatter: (v: number) => num(v, Number.isInteger(v) ? 0 : 1) },
  splitLine: { lineStyle: { color: t.grid } },
})

function mark(file: SeriesFile, data: Point[], t: Theme) {
  const c = color(file.id, t)
  if (file.kind === 'fluxo') return { type: 'bar', name: file.title, data, itemStyle: { color: c }, barMaxWidth: 18 }
  return {
    type: 'line',
    name: file.title,
    data,
    showSymbol: data.length === 1,
    symbolSize: 8,
    sampling: 'lttb',
    lineStyle: { width: isBand(file.id) ? 1.5 : 2, color: c, type: isBand(file.id) ? 'dashed' : 'solid' },
    itemStyle: { color: c },
  }
}

const seriesTooltip = (t: Theme, files: SeriesFile[]) =>
  tooltip(t, (item) => {
    const f = files[item.seriesIndex]!
    return { name: f.title, date: day(item.value[0], f.frequency), value: num(item.value[1], f.decimals) }
  })

const legend = (t: Theme) => ({ top: 0, left: 0, itemWidth: 16, itemHeight: 8, icon: 'roundRect', textStyle: { color: t.muted } })

/** Um gráfico com séries da mesma unidade. */
export function singleOption(files: SeriesFile[], points: Point[][], t: Theme): EChartsCoreOption {
  const many = files.length > 1
  // Só com séries mensais, o ponto de cada mês fica sobre o rótulo dele, e não no fim do mês.
  const data = files.every((f) => f.frequency === 'M') ? points.map((p) => p.map(([d, v]): Point => [`${d.slice(0, 7)}-01`, v])) : points
  const first = points[0]?.[0]?.[0] ?? ''
  const banded = files.some((f) => isBand(f.id))
  const age = (e: { date: string }) => (Date.parse(e.date) - Date.parse(first)) / DAY
  // Em períodos longos os dois rótulos não cabem perto da borda direita.
  const events = banded ? EVENTS.filter((e) => age(e) > 60 && age(e) < 6 * 365) : []
  return {
    animation: false,
    grid: { left: 8, right: 16, top: banded ? 72 : many ? 52 : 16, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    legend: many ? legend(t) : undefined,
    tooltip: seriesTooltip(t, files),
    xAxis: xAxis(t),
    yAxis: yAxis(t, files[0]!.kind === 'fluxo'),
    series: files.map((f, i) => ({
      ...mark(f, data[i]!, t),
      ...(i === 0 && events.length
        ? {
            markLine: {
              symbol: 'none',
              silent: true,
              lineStyle: { color: t.axis, type: 'solid' },
              label: { color: t.muted, fontSize: 11, formatter: '{b}', position: 'end' },
              data: events.map((e) => ({ xAxis: e.date, name: e.label, label: { align: e.align } })),
            },
          }
        : {}),
    })),
  }
}

const zoom = (t: Theme, axes: number[]) => [
  { type: 'inside', xAxisIndex: axes, zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false },
  { type: 'slider', xAxisIndex: axes, bottom: 8, height: 24, brushSelect: false, showDetail: false, borderColor: t.grid, textStyle: { color: t.muted } },
]

const PANEL = 170
const PANEL_GAP = 66
export const stackedHeight = (n: number) => n * (PANEL + PANEL_GAP) + 44

/** Um painel por série, cada um na sua unidade, com cursor e zoom compartilhados. */
export function stackedOption(files: SeriesFile[], points: Point[][], t: Theme): EChartsCoreOption {
  const axes = files.map((_, i) => i)
  const dates = points.flatMap((p) => (p.length ? [p[0]![0], p.at(-1)![0]] : [])).sort()
  const at = (d?: string) => (d ? new Date(`${d}T00:00`).getTime() : undefined)
  const top = (i: number) => i * (PANEL + PANEL_GAP) + 38
  return {
    animation: false,
    title: files.map((f, i) => ({
      text: f.title,
      subtext: f.unit,
      top: top(i) - 38,
      left: 0,
      itemGap: 2,
      textStyle: { color: t.ink, fontSize: 13, fontWeight: 600 },
      subtextStyle: { color: t.muted, fontSize: 11 },
    })),
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: seriesTooltip(t, files),
    grid: files.map((_, i) => ({ left: 64, right: 16, top: top(i) + 12, height: PANEL - 12 })),
    xAxis: axes.map((i) => ({ ...xAxis(t), gridIndex: i, min: at(dates[0]), max: at(dates.at(-1)) })),
    yAxis: files.map((f, i) => ({ ...yAxis(t, f.kind === 'fluxo'), gridIndex: i })),
    dataZoom: zoom(t, axes),
    series: files.map((f, i) => {
      const m = mark(f, points[i]!, t)
      return { ...m, xAxisIndex: i, yAxisIndex: i }
    }),
  }
}

/** Todas as séries no mesmo eixo, em base 100. */
export function indexedOption(files: SeriesFile[], lines: Point[][], monthly: boolean, t: Theme): EChartsCoreOption {
  return {
    animation: false,
    grid: { left: 8, right: 16, top: 52, bottom: 44, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    legend: legend(t),
    tooltip: tooltip(t, (item) => ({
      name: files[item.seriesIndex]!.title,
      date: day(item.value[0], monthly ? 'M' : 'D'),
      value: num(item.value[1], 1),
    })),
    xAxis: xAxis(t),
    yAxis: yAxis(t, false),
    dataZoom: zoom(t, [0]),
    series: files.map((f, i) => mark(f, lines[i]!, t)),
  }
}
