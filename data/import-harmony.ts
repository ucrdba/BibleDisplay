import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildHarmony, checkHarmony, readTitles } from './lib/harmony/buildHarmony'
import { readVerseCounts } from './lib/harmony/verseCounts'

const SOURCE = join(process.cwd(), 'data', 'source', 'harmony', 'pg36264.txt')
const DOWNLOAD = 'https://www.gutenberg.org/cache/epub/36264/pg36264.txt'
const TITLES = join(process.cwd(), 'data', 'harmony', 'titles.txt')
const OUT = join(process.cwd(), 'src', 'shared', 'harmony.json')

if (!existsSync(SOURCE)) {
  console.error(`Not found: ${SOURCE}\nDownload ${DOWNLOAD} into data/source/harmony/`)
  process.exit(1)
}
try {
  const counts = readVerseCounts(join(process.cwd(), 'resources', 'bible.db'))
  const periods = buildHarmony(readFileSync(SOURCE, 'utf8'), readTitles(readFileSync(TITLES, 'utf8')), counts)
  const problems = checkHarmony(periods, counts)
  if (problems.length > 0) throw new Error(problems.join('\n'))
  // One entry to a line, so a change of title is one changed line.
  const text = periods.map(p => `  {"title":${JSON.stringify(p.title)},"entries":[\n${p.entries.map(e => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]}`).join(',\n')
  writeFileSync(OUT, `[\n${text}\n]\n`)
  console.log(`Wrote ${periods.flatMap(p => p.entries).length} entries to ${OUT}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
