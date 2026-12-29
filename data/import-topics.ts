import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { buildTopics } from './lib/topics/buildTopics'

const SOURCE = join(process.cwd(), 'data', 'source', 'topics')
const BIBLE = join(process.cwd(), 'resources', 'bible.db')
const OUT = join(process.cwd(), 'resources', 'topics.db')
const DOWNLOADS = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/'
const MODULES = ['Nave.zip', 'Torrey.zip'] as const

for (const path of [BIBLE, ...MODULES.map(m => join(SOURCE, m))]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path !== BIBLE) console.error(`Download ${MODULES.map(m => DOWNLOADS + m).join(', ')} into data/source/topics/`)
    process.exit(1)
  }
}

try {
  const [nave, torrey] = MODULES.map(m => readFileSync(join(SOURCE, m)))
  for (const r of buildTopics(BIBLE, OUT, { nave, torrey })) {
    console.log(`${r.work}: ${r.subjects} subjects, ${r.points} points, ${r.references} references; left as plain text: ${r.badReferences.length}`)
    for (const b of r.badReferences) console.log(`  ${b}`)
  }
  console.log(`Wrote ${OUT} (${statSync(OUT).size} bytes)`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
