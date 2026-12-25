import { BarChart, LineChart } from 'echarts/charts'
import {
  AriaComponent, AxisPointerComponent, DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TitleComponent, TooltipComponent,
} from 'echarts/components'
import { init, use, type EChartsCoreOption, type EChartsType } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef, useSyncExternalStore } from 'react'

use([
  LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, DataZoomComponent,
  MarkLineComponent, AxisPointerComponent, AriaComponent, CanvasRenderer,
])

const dark = window.matchMedia('(prefers-color-scheme: dark)')
const subscribe = (cb: () => void) => {
  dark.addEventListener('change', cb)
  return () => dark.removeEventListener('change', cb)
}

const LIGHT = {
  surface: '#ffffff', ink: '#191919', muted: '#666666', grid: '#e7e7e7', axis: '#c2c2c2',
  series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'],
}
const DARK: typeof LIGHT = {
  surface: '#191919', ink: '#efefef', muted: '#9c9c9c', grid: '#303030', axis: '#474747',
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'],
}
export type Theme = typeof LIGHT

export const useTheme = (): Theme => (useSyncExternalStore(subscribe, () => dark.matches) ? DARK : LIGHT)

export function EChart({ option, height, label }: { option: EChartsCoreOption; height: number; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType>(null)

  useEffect(() => {
    const c = (chart.current = init(box.current!))
    const observer = new ResizeObserver(() => c.resize())
    observer.observe(box.current!)
    return () => {
      observer.disconnect()
      c.dispose()
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true })
  }, [option])

  return <div ref={box} style={{ height }} role="img" aria-label={label} />
}
