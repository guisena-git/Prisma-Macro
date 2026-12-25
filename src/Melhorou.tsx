import { useState } from 'react'
import { useManifest, useSeries } from './data.ts'
import { dateTime, day, num } from './format.ts'
import {
  answer, argumentsFor, changeText, compare, sinceBefore, SERIES_IDS, startPoint, STARTS, TOPICS, VERDICT_LABEL, verdict,
  type Comparison, type Files, type Measure, type StartId, type Topic, type Verdict,
} from './veredito.ts'
import type { Manifest } from './types.ts'

const VOTES = [
  { id: 'sim', label: 'Melhorou' },
  { id: 'nao', label: 'Piorou' },
  { id: 'depende', label: 'Depende' },
  { id: 'nsei', label: 'Não sei' },
] as const
type Vote = (typeof VOTES)[number]['id']
const voteLabel = (v: Vote) => VOTES.find((x) => x.id === v)!.label

const KEY = 'prisma:melhorou:voto'

/** O navegador pode bloquear o armazenamento; nesse caso o voto vale só até fechar a página. */
function readVote(): Vote | undefined {
  try {
    const saved = localStorage.getItem(KEY)
    return VOTES.find((v) => v.id === saved)?.id
  } catch {
    return undefined
  }
}
function saveVote(vote: Vote) {
  try {
    localStorage.setItem(KEY, vote)
  } catch {
    // Sem armazenamento, segue só na memória.
  }
}

export function Melhorou() {
  const [vote, setVote] = useState(readVote)
  const { data: manifest, error: manifestError } = useManifest()
  const { data, error: seriesError } = useSeries(SERIES_IDS)
  const error = manifestError ?? seriesError
  const files: Files | undefined = data && Object.fromEntries(data.map((f) => [f.id, f]))

  const cast = (v: Vote) => {
    setVote(v)
    saveVote(v)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('resposta')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' })
  }

  return (
    <>
      <header className="hero">
        <nav className="bar" aria-label="Site">
          <strong>Prisma Macro</strong>
          <a href={`${import.meta.env.BASE_URL}painel/`}>Todos os gráficos</a>
        </nav>
        <div className="hero-body">
          <h1>A Argentina melhorou com Milei?</h1>
          <p className="lead">Javier Milei governa desde 10 de dezembro de 2023. Antes de ver os dados: o que você acha?</p>
          <div className="ballot" role="group" aria-label="Seu voto">
            {VOTES.map((v) => (
              <button key={v.id} type="button" aria-pressed={vote === v.id} onClick={() => cast(v.id)}>{v.label}</button>
            ))}
          </div>
          <p className="hero-foot">
            <a href="#resposta">Pular para a resposta</a>
            <span>Seu voto fica só neste navegador.</span>
          </p>
        </div>
      </header>
      <main id="resposta">
        {error && <p className="wrap" role="alert">Não foi possível carregar os dados: {error}</p>}
        {!error && !(files && manifest) && <p className="wrap loading">Carregando os dados…</p>}
        {files && manifest && <Answer files={files} manifest={manifest} vote={vote} />}
      </main>
      <footer className="wrap">
        <p>
          Fontes: INDEC, BCRA e Ministério da Economia da Argentina (parte via datos.gob.ar), ArgentinaDatos e Observatório da Dívida Social da UCA.
          Os dados podem ser revisados pelas fontes.
        </p>
        {manifest && <p>Última coleta: {dateTime(manifest.checkedAt)}.</p>}
      </footer>
    </>
  )
}

function Answer({ files, manifest, vote }: { files: Files; manifest: Manifest; vote?: Vote }) {
  const [start, setStart] = useState<StartId>('antes')
  const topics = TOPICS.map((topic) => {
    const rows = topic.measures.map((measure) => ({ measure, c: compare(files[measure.id]!, measure, start) }))
    return { topic, rows, result: verdict(rows.map((r) => r.c.status), topic.sameThing) }
  })
  const stale = manifest.series.filter((s) => s.error && SERIES_IDS.includes(s.id))
  const sides = argumentsFor(files)

  return (
    <>
      <section className="wrap answer" aria-labelledby="em-uma-frase">
        <h2 id="em-uma-frase">Depende de onde você olha</h2>
        <p className="sentence">{answer(files)}</p>
      </section>

      <section className="wrap" aria-labelledby="desde-quando">
        <h2 id="desde-quando">E depende de desde quando</h2>
        <p>Troque o ponto de partida e veja a resposta mudar.</p>
        <div className="starts-bar">
          <div className="starts" role="group" aria-label="Comparar o dado mais recente com">
            {STARTS.map((s) => (
              <button key={s.id} type="button" aria-pressed={start === s.id} onClick={() => setStart(s.id)}>{s.label}</button>
            ))}
          </div>
        </div>
        <p className="why">{STARTS.find((s) => s.id === start)!.why}</p>
        <Prism rays={topics.map((t) => ({ title: t.topic.title, result: t.result }))} />
        {stale.length > 0 && (
          <p className="why" role="status">A última coleta falhou para {stale.map((s) => s.title).join(', ')}. Os cartões mostram o último dado obtido.</p>
        )}
        <div className="cards">
          {topics.map(({ topic, rows, result }) => (
            <Card key={topic.id} topic={topic} rows={rows} result={result} files={files} />
          ))}
        </div>
        <p className="why">
          “Misto” quer dizer que uns indicadores melhoraram e outros não. “Contestado” quer dizer que duas medições da mesma coisa não concordam.
        </p>
      </section>

      <section className="wrap" aria-labelledby="lados">
        <h2 id="lados">O que cada lado diz</h2>
        <p>Os dois usam dados verdadeiros. Aqui, a comparação é sempre com antes de Milei.</p>
        <div className="sides">
          <article className="side melhor">
            <h3>Quem vê melhora</h3>
            <p>O país vinha de uma inflação fora de controle. Arrumar isso tem um custo no começo, e era preciso começar por aí.</p>
            <ul>{sides.better.map((t) => <li key={t}>{t}</li>)}</ul>
          </article>
          <article className="side pior">
            <h3>Quem vê piora</h3>
            <p>Inflação menor não basta se falta trabalho. O ajuste foi pago por quem perdeu emprego e renda, e a economia voltou a encolher.</p>
            <ul>{sides.worse.map((t) => <li key={t}>{t}</li>)}</ul>
          </article>
        </div>
      </section>

      <Unknown files={files} />
      <Revote before={vote} />
    </>
  )
}

/** Um feixe entra, quatro saem. A cor de cada um é o veredito com o ponto de partida escolhido. */
function Prism({ rays }: { rays: { title: string; result: Verdict }[] }) {
  return (
    <div className="prism">
      <svg viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden="true">
        <path className="beam" d="M0 150 L118 120" />
        {rays.map((r, i) => (
          <polygon key={r.title} className={`ray ${r.result}`} points={`${168 + i * 6},${104 + i * 11} 400,${i * 60 + 12} 400,${i * 60 + 48} ${168 + i * 6},${111 + i * 11}`} />
        ))}
        <polygon className="glass" points="150,40 222,190 78,190" />
      </svg>
      <ul>
        {rays.map((r) => (
          <li key={r.title}><span>{r.title}</span> <b className={r.result}>{VERDICT_LABEL[r.result]}</b></li>
        ))}
      </ul>
    </div>
  )
}

type Row = { measure: Measure; c: Comparison }

function Card({ topic, rows, result, files }: { topic: Topic; rows: Row[]; result: Verdict; files: Files }) {
  const [head, ...rest] = rows as [Row, ...Row[]]
  return (
    <article className="card">
      <div className="card-head">
        <h3>{topic.title}</h3>
        <b className={`pill ${result}`}>{VERDICT_LABEL[result]}</b>
      </div>
      <h4>{head.measure.label}</h4>
      <p className="explain">{head.measure.explain}</p>
      <Bars row={head} files={files} />
      <p className={`change ${head.c.status}`}>{changeText(head.measure, head.c)}</p>
      <ul className="rows">
        {rest.map(({ measure, c }) => {
          const f = files[measure.id]!.frequency
          return (
            <li key={measure.id}>
              <h4>{measure.label}</h4>
              <p className={`change ${c.status}`}>{changeText(measure, c)}</p>
              <p className="values">
                {!c.isNow && <>{measure.format(c.from[1])} <small>{day(c.from[0], f)}</small> → </>}
                {measure.format(c.to[1])} <small>{day(c.to[0], f)}</small>
              </p>
              <p className="explain">{measure.explain}</p>
            </li>
          )
        })}
      </ul>
      {topic.id === 'precos' && <PriceLevel files={files} />}
      {topic.note && <p className="explain">{topic.note}</p>}
      <details>
        <summary>Fontes e ressalvas</summary>
        {rows.map(({ measure }) => {
          const file = files[measure.id]!
          return (
            <div key={measure.id}>
              <h4>{file.title}</h4>
              <p><a href={file.source.url} target="_blank" rel="noreferrer">{file.source.name}</a>. Unidade: {file.unit}.</p>
              <ul>{file.caveats.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          )
        })}
      </details>
    </article>
  )
}

function Bars({ row: { measure, c }, files }: { row: Row; files: Files }) {
  const f = files[measure.id]!.frequency
  const bars = c.isNow ? [c.to] : [c.from, c.to]
  const low = Math.min(0, ...bars.map((b) => b[1]))
  const span = Math.max(0, ...bars.map((b) => b[1])) - low
  return (
    <dl className="bars">
      {bars.map((b, i) => (
        <div key={b[0]}>
          <dt>{day(b[0], f)}</dt>
          <dd>
            <span className="track">
              <span
                className={`fill ${i === bars.length - 1 ? c.status : 'start'}`}
                style={{ left: `${((Math.min(0, b[1]) - low) / span) * 100}%`, width: `${(Math.abs(b[1]) / span) * 100}%` }}
              />
            </span>
            <strong>{measure.format(b[1])}</strong>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function PriceLevel({ files }: { files: Files }) {
  const ipc = files['ipc']!
  const from = startPoint(ipc, 'antes', 'cai')
  const to = ipc.points.at(-1)!
  return (
    <p className="aside">
      <b>Inflação menor não é preço menor.</b> Os preços continuam subindo, só que mais devagar. O que custava 100 pesos em {day(from[0], 'M')} custava{' '}
      {num((to[1] / from[1]) * 100)} em {day(to[0], 'M')}.
    </p>
  )
}

function Unknown({ files }: { files: Files }) {
  const risk = files['risco-pais']!
  const riskFrom = startPoint(risk, 'antes', 'cai')
  const riskTo = risk.points.at(-1)!
  const investment = sinceBefore(files, 'investimento')
  const investmentChange = (investment.to[1] / investment.from[1] - 1) * 100
  return (
    <section className="wrap" aria-labelledby="nao-da">
      <h2 id="nao-da">O que ainda não dá para saber</h2>
      <div className="unknown">
        <article>
          <h3>Se vai durar</h3>
          <p>Três anos medem o curto prazo. O longo prazo ainda não tem resposta, só sinais, e eles apontam para lados diferentes:</p>
          <ul>
            <li>O investimento está {num(Math.abs(investmentChange))}% {investmentChange < 0 ? 'abaixo' : 'acima'} do {day(investment.from[0], 'T')}.</li>
            <li>
              O risco-país, que mede a desconfiança de quem empresta, foi de {num(riskFrom[1])} para {num(riskTo[1])} pontos ({day(riskTo[0])}). Quanto menor, melhor.
            </li>
            <li>As reservas líquidas, o que sobra depois de descontar o que o Banco Central deve, não estão aqui: as estimativas divergem até sobre o sinal.</li>
            <li>A dívida pública também ainda não está neste site.</li>
          </ul>
        </article>
        <article>
          <h3>Quanto se deve a Milei</h3>
          <p>
            “Melhorou durante o governo” não é o mesmo que “melhorou por causa dele”. O mesmo vale para o que piorou. Clima, preços internacionais e a herança
            do governo anterior também pesam, e estes dados não separam uma coisa da outra.
          </p>
        </article>
        <article>
          <h3>Como ficou para todo mundo</h3>
          <p>As médias escondem pessoas. Dois grupos grandes ficaram de fora porque os dados pedem cuidado:</p>
          <ul>
            <li><b>Trabalhadores informais:</b> a pesquisa de salários deles chega com meses de atraso, o que distorce a conta quando a inflação muda rápido.</li>
            <li><b>Aposentados:</b> a série da aposentadoria mínima não inclui os bônus pagos à parte. Sem eles, a comparação enganaria.</li>
          </ul>
        </article>
      </div>
    </section>
  )
}

function Revote({ before }: { before?: Vote }) {
  const [after, setAfter] = useState<Vote>()
  const reply = !after
    ? undefined
    : !before
      ? `Sua resposta depois dos dados: ${voteLabel(after)}.`
      : before === after
        ? `Você manteve “${voteLabel(after)}”. Agora sabe quais dados sustentam isso e quais pesam contra.`
        : `Você foi de “${voteLabel(before)}” para “${voteLabel(after)}”.`
  return (
    <section className="revote" aria-labelledby="de-novo">
      <div className="wrap">
        <h2 id="de-novo">{before ? 'Mudou de ideia?' : 'E agora, o que você acha?'}</h2>
        {before && <p>No começo, você respondeu “{voteLabel(before)}”. E agora?</p>}
        <div className="ballot" role="group" aria-label="Seu voto depois dos dados">
          {VOTES.map((v) => (
            <button key={v.id} type="button" aria-pressed={after === v.id} onClick={() => setAfter(v.id)}>{v.label}</button>
          ))}
        </div>
        <p className="reply" role="status">{reply}</p>
        <p><a href={`${import.meta.env.BASE_URL}painel/`}>Explorar todos os gráficos</a></p>
      </div>
    </section>
  )
}
