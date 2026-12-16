// Builds resources/audio/librivox-timings.json: where each chapter starts in the LibriVox files.
// Needs the Python environment in data/source/audio/.venv with faster-whisper (see the message below).
import Database from 'better-sqlite3'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { downloadFiles } from '../src/main/audio/librivoxDownload'
import { parseChapterKey } from '../src/shared/audio'
import { allChapterKeys, checkTimings, TIMING_SOURCE, type LibrivoxList, type TimingPart, type TimingTable } from '../src/shared/audioTimings'
import { findChapterParts, type Transcript } from './lib/audio/findChapters'

const SRC = join('data', 'source', 'audio')
const WORDS = join(SRC, 'words')
const PY = join(SRC, '.venv', 'Scripts', 'python.exe')
const gb = (n: number) => `${(n / 1e9).toFixed(2)} GB`

async function main() {
  const list = JSON.parse(readFileSync('resources/audio/librivox-files.json', 'utf8')) as LibrivoxList

  if (!existsSync(PY)) {
    console.error(
      'Whisper is not set up. Run once:\n' +
        '  py -3.11 -m venv data\\source\\audio\\.venv\n' +
        '  data\\source\\audio\\.venv\\Scripts\\pip install faster-whisper',
    )
    process.exit(1)
  }
  console.log('Downloading any missing LibriVox files…')
  const got = await downloadFiles({
    baseUrl: `https://archive.org/download/${list.item}`,
    folder: SRC,
    files: list.files,
    userAgent: 'audio-import-script/1.0',
    progressEveryMs: 2000,
    onProgress: p => console.log(`  ${p.filesDone}/${p.filesTotal} files, ${gb(p.bytesDone)} of ${gb(p.bytesTotal)}`),
  })
  if (got.kind !== 'done') {
    const why = got.kind === 'error' ? got.message : got.kind === 'no-space' ? `Not enough disk space: need ${gb(got.needed)}` : 'Cancelled'
    console.error(why)
    process.exit(1)
  }

  mkdirSync(WORDS, { recursive: true })
  const wordsOf = (name: string) => join(WORDS, name.replace(/\.mp3$/, '.json'))
  for (const [i, f] of list.files.entries()) {
    if (existsSync(wordsOf(f.name))) continue
    console.log(`Transcribing ${i + 1}/${list.files.length}: ${f.name} (${f.title})`)
    const run = spawnSync(PY, ['-I', join('data', 'audio', 'transcribe.py'), join(SRC, f.name), wordsOf(f.name)], { stdio: 'inherit' })
    if (run.status !== 0) {
      console.error(`Whisper failed on ${f.name}${run.error ? `: ${run.error.message}` : ''}`)
      process.exit(1)
    }
  }

  // A chapter whose heading Whisper left out is found by its opening words: its first two verses.
  const db = new Database(join('resources', 'bible.db'), { readonly: true })
  const firstVerses = db.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? AND verse <= 2 ORDER BY verse')
  const opening = (key: string) => {
    const ref = parseChapterKey(key)
    return ref ? (firstVerses.all(ref.bookId, ref.chapter) as { text: string }[]).map(v => v.text).join(' ') : undefined
  }

  const chapters: Record<string, TimingPart[]> = {}
  const problems: string[] = []
  list.files.forEach((f, i) => {
    const continued = i > 0 && list.files[i - 1].chapters.at(-1) === f.chapters[0]
    const t = JSON.parse(readFileSync(wordsOf(f.name), 'utf8')) as Transcript
    const found = findChapterParts(t, f, continued, opening)
    problems.push(...found.problems)
    for (const [key, part] of Object.entries(found.parts)) (chapters[key] ??= []).push(part)
  })

  const fixes = JSON.parse(readFileSync(join('data', 'audio', 'timing-fixes.json'), 'utf8')) as Record<string, TimingPart[]>
  for (const [key, parts] of Object.entries(fixes)) chapters[key] = parts
  const open = problems.filter(p => !(p.split(':')[0] in fixes))

  const table: TimingTable = {
    source: TIMING_SOURCE,
    chapters: Object.fromEntries(allChapterKeys().filter(k => chapters[k]).map(k => [k, chapters[k]])),
  }
  const all = [...open, ...checkTimings(table, list)]
  if (all.length > 0) {
    console.error(`${all.length} problems (fix them in data/audio/timing-fixes.json):\n${all.join('\n')}`)
    process.exit(1)
  }
  writeFileSync('resources/audio/librivox-timings.json', JSON.stringify(table, null, 1) + '\n')
  console.log(`Wrote timings for ${Object.keys(table.chapters).length} chapters.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
