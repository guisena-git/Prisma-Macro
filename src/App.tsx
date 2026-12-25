import { useMemo, useState } from 'react'
import { Compare } from './Compare.tsx'
import { rangeStart, RANGES, since, useManifest, useSeries, valueAt, type RangeId } from './data.ts'
import { EChart, useTheme } from './EChart.tsx'
import { dateTime, day, num } from './format.ts'
import { singleOption } from './options.ts'
import type { Manifest } from './types.ts'

const GROUPS: { title: string; charts: { title: string; ids: string[] }[] }[] = [
  {
    title: 'A inflação está caindo?',
    charts: [
      { title: 'Inflação mensal: geral e núcleo', ids: ['inflacao-mensal', 'inflacao-nucleo'] },
      { title: 'Inflação em 12 meses: passada e esperada', ids: ['inflacao-12m', 'inflacao-esperada'] },
    ],
  },
  {
    title: 'O peso está se sustentando?',
    charts: [
      { title: 'Dólar e banda cambial', ids: ['dolar-atacado', 'dolar-blue', 'dolar-ccl', 'banda-teto', 'banda-piso'] },
      { title: 'Juros TAMAR', ids: ['juros-tamar'] },
    ],
  },
  {
    title: 'O país consegue pagar suas dívidas?',
    charts: [
      { title: 'Reservas internacionais brutas', ids: ['reservas-brutas'] },
      { title: 'Compras de dólares pelo BCRA', ids: ['compras-bcra'] },
      { title: 'Risco-país', ids: ['risco-pais'] },
    ],
  },
  {
    title: 'A economia está crescendo?',
    charts: [
      { title: 'Atividade econômica (EMAE)', ids: ['atividade'] },
      { title: 'Crédito ao setor privado, real', ids: ['credito-real'] },
      { title: 'Base monetária, real', ids: ['base-monetaria-real'] },
    ],
  },
]

export function App() {
  const { data: manifest, error } = useManifest()
  const [range, setRange] = useState<RangeId>('1a')

  return (
    <>
      <header>
        <h1><a href={import.meta.env.BASE_URL}>Prisma Macro</a> <span>Argentina</span></h1>
        {manifest && <p className="note">Última coleta: {dateTime(manifest.checkedAt)}</p>}
      </header>
      <main>
        {error && <p role="alert">Não foi possível carregar os dados: {error}</p>}
        {!manifest && !error && <p className="note">Carregando…</p>}
        {manifest && (
          <>
            <Tiles />
            <div className="toolbar">
              <div className="segmented" role="group" aria-label="Período">
                {RANGES.map((r) => (
                  <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
                ))}
              </div>
            </div>
            {GROUPS.map((g) => (
              <section key={g.title}>
                <h2>{g.title}</h2>
                <div className="charts">
                  {g.charts.map((c) => <ChartCard key={c.title} {...c} manifest={manifest} range={range} />)}
                </div>
              </section>
            ))}
            <Compare manifest={manifest} range={range} />
          </>
        )}
      </main>
      <footer className="note">
        Fontes: BCRA, INDEC (via datos.gob.ar) e ArgentinaDatos. Os dados podem ser revisados pelas fontes. Este site não é recomendação de investimento.
      </footer>
    </>
  )
}

const TILE_IDS = ['inflacao-mensal', 'inflacao-12m', 'dolar-atacado', 'banda-teto', 'reservas-brutas', 'risco-pais', 'juros-tamar', 'inflacao-esperada']

const signed = (v: number, decimals = 0) => `${v > 0 ? '+' : ''}${num(v, decimals)}`

function daysBefore(date: string, days: number): string {
  const d = new Date(`${date}T00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

function Tiles() {
  const { data, error } = useSeries(TILE_IDS)
  if (error) return <p role="alert">Não foi possível carregar os destaques: {error}</p>
  if (!data) return <div className="tiles tiles-loading" />
  const [monthly, yearly, dollar, ceiling, reserves, risk, tamar, expected] = data.map((f) => f.points)
  const last = (p = monthly!) => p.at(-1)!
  const change30 = (p: typeof monthly) => {
    const [date, value] = last(p)
    const before = valueAt(p!, daysBefore(date, 30))
    return before ? value - before[1] : undefined
  }
  const [dollarDate, dollarValue] = last(dollar)
  const top = valueAt(ceiling!, dollarDate)
  const reservesChange = change30(reserves)
  const riskChange = change30(risk)

  const tiles = [
    { label: 'Inflação', value: `${num(last(monthly)[1], 1)}%`, detail: `${num(last(yearly)[1], 1)}% em 12 meses`, date: day(last(monthly)[0], 'M') },
    {
      label: 'Dólar atacado', value: `$ ${num(dollarValue)}`, date: day(dollarDate),
      detail: top && `${num(Math.abs(1 - dollarValue / top[1]) * 100, 1)}% ${dollarValue <= top[1] ? 'abaixo' : 'acima'} do teto da banda`,
    },
    {
      label: 'Reservas brutas', value: `US$ ${num(last(reserves)[1] / 1000, 1)} bi`, date: day(last(reserves)[0]),
      detail: reservesChange !== undefined && `${signed(reservesChange / 1000, 1)} bi em 30 dias`,
    },
    {
      label: 'Risco-país', value: num(last(risk)[1]), date: day(last(risk)[0]),
      detail: riskChange !== undefined && `${signed(riskChange)} pontos em 30 dias`,
    },
    {
      label: 'Juros TAMAR', value: `${num(last(tamar)[1], 1)}%`, date: day(last(tamar)[0]),
      detail: `ao ano, nominal. Inflação esperada: ${num(last(expected)[1], 1)}%`,
    },
  ]
  return (
    <div className="tiles">
      {tiles.map((t) => (
        <div className="card tile" key={t.label}>
          <h3>{t.label}</h3>
          <strong>{t.value}</strong>
          {t.detail && <p>{t.detail}</p>}
          <time>{t.date}</time>
        </div>
      ))}
    </div>
  )
}

function ChartCard({ title, ids, manifest, range }: { title: string; ids: string[]; manifest: Manifest; range: RangeId }) {
  const theme = useTheme()
  const { data: files, error } = useSeries(ids)
  const start = rangeStart(range, manifest.checkedAt)
  const option = useMemo(
    () => files && singleOption(files, files.map((f) => since(f.points, start)), theme),
    [files, start, theme],
  )
  const metas = ids.flatMap((id) => manifest.series.find((s) => s.id === id) ?? [])
  const stale = metas.filter((m) => m.error)
  const units = [...new Set(metas.map((m) => m.unit))]

  return (
    <article className="card">
      <h3>{title}</h3>
      <p className="note">{units.join(' · ')}</p>
      {stale.length > 0 && (
        <p className="warning" role="status">
          ⚠ A última coleta falhou para {stale.map((m) => m.title).join(', ')}. O gráfico mostra dados coletados em {dateTime(stale[0]!.fetchedAt)}.
        </p>
      )}
      {error && <p className="note" role="alert">Não foi possível carregar: {error}</p>}
      {option ? <EChart option={option} height={280} label={title} /> : <div style={{ height: 280 }} />}
      <details>
        <summary>Dados, fontes e ressalvas</summary>
        {metas.map((m) => {
          const file = files?.find((f) => f.id === m.id)
          return (
            <div key={m.id} className="series-info">
              <h4>{m.title}</h4>
              <p>
                {m.source.name}, <a href={m.source.url} target="_blank" rel="noreferrer">série {m.source.seriesId}</a>. Último dado: {day(m.lastDate, m.frequency)}.{' '}
                <a href={`${import.meta.env.BASE_URL}data/${m.id}.json`} target="_blank" rel="noreferrer">JSON</a>
              </p>
              <ul>{m.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
              {file && (
                <table>
                  <caption>Últimos valores ({m.unit})</caption>
                  <tbody>
                    {file.points.slice(-6).reverse().map(([d, v]) => (
                      <tr key={d}><th scope="row">{day(d, m.frequency)}</th><td>{num(v, m.decimals)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )
        })}
      </details>
    </article>
  )
}
