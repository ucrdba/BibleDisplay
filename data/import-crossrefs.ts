import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCrossRefs } from './lib/crossrefs/buildCrossRefs'

const SOURCE = join(process.cwd(), 'data', 'source', 'crossrefs', 'cross_references.txt')
const DB = join(process.cwd(), 'resources', 'bible.db')

for (const path of [SOURCE, DB]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path === SOURCE) console.error('Download https://a.openbible.info/data/cross-references.zip and unpack it into data/source/crossrefs/')
    process.exit(1)
  }
}

try {
  const r = buildCrossRefs(DB, readFileSync(SOURCE, 'utf8'))
  console.log(`Read ${r.read} references; kept ${r.kept}.`)
  console.log(
    `Left out: ${r.noVotes} with no positive votes, ${r.notInKjv} with a verse the KJV lacks, ${r.crossBook} running into another book, ` +
      `${r.selfRefs} pointing to their own verse, ${r.duplicates} duplicates, ${r.unreadable} unreadable.`,
  )
  console.log(`Wrote cross-references to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
