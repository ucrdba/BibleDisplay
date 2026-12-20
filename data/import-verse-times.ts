// Builds resources/audio/librivox-verses.json: where each verse starts in each LibriVox chapter, from the Whisper
// transcripts that `npm run import-audio-timings` made (data/source/audio/words) and the verse texts in resources/bible.db.
import Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseChapterKey } from '../src/shared/audio'
import type { TimingTable } from '../src/shared/audioTimings'
import { checkLibrivoxVerses, type LibrivoxVerses } from '../src/shared/verseStarts'
import { alignVerses, chapterWords } from './lib/audio/alignVerses'
import type { Transcript } from './lib/audio/findChapters'

const WORDS = join('data', 'source', 'audio', 'words')
const OUT = join('resources', 'audio', 'librivox-verses.json')

const timings = JSON.parse(readFileSync(join('resources', 'audio', 'librivox-timings.json'), 'utf8')) as TimingTable
const db = new Database(join('resources', 'bible.db'), { readonly: true })
const verseTexts = db.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? ORDER BY verse')

const transcripts = new Map<string, Transcript>()
function transcript(file: string): Transcript {
  const path = join(WORDS, file.replace(/\.mp3$/, '.json'))
  if (!existsSync(path)) {
    console.error(`No transcript for ${file} (${path}). Run: npm run import-audio-timings`)
    process.exit(1)
  }
  if (!transcripts.has(file)) transcripts.set(file, JSON.parse(readFileSync(path, 'utf8')) as Transcript)
  return transcripts.get(file)!
}

const texts = (key: string): string[] => {
  const ref = parseChapterKey(key)
  if (!ref) throw new Error(`Not a chapter: ${key}`)
  return (verseTexts.all(ref.bookId, ref.chapter) as { text: string }[]).map(r => r.text)
}

const chapters: Record<string, number[]> = {}
let heard = 0
let total = 0
for (const [key, parts] of Object.entries(timings.chapters)) {
  const verses = texts(key)
  const { words, length } = chapterWords(parts, parts.map(p => transcript(p.file).words))
  const r = alignVerses(words, verses, 0, length)
  chapters[key] = r.starts
  heard += r.heard
  total += verses.length
}

const table: LibrivoxVerses = { source: timings.source, chapters }
const problems = checkLibrivoxVerses(table, timings, key => texts(key).length)
if (problems.length > 0) {
  console.error(`${problems.length} problems:\n${problems.join('\n')}`)
  process.exit(1)
}
// One chapter per line, so a later change shows clearly in a diff.
const lines = Object.entries(chapters).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
writeFileSync(OUT, `{\n "source": ${JSON.stringify(table.source)},\n "chapters": {\n${lines.join(',\n')}\n }\n}\n`)
console.log(
  `Wrote verse starts for ${lines.length} chapters to ${OUT}: ${heard} of ${total} verses heard ` +
    `(${((100 * heard) / total).toFixed(1)}%), the rest placed between them.`,
)
