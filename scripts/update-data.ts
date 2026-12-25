import { mkdir, readFile, writeFile } from 'node:fs/promises'
import type { Manifest, ManifestEntry, SeriesFile, SeriesMeta } from '../src/types.ts'
import { catalog, type Definition } from './catalog.ts'
import { assertPlausible } from './transform.ts'

const dir = new URL('../public/data/', import.meta.url)
const now = new Date().toISOString()

async function readJson<T>(name: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(new URL(name, dir), 'utf8')) as T
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw err
  }
}

/** Um ponto por linha, para que o diff diário no Git mostre só o que mudou. */
function serialize({ points, ...meta }: SeriesFile): string {
  const head = JSON.stringify(meta, null, 2).slice(0, -2)
  return `${head},\n  "points": [\n${points.map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]\n}\n`
}

const round = (v: number) => Number(v.toFixed(4))

async function update({ load, unitFor, ...meta }: Definition, before?: ManifestEntry): Promise<ManifestEntry | undefined> {
  const name = `${meta.id}.json`
  const previous = await readJson<SeriesFile>(name)
  try {
    const points = (await load()).map(([d, v]): [string, number] => [d, round(v)])
    assertPlausible(points, previous?.points)
    const full: SeriesMeta = { ...meta, unit: unitFor?.(points) ?? meta.unit }
    await writeFile(new URL(name, dir), serialize({ ...full, points }))
    const [lastDate, lastValue] = points.at(-1)!
    console.log(`ok    ${meta.id.padEnd(22)} ${String(points.length).padStart(5)} pontos  ${lastDate}  ${lastValue}`)
    return { ...full, lastDate, lastValue, fetchedAt: now }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    console.error(`FALHA ${meta.id.padEnd(22)} ${error}`)
    return before && previous ? { ...before, error } : undefined
  }
}

await mkdir(dir, { recursive: true })
const old = await readJson<Manifest>('index.json')
const entries = await Promise.all(catalog.map((d) => update(d, old?.series.find((s) => s.id === d.id))))
const series = entries.filter((e) => e !== undefined)
const manifest: Manifest = { checkedAt: now, series }
await writeFile(new URL('index.json', dir), JSON.stringify(manifest, null, 2) + '\n')

const failures = catalog.length - series.filter((s) => !s.error).length
console.log(`${catalog.length - failures} de ${catalog.length} séries atualizadas`)
// O workflow grava o que deu certo e só depois sinaliza a falha.
if (failures) process.exitCode = 1
