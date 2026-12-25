import { useEffect, useState, type ReactNode } from 'react'
import { useManifest, useSeries } from './data.ts'
import { dateTime, day, num } from './format.ts'
import {
  answer, argumentsFor, changeText, compare, POVERTY_CLAIM, PRICE_CLAIM, sinceBefore, SERIES_IDS, startPoint, STARTS, TOPICS, TRICK_WHY, VERDICT_LABEL, verdict,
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

/** As telas, na ordem. O rótulo aparece na navegação lateral e no botão que leva à próxima. Com `cta`, esse botão é grande e usa o texto dele. */
const PARTS: { id: string; label: string; cta?: string }[] = [
  { id: 'pergunta', label: 'A pergunta' },
  { id: 'resposta', label: 'A resposta em uma frase' },
  { id: 'desde-quando', label: 'Desde quando?', cta: 'Mas tem mais...' },
  ...TOPICS.map((t) => ({ id: t.id, label: t.question })),
  { id: 'lados', label: 'O que cada lado diz?' },
  { id: 'nao-da', label: 'O que ainda não dá para saber?' },
  { id: 'de-novo', label: 'Mudou de ideia?' },
]

function goTo(id: string, block: ScrollLogicalPosition = 'start') {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block })
}

/**
 * Um giro da roda passa uma tela. Só com o encaixe do CSS, um giro curto não chega à metade da tela e ela volta.
 * Toque e teclado já funcionam com o encaixe. Dentro de uma tela mais alta que a janela, a rolagem é a normal.
 */
function useWheelSteps() {
  useEffect(() => {
    let startedAt = 0
    let lastEvent = 0
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const now = performance.now()
      const quiet = now - lastEvent
      lastEvent = now
      // Ignora a inércia do touchpad até haver uma pausa, com um limite para não prender ninguém.
      const elapsed = now - startedAt
      if (elapsed < 500 || (elapsed < 1200 && quiet < 150)) return e.preventDefault()

      const middle = window.innerHeight / 2
      const parts = [...document.querySelectorAll<HTMLElement>('.part')]
      const i = parts.findIndex((p) => p.getBoundingClientRect().bottom > middle)
      const box = parts[i]?.getBoundingClientRect()
      if (!box) return
      const down = e.deltaY > 0
      if (down ? box.bottom > window.innerHeight + 2 : box.top < -2) return
      const target = parts[i + (down ? 1 : -1)]
      if (!target) return
      e.preventDefault()
      startedAt = now
      goTo(target.id, !down && target.offsetHeight > window.innerHeight + 2 ? 'end' : 'start')
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => window.removeEventListener('wheel', onWheel)
  }, [])
}

/** Uma tela. Se o conteúdo não couber, ela cresce e a rolagem passa por dentro dela antes de seguir. */
function Part({ id, className = '', children }: { id: string; className?: string; children: ReactNode }) {
  const next = PARTS[PARTS.findIndex((p) => p.id === id) + 1]
  return (
    <section id={id} className={`part ${className}`} aria-labelledby={`${id}-titulo`}>
      <div className="wrap part-body">{children}</div>
      {next && (
        <div className="wrap">
          <button type="button" className={next.cta ? 'next cta' : 'next'} onClick={() => goTo(next.id)}>
            {next.cta ?? <>{next.label} <span aria-hidden="true">↓</span></>}
          </button>
        </div>
      )}
    </section>
  )
}

function Steps() {
  useWheelSteps()
  const [current, setCurrent] = useState(PARTS[0]!.id)
  useEffect(() => {
    // A faixa no meio da janela cruza uma tela por vez, mesmo quando ela é mais alta que a janela.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id)
      },
      // Sem `root` explícito, o navegador ignora a margem quando a página está dentro de um iframe de outro site.
      { root: document, rootMargin: '-50% 0px -49% 0px' },
    )
    for (const p of PARTS) {
      const el = document.getElementById(p.id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])
  const dark = current === 'pergunta' || current === 'de-novo'
  return (
    <nav className={`steps ${dark ? 'on-dark' : ''}`} aria-label="Partes da página">
      {PARTS.map((p) => (
        <a key={p.id} href={`#${p.id}`} aria-label={p.label} aria-current={current === p.id ? 'step' : undefined}><span>{p.label}</span></a>
      ))}
    </nav>
  )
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
    goTo('resposta')
  }

  return (
    <>
      <header id="pergunta" className="hero part">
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
      <main>
        {error && <p id="resposta" className="wrap loading" role="alert">Não foi possível carregar os dados: {error}</p>}
        {!error && !(files && manifest) && <p id="resposta" className="wrap loading">Carregando os dados…</p>}
        {files && manifest && <Answer files={files} manifest={manifest} vote={vote} />}
      </main>
    </>
  )
}

function Answer({ files, manifest, vote }: { files: Files; manifest: Manifest; vote?: Vote }) {
  const [start, setStart] = useState<StartId>('antes')
  // O truque vale só nesta tela: os temas continuam com o ponto de partida normal.
  const [trick, setTrick] = useState(false)
  const judge = (from: StartId) => TOPICS.map((topic) => {
    const rows = topic.measures.map((measure) => ({ measure, c: compare(files[measure.id]!, measure, from) }))
    return { topic, rows, result: verdict(rows.map((r) => r.c.status), topic.sameThing) }
  })
  const topics = judge(start)
  const shown = trick ? judge('pior') : topics
  const worstNow = trick ? shown.flatMap((t) => t.rows.filter((r) => r.c.isNow).map((r) => r.measure.label.toLowerCase())) : []
  const stale = manifest.series.filter((s) => s.error && SERIES_IDS.includes(s.id))
  const sides = argumentsFor(files)

  return (
    <>
      <Steps />
      <Part id="resposta" className="answer">
        <h2 id="resposta-titulo">Depende de onde você olha</h2>
        <p className="sentence">{answer(files)}</p>
        {stale.length > 0 && (
          <p className="why" role="status">A última coleta falhou para {stale.map((s) => s.title).join(', ')}. A página mostra o último dado obtido.</p>
        )}
      </Part>

      <Part id="desde-quando">
        <h2 id="desde-quando-titulo">Também depende de desde quando</h2>
        <p className="intro">Troque o ponto de partida e veja a resposta mudar.</p>
        <div className="start-line">
          <Starts value={trick ? undefined : start} onChange={(s) => { setStart(s); setTrick(false) }} />
          <button type="button" className="trick" aria-expanded={trick} onClick={() => setTrick(!trick)}>Mas tem um truque...</button>
        </div>
        <p className="why">{trick ? TRICK_WHY : STARTS.find((s) => s.id === start)!.why}</p>
        <Prism
          rays={shown.map((t) => ({
            id: t.topic.id,
            title: t.topic.title,
            result: t.result,
            moments: !trick ? undefined : t.rows.map(({ measure, c }) => ({
              id: measure.id,
              text: `${measure.short}: ${c.isNow ? 'agora' : day(c.from[0], files[measure.id]!.frequency)}`,
            })),
          }))}
        />
        {worstNow.length > 0 && (
          <p className="why">“Agora”: o indicador está hoje no pior ponto do governo, então não há melhora a mostrar, nem com o truque. É o caso de {worstNow.join(' e ')}.</p>
        )}
        <p className="why">
          “Misto”: uns indicadores melhoraram e outros não. “Contestado”: duas medições da mesma coisa não concordam.
        </p>
        {trick && <Tricks files={files} />}
      </Part>

      {topics.map(({ topic, rows, result }) => (
        <TopicPart key={topic.id} topic={topic} rows={rows} result={result} files={files} start={start} onStart={setStart} />
      ))}

      <Part id="lados">
        <h2 id="lados-titulo">O que cada lado diz</h2>
        <p className="intro">Os dois usam dados verdadeiros. Aqui, a comparação é sempre com antes de Milei.</p>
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
      </Part>

      <Unknown files={files} />
      <Revote before={vote} checkedAt={manifest.checkedAt} />
    </>
  )
}

function Starts({ value, onChange }: { value?: StartId; onChange: (s: StartId) => void }) {
  return (
    <div className="starts" role="group" aria-label="Comparar o dado mais recente com">
      {STARTS.map((s) => (
        <button key={s.id} type="button" aria-pressed={value === s.id} onClick={() => onChange(s.id)}>{s.label}</button>
      ))}
    </div>
  )
}

/** O mesmo truque dos dois lados: número verdadeiro, ponto de partida escolhido a dedo. */
function Tricks({ files }: { files: Files }) {
  const { before, peak, then } = POVERTY_CLAIM
  const points = (v: number) => num(Math.abs(v), 1)
  const ipc = files['ipc']!
  const from = startPoint(ipc, 'antes', 'cai')
  const to = ipc.points.at(-1)!
  const monthly = files['inflacao-mensal']!
  const top = startPoint(monthly, 'pior', 'cai')
  const now = monthly.points.at(-1)!
  return (
    <div className="sides tricks">
      <article>
        <h3>Como o governo usa</h3>
        <p>
          Em setembro de 2026, o ministro da Economia, Luis Caputo, <a href={POVERTY_CLAIM.post}>destacou no X</a> a
          queda da pobreza desde o 1º semestre de 2024, quando ela chegou ao pico: <a href={POVERTY_CLAIM.report}>de {num(peak[1], 1)}% para {num(then[1], 1)}%</a>.
        </p>
        <p>
          São {points(then[1] - peak[1])} pontos a menos. Só que o pico já foi no governo Milei. Desde antes
          dele, quando eram {num(before[1], 1)}%, a queda é de {points(then[1] - before[1])} pontos.
        </p>
        <p className="explain">No mesmo post, Caputo reconheceu que a pobreza subiu em relação ao semestre anterior.</p>
      </article>
      <article>
        <h3>Como os críticos usam</h3>
        <p>
          O truque deles é somar tudo desde o começo. Em agosto de 2026, a Revista Fórum, site brasileiro crítico a
          Milei, <a href={PRICE_CLAIM.post}>destacou no X</a> a inflação acumulada no governo: <a href={PRICE_CLAIM.report}>{num(PRICE_CLAIM.total, 1)}% até julho</a>.
        </p>
        <p>
          O número é oficial, e hoje já está em {num((to[1] / from[1] - 1) * 100, 0)}%. Só que ele cresce enquanto houver
          qualquer inflação{top[0] !== now[0] && <>, e por isso esconde que a alta mensal foi de {num(top[1], 1)}% em {day(top[0], 'M')} para {num(now[1], 1)}% em {day(now[0], 'M')}</>}.
        </p>
      </article>
    </div>
  )
}

/** Medidas em pixels, para o prisma nunca esticar. `tall` é a altura da linha quando ela também mostra as datas: no celular, elas ficam uma embaixo da outra. */
const PRISMS = [
  { name: 'wide', width: 560, apex: 190, top: 45, height: 140, first: 104, gap: 10, tall: 60 },
  { name: 'narrow', width: 150, apex: 58, top: 86, height: 68, first: 112, gap: 6, tall: 60 },
  { name: 'phone', width: 150, apex: 58, top: 86, height: 68, first: 112, gap: 6, tall: 124 },
]
const ROW = 60

/** Um feixe entra, quatro saem. A cor de cada um é o veredito com o ponto de partida escolhido. */
function Prism({ rays }: { rays: { id: string; title: string; result: Verdict; moments?: { id: string; text: string }[] }[] }) {
  const dated = rays.some((r) => r.moments)
  return (
    <div className={`prism ${dated ? 'dated' : ''}`}>
      {PRISMS.map(({ name, width, apex, height, gap, tall, ...at }) => {
        const row = dated ? tall : ROW
        // Com linhas mais altas, o prisma desce para continuar no meio.
        const top = at.top + (row - ROW) * 2
        const first = at.first + (row - ROW) * 2
        // Triângulo equilátero.
        const half = height / Math.sqrt(3)
        const edge = (y: number) => (half * (y - top)) / height
        return (
          <svg key={name} className={name} viewBox={`0 0 ${width} ${row * 4}`} width={width} height={row * 4} aria-hidden="true">
            <path className="beam" d={`M0 ${first + gap * 4.5} L${apex - edge(first + gap) + 4} ${first + gap}`} />
            {rays.map((r, i) => {
              const y = first + i * gap
              const x = apex + edge(y) - 5
              return <polygon key={r.id} className={`ray ${r.result}`} points={`${x},${y} ${width},${i * row + 12} ${width},${(i + 1) * row - 12} ${x},${y + gap * 0.7}`} />
            })}
            <polygon className="glass" points={`${apex},${top} ${apex + half},${top + height} ${apex - half},${top + height}`} />
          </svg>
        )
      })}
      <ul>
        {rays.map((r) => (
          <li key={r.id}>
            <a href={`#${r.id}`}>{r.title}</a> <b className={`pill ${r.result}`}>{VERDICT_LABEL[r.result]}</b>
            {r.moments && <p className="moments">{r.moments.map((m) => <span key={m.id}>{m.text} </span>)}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

type Row = { measure: Measure; c: Comparison }

function TopicPart({ topic, rows, result, files, start, onStart }: {
  topic: Topic; rows: Row[]; result: Verdict; files: Files; start: StartId; onStart: (s: StartId) => void
}) {
  const [head, ...rest] = rows as [Row, ...Row[]]
  return (
    <Part id={topic.id} className="topic">
      <div className="topic-head">
        <h2 id={`${topic.id}-titulo`}>{topic.question}</h2>
        <b className={`pill big ${result}`} role="status">{VERDICT_LABEL[result]}</b>
      </div>
      <Starts value={start} onChange={onStart} />
      <div className="topic-grid">
        <Headline row={head} files={files} />
        {/* Com dois indicadores, os dois recebem o mesmo peso. */}
        {rest.length === 1 ? (
          <Headline row={rest[0]!} files={files} />
        ) : (
          <ul className="rows">
            {rest.map(({ measure, c }) => {
              const f = files[measure.id]!.frequency
              return (
                <li key={measure.id}>
                  <details className="row">
                    <summary>
                      <h3>{measure.label}</h3>
                      <span className={`change ${c.status}`}>{changeText(measure, c)}</span>
                    </summary>
                    <p className="values">
                      {!c.isNow && <>{measure.format(c.from[1])} <small>{day(c.from[0], f)}</small> → </>}
                      {measure.format(c.to[1])} <small>{day(c.to[0], f)}</small>
                    </p>
                    <p className="explain">{measure.explain}</p>
                  </details>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {topic.id === 'precos' && <PriceLevel files={files} />}
      {topic.note && <p className="aside">{topic.note}</p>}
      <details>
        <summary>Fontes e ressalvas</summary>
        <div className="sources">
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
        </div>
      </details>
    </Part>
  )
}

function Headline({ row, files }: { row: Row; files: Files }) {
  return (
    <div>
      <h3>{row.measure.label}</h3>
      <p className="explain">{row.measure.explain}</p>
      <Bars row={row} files={files} />
      <p className={`change ${row.c.status}`}>{changeText(row.measure, row.c)}</p>
    </div>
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
    <Part id="nao-da">
      <h2 id="nao-da-titulo">O que ainda não dá para saber</h2>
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
    </Part>
  )
}

function Revote({ before, checkedAt }: { before?: Vote; checkedAt: string }) {
  const [after, setAfter] = useState<Vote>()
  const reply = !after
    ? undefined
    : !before
      ? `Sua resposta depois dos dados: ${voteLabel(after)}.`
      : before === after
        ? `Você manteve “${voteLabel(after)}”. Agora sabe quais dados sustentam isso e quais pesam contra.`
        : `Você foi de “${voteLabel(before)}” para “${voteLabel(after)}”.`
  return (
    <section id="de-novo" className="part revote" aria-labelledby="de-novo-titulo">
      <div className="wrap part-body">
        <h2 id="de-novo-titulo">{before ? 'Mudou de ideia?' : 'E agora, o que você acha?'}</h2>
        {before && <p>No começo, você respondeu “{voteLabel(before)}”. E agora?</p>}
        <div className="ballot" role="group" aria-label="Seu voto depois dos dados">
          {VOTES.map((v) => (
            <button key={v.id} type="button" aria-pressed={after === v.id} onClick={() => setAfter(v.id)}>{v.label}</button>
          ))}
        </div>
        <p className="reply" role="status">{reply}</p>
        <p><a href={`${import.meta.env.BASE_URL}painel/`}>Explorar todos os gráficos</a></p>
      </div>
      <footer className="wrap">
        <p>
          Fontes: INDEC, BCRA e Ministério da Economia da Argentina (parte via datos.gob.ar), ArgentinaDatos e Observatório da Dívida Social da UCA.
          Os dados podem ser revisados pelas fontes. Última coleta: {dateTime(checkedAt)}.
        </p>
      </footer>
    </section>
  )
}
