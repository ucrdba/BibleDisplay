// Finds where each verse starts in a folder of chapter recordings (one MP3 per chapter) and writes the times to
// "Bible Display verse times.json" in that folder, beside the recordings. The app reads that file.
// Usage: npm run own-verse-times -- "C:\path\to\recordings"
// Needs the Python environment in data/source/audio/.venv with faster-whisper. Starts are moved to the pauses between
// verses (placeAtPauses). Stop it any time; run it again and it carries on, skipping recordings already done (same
// name, size and fingerprint). The file can be given to anyone with the same recordings: the app matches each
// recording by its size and fingerprint, not its date.
import Database from 'better-sqlite3'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseChapterKey, scanRecordings } from '../src/shared/audio'
import { fingerprintSync } from '../src/main/audio/fingerprint'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes, type OwnVerseTimes } from '../src/shared/verseStarts'
import { alignVerses, placeAtPauses } from './lib/audio/alignVerses'
import type { Transcript } from './lib/audio/findChapters'

const PY = join('data', 'source', 'audio', '.venv', 'Scripts', 'python.exe')
const folder = process.argv[2]
if (!folder || !existsSync(folder)) {
  console.error('Usage: npm run own-verse-times -- "C:\\path\\to\\recordings"')
  process.exit(1)
}
if (!existsSync(PY)) {
  console.error(
    'Whisper is not set up. Run once:\n' +
      '  py -3.11 -m venv data\\source\\audio\\.venv\n' +
      '  data\\source\\audio\\.venv\\Scripts\\pip install faster-whisper',
  )
  process.exit(1)
}

const db = new Database(join('resources', 'bible.db'), { readonly: true })
const verseTexts = db.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? ORDER BY verse')
const outPath = join(folder, OWN_VERSE_FILE)
const data: OwnVerseTimes = (existsSync(outPath) && parseOwnVerseTimes(readFileSync(outPath, 'utf8'))) || { version: 2, files: {} }
const wait = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
/** Writes the file; a brief lock (antivirus, indexer, cloud sync) is waited out, and a lasting one only warned about: the next save writes everything. */
const save = () => {
  try {
    writeFileSync(`${outPath}.tmp`, JSON.stringify(data))
    for (let attempt = 1; ; attempt++) {
      try {
        renameSync(`${outPath}.tmp`, outPath)
        return
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw e
        wait(500)
      }
    }
  } catch (e) {
    console.error(`  Warning: could not save ${outPath}: ${(e as Error).message}; the next recording will save it again.`)
    try {
      rmSync(`${outPath}.tmp`, { force: true })
    } catch {
      // a leftover .tmp is harmless
    }
  }
}

const names = readdirSync(folder, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name)
const scan = scanRecordings(names)
const todo = [...scan.files].filter(([, name]) => {
  const path = join(folder, name)
  const s = statSync(path)
  return data.files[name]?.size !== s.size || !entryFits(data.files[name], s.size, fingerprintSync(path))
})
console.log(`${scan.files.size} chapter recordings; ${scan.files.size - todo.length} already done; ${todo.length} to do.`)

const work = mkdtempSync(join(tmpdir(), 'bible-display-verses-'))
const failed: string[] = []
try {
  todo.forEach(([key, name], i) => {
    const started = Date.now()
    console.log(`${i + 1}/${todo.length}: ${name}`)
    try {
      const path = join(folder, name)
      const s = statSync(path)
      const words = join(work, 'words.json')
      const run = spawnSync(PY, ['-I', join('data', 'audio', 'find-words.py'), path, words, 'small.en'], { stdio: 'inherit', timeout: 30 * 60 * 1000 })
      if (run.status !== 0 || !existsSync(words)) {
        console.error(`  Could not read ${name}${run.error ? `: ${run.error.message}` : ''}; going on with the next.`)
        failed.push(name)
        return
      }
      const t = JSON.parse(readFileSync(words, 'utf8')) as Transcript
      rmSync(words)
      const ref = parseChapterKey(key)!
      const verses = (verseTexts.all(ref.bookId, ref.chapter) as { text: string }[]).map(r => r.text)
      const r = alignVerses(t.words, verses, 0, t.duration)
      data.files[name] = { size: s.size, fingerprint: fingerprintSync(path), verses: placeAtPauses(r.starts, t.pauses ?? []) }
      save()
      console.log(`  ${r.heard} of ${verses.length} verses heard; ${Math.round((Date.now() - started) / 1000)} s`)
    } catch (e) {
      console.error(`  Could not do ${name}: ${(e as Error).message}; going on with the next.`)
      failed.push(name)
    }
  })
} finally {
  rmSync(work, { recursive: true, force: true })
}
if (failed.length > 0) console.error(`Could not read ${failed.length} recordings:\n  ${failed.join('\n  ')}`)
console.log(`Done. Verse times are in ${outPath}`)
