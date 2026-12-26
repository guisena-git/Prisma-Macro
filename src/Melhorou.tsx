import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { useManifest, useSeries } from './data.ts'
import { dateTime, day, num } from './format.ts'
import {
  answer, argumentsFor, changeText, compare, doubt, handpicked, INFORMAL_DEBATE, POVERTY_CLAIM, POVERTY_DOUBT, POVERTY_RECENT, recentStatus, sinceBefore, SERIES_IDS, SIDES, startExample, startPoint, STARTS, TOPICS, unmovable, VERDICT_LABEL, verdict,
  type Comparison, type Files, type Measure, type Side, type StartId, type Status, type Topic, type Verdict,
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

/** O painel com todos os gráficos está sem links por enquanto. Para voltar a mostrar, troque para true. A página /painel/ continua no ar. */
const SHOW_PANEL: boolean = false

/** As telas, na ordem. O rótulo aparece na navegação lateral e no botão que leva à próxima. Com `cta`, esse botão é grande e usa o texto dele. */
const PARTS: { id: string; label: string; cta?: string }[] = [
  { id: 'pergunta', label: 'A pergunta' },
  { id: 'resposta', label: 'A resposta em uma frase' },
  { id: 'desde-quando', label: 'Desde quando?', cta: 'Mas tem mais...' },
  { id: 'truque', label: 'Qual é o truque?', cta: 'Mas tem um truque...' },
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
          {SHOW_PANEL && <a href={`${import.meta.env.BASE_URL}painel/`}>Todos os gráficos</a>}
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
  const judge = (from: StartId) => TOPICS.map((topic) => {
    const rows = topic.measures.map((measure) => ({ measure, c: compare(files[measure.id]!, measure, from) }))
    return { topic, rows, result: verdict(rows.map((r) => r.c.status), topic.other && compare(files[topic.other.id]!, topic.other, from).status, recentStatus(topic, files[topic.measures[0]!.id]!, from)) }
  })
  const topics = judge(start)
  const poverty = (from: StartId) => judge(from).find((t) => t.topic.id === 'pobreza')!.result
  const stale = manifest.series.filter((s) => s.error && SERIES_IDS.includes(s.id))
  const sides = argumentsFor(files)

  return (
    <>
      <Steps />
      <Part id="resposta" className="answer">
        <h2 id="resposta-titulo">A resposta depende do que você olha</h2>
        <p className="sentence">{answer(files)}</p>
        {stale.length > 0 && (
          <p className="why" role="status">A última coleta falhou para {stale.map((s) => s.title).join(', ')}. A página mostra o último dado obtido.</p>
        )}
      </Part>

      <Part id="desde-quando">
        <h2 id="desde-quando-titulo">Também depende de desde quando você compara</h2>
        <p className="intro">{startExample(poverty('antes'), poverty('ano'), judge('ano').some(overruled))}</p>
        <Starts value={start} onChange={setStart} />
        <p className="why">{STARTS.find((s) => s.id === start)!.why}</p>
        <Prism rays={topics.map((t) => ({ id: t.topic.id, title: t.topic.title, result: t.result }))} />
        <p className="why">
          O veredito segue a fonte oficial. “Misto”: uns indicadores melhoraram e outros não.
          {topics.some((t) => t.result === 'divergem') && ' “Fontes divergem”: outra medição séria mostra uma mudança clara que a oficial não mostra.'}
          {topics.some(overruled) && ' A exceção é a pobreza há um ano: a taxa oficial só vai até junho, e as medições mais recentes mostram uma alta clara. O veredito será revisto quando sair a taxa do 2º semestre, em 31 de março de 2027.'}
        </p>
      </Part>

      <Trick files={files} normal={judge('antes')} />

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

type Judged = { topic: Topic; rows: Row[]; result: Verdict }

/** A pessoa escolhe um lado e cada indicador passa a usar a data que mais ajuda esse lado. Não depende da data escolhida na tela anterior. */
function Trick({ files, normal }: { files: Files; normal: Judged[] }) {
  const [side, setSide] = useState<Side>()
  const stage = useRef<HTMLDivElement>(null)
  // Os botões e o prisma precisam caber juntos na tela, para a pessoa ver as cores mudarem.
  useEffect(() => {
    if (side && stage.current!.getBoundingClientRect().bottom > innerHeight) stage.current!.scrollIntoView({ behavior: 'smooth' })
  }, [side])
  // Só entram os dados oficiais, os mesmos que os dois lados usam.
  const pick = (by: Side): Judged[] => TOPICS.map((topic) => {
    const rows = topic.measures.map((measure) => ({ measure, c: handpicked(files[measure.id]!, measure, by) }))
    return { topic, rows, result: verdict(rows.map((r) => r.c.status)) }
  })
  const fixed = unmovable(files)
  return (
    <Part id="truque">
      {/* O título visível é a escolha entre os dois lados; este é só para leitores de tela. */}
      <h2 id="truque-titulo" className="unseen">Mas tem um truque...</h2>
      <div ref={stage} className="stage">
        <div className="camps" role="group" aria-label="Escolher as datas que mais ajudam um lado">
          {SIDES.map((s) => (
            <button key={s.id} type="button" aria-pressed={side === s.id} onClick={() => setSide(side === s.id ? undefined : s.id)}>{s.label}</button>
          ))}
        </div>
        <Prism
          rays={(side ? pick(side) : normal).map((t) => ({
            id: t.topic.id,
            title: t.topic.title,
            result: t.result,
            moments: side && t.rows.map(({ measure, c }) => ({
              id: measure.id,
              text: `${measure.short}: ${day(c.from[0], files[measure.id]!.frequency)}`,
            })),
          }))}
        />
      </div>
      <p className="picked">{side ? 'Nenhum número é falso. Só escolhemos as datas do início da comparação.' : 'Por enquanto, tudo é comparado com antes de Milei.'}</p>
      {side && <p className="why">Em cada indicador, usamos a data que mais ajuda o lado escolhido. A regra é a mesma para os dois.</p>}
      {side && fixed && <p className="fixed"><b>Mas nem tudo dá para maquiar.</b> Com qualquer data, {fixed}.</p>}
      <div className="more">
        <details className="row">
          <summary><h3>Quem faz isso na vida real?</h3></summary>
          <Examples />
        </details>
      </div>
    </Part>
  )
}

/** O mesmo truque dos dois lados: número verdadeiro, ponto de partida escolhido a dedo. */
function Examples() {
  const { before, peak, low, then } = POVERTY_CLAIM
  const pct = (v: number) => `${num(v, 1)}%`
  const gap = (a: number, b: number) => num(Math.abs(a - b), 1)
  return (
    <div className="tricks">
      <p>Na pobreza, os dois lados usam o mesmo dado oficial. Só mudam o ponto de partida.</p>
      <div className="sides">
        <article>
          <h3>Como o governo usa: começa no pior momento</h3>
          <p>
            Em setembro de 2026, o ministro da Economia, Luis Caputo, <a href={POVERTY_CLAIM.post}>destacou no X</a> a queda desde o 1º semestre
            de 2024: <a href={POVERTY_CLAIM.report}>de {pct(peak[1])} para {pct(then[1])}</a>. São {gap(peak[1], then[1])} pontos a menos.
          </p>
          <p><b>O que fica de fora:</b> esse pico já foi no governo Milei. No mesmo post, Caputo reconheceu a alta no último semestre.</p>
        </article>
        <article>
          <h3>Como os críticos usam: começam no melhor momento</h3>
          <p>
            Em dezembro de 2026, o site Brasil 247 publicou: <a href={POVERTY_CLAIM.critic}>“Em três anos, Milei mergulha a Argentina na pobreza”</a>. O
            aumento oficial que cita, de {gap(then[1], low[1])} pontos, é só o do último semestre: de {pct(low[1])} para {pct(then[1])}.
          </p>
          <p>
            <b>O que fica de fora:</b> os {pct(low[1])} também foram no governo Milei, e eram o nível mais baixo em anos. A matéria não diz que, antes dele, a taxa
            era de {pct(before[1])}.
          </p>
        </article>
      </div>
      <article>
        <h3>E desde antes de Milei?</h3>
        <p>
          De {pct(before[1])} para {pct(then[1])}: queda de {gap(before[1], then[1])} pontos. Menos do que o governo destaca, e o contrário do que o título da Brasil 247
          sugere. 
        </p>
        <a href="#pobreza">O tamanho da queda é discutido.</a>
      </article>
    </div>
  )
}

/** Medidas em pixels, para o prisma nunca esticar. `tall` é a altura da linha quando ela também mostra as datas: no celular, elas ficam uma embaixo da outra. */
const PRISMS = [
  { name: 'wide', stamp: ['Datas escolhidas a dedo'], width: 560, apex: 190, top: 45, height: 140, first: 104, gap: 10, tall: 60 },
  { name: 'narrow', stamp: ['Datas', 'escolhidas', 'a dedo'], width: 150, apex: 58, top: 86, height: 68, first: 112, gap: 6, tall: 60 },
  { name: 'phone', stamp: ['Datas', 'escolhidas', 'a dedo'], width: 150, apex: 58, top: 86, height: 68, first: 112, gap: 6, tall: 124 },
]
const ROW = 60

/** Um feixe entra, quatro saem. A cor de cada um é o veredito com o ponto de partida escolhido. */
function Prism({ rays }: { rays: { id: string; title: string; result: Verdict; moments?: { id: string; text: string }[] }[] }) {
  const dated = rays.some((r) => r.moments)
  return (
    <div className={`prism ${dated ? 'dated' : ''}`}>
      {PRISMS.map(({ name, stamp, width, apex, height, gap, tall, ...at }) => {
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
            {/* Fica dentro do desenho para acompanhar quem recortar ou fotografar a tela. */}
            {dated && stamp.map((line, i) => <text key={line} className="stamp" x="0" y={top + height + 26 + i * 16}>{line}</text>)}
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
  const head = rows[0]!
  const { other } = topic
  const recent = recentStatus(topic, files[head.measure.id]!, start)
  const details = useRef<HTMLDetailsElement>(null)
  const explain = () => {
    details.current!.open = true
    details.current!.querySelector('summary')!.focus({ preventScroll: true })
    details.current!.scrollIntoView({ block: 'nearest' })
  }
  return (
    <Part id={topic.id} className="topic">
      <div className="topic-head">
        <h2 id={`${topic.id}-titulo`}>{topic.question}</h2>
        <b className={`pill big ${result}`} role="status">{VERDICT_LABEL[result]}</b>
      </div>
      {other && <Doubt row={head} other={other} recent={recent} files={files} start={start} onOpen={explain} />}
      <Starts value={start} onChange={onStart} />
      <div className="topic-grid">
        {/* Até dois indicadores, ou duas medições da mesma coisa, ficam abertos e com o mesmo peso. Com mais, todos ficam recolhidos. */}
        {rows.length <= 2 ? (
          <>
            {rows.map((row) => <Headline key={row.measure.id} row={row} files={files} />)}
            {other && <Headline row={{ measure: other, c: compare(files[other.id]!, other, start) }} files={files} />}
          </>
        ) : (
          <ul className="rows">
            {rows.map(({ measure, c }) => (
              <li key={measure.id}>
                <details className="row">
                  <summary>
                    <h3>{measure.label}</h3>
                    <span className={`change ${c.status}`}>{changeText(measure, c)}</span>
                    {measure.disputed && c.status !== 'igual' && <small className="disputed">O tamanho é discutido.</small>}
                  </summary>
                  <p className="explain">{measure.explain}</p>
                  <Bars row={{ measure, c }} files={files} />
                  {measure.id === 'salario-informal' && <InformalDebate />}
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
      {topic.id === 'precos' && <PriceLevel files={files} />}
      {topic.note && <p className="aside">{topic.note}</p>}
      {other && (overruled({ rows, result }) ? <WhyWorse ref={details} /> : <WhyDoubt ref={details} />)}
      <details>
        <summary>Fontes e ressalvas</summary>
        <div className="sources">
          {[...topic.measures, ...(topic.other ? [topic.other] : [])].map((measure) => {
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

/** Só quando há outra medição da mesma coisa: a ressalva acompanha a cor do veredito. Tocar nela abre a explicação. */
function Doubt({ row: { c }, other, recent, files, start, onOpen }: {
  row: Row; other: Measure; recent?: Status; files: Files; start: StartId; onOpen: () => void
}) {
  const text = doubt({ status: c.status, fell: c.to[1] < c.from[1] }, compare(files[other.id]!, other, start).status, recent)
  if (!text) return null
  return (
    <div className="doubt">
      <button type="button" onClick={onOpen}>{text}</button>
    </div>
  )
}

/** O veredito seguiu as medições mais recentes, e não a oficial. */
const overruled = ({ rows, result }: { rows: Row[]; result: Verdict }) => rows.every((r) => r.c.status === 'igual') && result === 'pior'

function WhyWorse({ ref }: { ref: Ref<HTMLDetailsElement> }) {
  const { from, to, fromReport, toReport } = POVERTY_RECENT
  return (
    <details className="row why-doubt" ref={ref}>
      <summary><h3>Por que “Piorou”, se o dado oficial quase não mudou?</h3></summary>
      <p className="explain">
        A taxa oficial sai por semestre e ainda não inclui o que veio depois de junho. Para o 3º trimestre há duas estimativas, feitas com a pesquisa do INDEC:{' '}
        <a href={fromReport} target="_blank" rel="noreferrer">{num(from, 1)}% em 2025</a>, do governo, e{' '}
        <a href={toReport} target="_blank" rel="noreferrer">cerca de {num(to)}% em 2026</a>, do Cedlas, centro de estudos da Universidade de La Plata. A UCA também mostra alta.
      </p>
      <p className="explain">
        Nenhum desses números é a taxa oficial, e o de 2026 é preliminar. O INDEC publica a taxa do 2º semestre em 31 de março de 2027, e o veredito será revisto.
      </p>
    </details>
  )
}

function InformalDebate() {
  const { formal, informal } = INFORMAL_DEBATE
  return (
    <>
      <p className="explain">
        Um motivo para cautela com o tamanho: em 2024 e 2025, a pesquisa <a href={POVERTY_DOUBT.report} target="_blank" rel="noreferrer">passou a captar melhor a renda</a>. Parte da alta pode ser só isso.
      </p>
      <p className="explain">
        Do outro lado, o economista Martín González-Rozada, da Universidade Di Tella, analisou a pesquisa e <a href={INFORMAL_DEBATE.real} target="_blank" rel="noreferrer">concluiu que a alta foi real</a>.
      </p>
      <p className="explain">
        Mesmo assim, o informal ganha cerca de {num((informal / formal) * 100)}% do que ganha o formal: <a href={INFORMAL_DEBATE.income} target="_blank" rel="noreferrer">{num(informal / 1000)} mil contra {num(formal / 1000)} mil pesos por mês</a>, no 2º trimestre de 2026.
      </p>
    </>
  )
}

function WhyDoubt({ ref }: { ref: Ref<HTMLDetailsElement> }) {
  return (
    <details className="row why-doubt" ref={ref}>
      <summary><h3>Por que o tamanho da queda é discutido?</h3></summary>
      <p className="explain">
        Em 2024 e 2025, a pesquisa do INDEC passou a captar melhor a renda das famílias, e isso sozinho já reduz a pobreza medida. Em{' '}
        <a href={POVERTY_DOUBT.report} target="_blank" rel="noreferrer">um exercício da UCA</a> que desconta esse efeito, a queda entre o 2º trimestre de 2023 e
        o de 2026 passa de {num(POVERTY_DOUBT.official, 1)} para {num(POVERTY_DOUBT.adjusted, 1)} pontos.
      </p>
      <p className="explain">
        No ajuste completo, o estudo também atualiza a lista de gastos básicos usada para definir quem é pobre. Aí{' '}
        <a href={`${POVERTY_DOUBT.report}#page=${POVERTY_DOUBT.full.page}`} target="_blank" rel="noreferrer">a melhora praticamente desaparece (página {POVERTY_DOUBT.full.page})</a>:
        dependendo da lista, a pobreza cai só {num(POVERTY_DOUBT.full.fall, 1)} ponto ou sobe {num(POVERTY_DOUBT.full.rise, 1)} ponto. Os autores dizem que o
        exercício não substitui a medição oficial.
      </p>
      <p className="explain">
        Há quem discorde: para o economista Martín González-Rozada, da Universidade Di Tella, a ideia de que a pesquisa passou a captar melhor a renda é
        possível, mas <a href={INFORMAL_DEBATE.real} target="_blank" rel="noreferrer">não tem apoio nos dados</a>.
      </p>
    </details>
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
  const bars = [c.from, c.to]
  const low = Math.min(0, ...bars.map((b) => b[1]))
  const span = Math.max(0, ...bars.map((b) => b[1])) - low
  return (
    <dl className="bars">
      {bars.map((b, i) => (
        <div key={b[0]}>
          <dt>{measure.yearly ? b[0].slice(0, 4) : day(b[0], f)}</dt>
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
  const from = startPoint(ipc, 'antes')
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
  const riskFrom = startPoint(risk, 'antes')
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
          <p>As médias escondem pessoas. Um grupo grande ficou de fora porque os dados pedem cuidado: os <b>aposentados</b>. A série da aposentadoria mínima não inclui os bônus pagos à parte. Sem eles, a comparação enganaria.</p>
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
        {SHOW_PANEL && <p><a href={`${import.meta.env.BASE_URL}painel/`}>Explorar todos os gráficos</a></p>}
      </div>
      <footer className="wrap">
        <p>
          Fontes: INDEC, BCRA e Ministério da Economia da Argentina (parte via datos.gob.ar), ArgentinaDatos e Observatório da Dívida Social da UCA.
          Os dados podem ser revisados pelas fontes. Última coleta: {dateTime(checkedAt)}.
        </p>
        <p>
          Na tela “Mas tem um truque...”, vale qualquer data desde o último dado antes de Milei até seis meses antes do dado mais recente. O desemprego só é comparado com o
          mesmo trimestre de outro ano, porque varia com a época do ano.
        </p>
      </footer>
    </section>
  )
}
