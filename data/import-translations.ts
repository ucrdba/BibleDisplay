// Builds resources/translations/*.db from the USFM files in data/source/translations (see TRANSLATIONS-SOURCES.txt).
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { usfmBookId } from './lib/strongs/usfm'
import { lineUp, writeTranslation } from './lib/translations/buildTranslation'
import { kjvVerses } from './lib/translations/kjvVerses'
import { SOURCES } from './lib/translations/sources'
import { parseVerses, type UsfmVerse } from './lib/translations/usfm'

const FROM = join(process.cwd(), 'data', 'source', 'translations')
const TO = join(process.cwd(), 'resources', 'translations')
const fail = (lines: string[]) => {
  for (const l of lines.slice(0, 40)) console.error(l)
  process.exit(1)
}

const kjv = kjvVerses(join(process.cwd(), 'resources', 'bible.db'))
mkdirSync(TO, { recursive: true })
for (const source of SOURCES) {
  const dir = join(FROM, source.folder)
  if (!existsSync(dir)) fail([`Not found: ${dir}`])
  const books = new Map<number, UsfmVerse[]>()
  for (const file of readdirSync(dir).filter(f => f.endsWith('.usfm'))) {
    const book = usfmBookId(file)
    if (book !== null) books.set(book, parseVerses(readFileSync(join(dir, file), 'utf8')))
  }
  if (books.size !== 66) fail([`Expected 66 books in ${dir}, found ${books.size}`])
  const { verses, problems } = lineUp(source, books, kjv)
  if (problems.length > 0) fail(problems)
  const path = join(TO, `${source.id}.db`)
  // Written beside it first, so a failure leaves the old file as it was.
  rmSync(`${path}.new`, { force: true })
  writeTranslation(source, verses, `${path}.new`)
  renameSync(`${path}.new`, path)
  console.log(`${source.name}: ${verses.length} verses, ${verses.filter(v => v.redLetter.length > 0).length} with words of Jesus`)
}
