import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCommentary } from './lib/commentary/buildCommentary'

const SOURCE = join(process.cwd(), 'data', 'source', 'commentaries')
const DB = join(process.cwd(), 'resources', 'bible.db')
const DOWNLOADS = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/'
const MODULES = [
  { work: 'jfb', file: 'JFB.zip', emptyVersesJoinNote: false },
  { work: 'mhc', file: 'MHCC.zip', emptyVersesJoinNote: true },
] as const

for (const path of [DB, ...MODULES.map(m => join(SOURCE, m.file))]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path !== DB) console.error(`Download ${DOWNLOADS}JFB.zip and ${DOWNLOADS}MHCC.zip into data/source/commentaries/`)
    process.exit(1)
  }
}

try {
  const reports = buildCommentary(
    DB,
    MODULES.map(m => ({ work: m.work, zip: readFileSync(join(SOURCE, m.file)), emptyVersesJoinNote: m.emptyVersesJoinNote })),
  )
  for (const r of reports) console.log(`${r.work}: ${r.notes} notes covering ${r.versesCovered} verses.`)
  console.log(`Wrote the commentary to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
