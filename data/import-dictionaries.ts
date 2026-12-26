import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDictionary } from './lib/dictionary/buildDictionary'

const SOURCE = join(process.cwd(), 'data', 'source', 'dictionaries')
const DB = join(process.cwd(), 'resources', 'bible.db')
const DOWNLOADS = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/'
const MODULES = ['Easton.zip', 'Smith.zip', 'Hitchcock.zip'] as const

for (const path of [DB, ...MODULES.map(m => join(SOURCE, m))]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path !== DB) console.error(`Download ${MODULES.map(m => DOWNLOADS + m).join(', ')} into data/source/dictionaries/`)
    process.exit(1)
  }
}

try {
  const [easton, smith, hitchcock] = MODULES.map(m => readFileSync(join(SOURCE, m)))
  for (const r of buildDictionary(DB, { easton, smith, hitchcock })) {
    console.log(`${r.work}: ${r.articles} articles; ${r.badReferences.length} references left as plain text.`)
  }
  console.log(`Wrote the dictionaries to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
