// Run before building an installer: the LibriVox list, the chapter timing table and the verse starts must pass their checks.
import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSpeechPackInfo } from '../src/main/audio/speechPack'
import { parseChapterKey } from '../src/shared/audio'
import { checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../src/shared/audioTimings'
import { checkLibrivoxVerses, type LibrivoxVerses } from '../src/shared/verseStarts'

function read<T>(path: string, fix: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    console.error(`Cannot read ${path}. Run: ${fix}`)
    process.exit(1)
  }
}

const list = read<LibrivoxList>('resources/audio/librivox-files.json', 'npm run import-librivox-list')
const timings = read<TimingTable>('resources/audio/librivox-timings.json', 'npm run import-audio-timings')
const verses = read<LibrivoxVerses>('resources/audio/librivox-verses.json', 'npm run import-verse-times')
const db = new Database('resources/bible.db', { readonly: true })
const count = db.prepare('SELECT count(*) AS n FROM verses WHERE book_id = ? AND chapter = ?')
const verseCount = (key: string) => {
  const ref = parseChapterKey(key)
  return ref ? (count.get(ref.bookId, ref.chapter) as { n: number }).n : 0
}
const problems = [...checkLibrivoxList(list), ...checkTimings(timings, list), ...checkLibrivoxVerses(verses, timings, verseCount)]
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
if (!loadSpeechPackInfo(join('resources', 'audio'))) {
  console.warn('Note: no speech pack is set up (resources/audio/speech-pack.json is empty), so "Find verse times" will not be offered.')
}
console.log(
  `Audio timings are good: ${Object.keys(timings.chapters).length} chapters in ${list.files.length} files, ` +
    `with verse starts for every chapter.`,
)
