import { useMemo, useState } from 'react'
import { rangeStart, rebase, since, useSeries, type RangeId } from './data.ts'
import { EChart, useTheme } from './EChart.tsx'
import { day } from './format.ts'
import { indexedOption, stackedHeight, stackedOption } from './options.ts'
import type { Manifest } from './types.ts'

const MAX = 5
type Mode = 'stacked' | 'indexed'

export function Compare({ manifest, range }: { manifest: Manifest; range: RangeId }) {
  const [mode, setMode] = useState<Mode>('stacked')
  const [selected, setSelected] = useState(['dolar-atacado', 'inflacao-mensal', 'risco-pais'])
  const allowed = (id: string) => mode === 'stacked' || !!manifest.series.find((s) => s.id === id)?.indexable
  // A seleção incompatível fica guardada e volta ao retornar para os empilhados.
  const active = selected.filter(allowed)

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  return (
    <section aria-labelledby="comparar">
      <div className="section-head">
        <h2 id="comparar">Comparar</h2>
        <div className="segmented" role="group" aria-label="Forma de comparação">
          <button type="button" aria-pressed={mode === 'stacked'} onClick={() => setMode('stacked')}>Empilhados</button>
          <button type="button" aria-pressed={mode === 'indexed'} onClick={() => setMode('indexed')}>Base 100</button>
        </div>
      </div>
      <p className="note">
        {mode === 'stacked'
          ? `Cada série mantém sua unidade. O cursor e o zoom valem para todas. Escolha até ${MAX}.`
          : 'Mostra qual série cresceu mais desde a mesma data. Taxas, saldos e fluxos ficam de fora, porque a comparação enganaria.'}
      </p>
      <div className="chips">
        {manifest.series.map((s) => (
          <button
            key={s.id}
            type="button"
            className="chip"
            aria-pressed={active.includes(s.id)}
            disabled={!allowed(s.id) || (!active.includes(s.id) && active.length >= MAX)}
            onClick={() => toggle(s.id)}
          >
            {s.title}
          </button>
        ))}
      </div>
      <div className="card">
        {active.length ? (
          <CompareChart ids={active} mode={mode} start={rangeStart(range, manifest.checkedAt)} />
        ) : (
          <p className="note">Escolha pelo menos uma série acima.</p>
        )}
      </div>
    </section>
  )
}

function CompareChart({ ids, mode, start }: { ids: string[]; mode: Mode; start: string }) {
  const theme = useTheme()
  const { data: files, error } = useSeries(ids)

  const view = useMemo(() => {
    if (!files) return undefined
    if (mode === 'stacked')
      return { option: stackedOption(files, files.map((f) => since(f.points, start)), theme), height: stackedHeight(files.length) }
    const { base, monthly, lines } = rebase(files, start)
    return { option: indexedOption(files, lines, monthly, theme), height: 420, base, monthly }
  }, [files, mode, start, theme])

  if (error) return <p className="note" role="alert">Não foi possível carregar os dados: {error}</p>
  if (!view || !files) return <p className="note">Carregando…</p>
  return (
    <>
      {mode === 'indexed' && (
        <p className="note">
          {view.base
            ? `${day(view.base, view.monthly ? 'M' : 'D')} = 100.${view.monthly ? ' Séries diárias usam o último valor de cada mês.' : ''}`
            : 'Estas séries não têm nenhuma data em comum neste período.'}
        </p>
      )}
      <EChart option={view.option} height={view.height} label={`Comparação entre ${files.map((f) => f.title).join(', ')}`} />
    </>
  )
}
