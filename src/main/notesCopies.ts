import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOTES_HEADER, notesFileText, type VerseNote } from '../shared/notes'

const KEPT = 10
const COPY = /^Bible Display notes \d{4}-\d{2}-\d{2}\.txt$/

/** The day on the clock on the wall, YYYY-MM-DD. */
export const localDay = (d: Date): string =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')

export const copyName = (day: string): string => `${NOTES_HEADER} ${day}.txt`

/** Writes beside the file first, so the file itself is never half written. */
export function writeWhole(path: string, text: string): void {
  const part = `${path}.part`
  try {
    writeFileSync(part, text, 'utf8')
    renameSync(part, path)
  } catch (e) {
    rmSync(part, { force: true })
    throw e
  }
}

/** The day's copy of the notes, once a day. With no notes it does nothing, so an emptied settings file never pushes out good copies. */
export function writeDailyCopy(dir: string, notes: VerseNote[], day: string): void {
  if (notes.length === 0) return
  const path = join(dir, copyName(day))
  if (existsSync(path)) return
  mkdirSync(dir, { recursive: true })
  writeWhole(path, notesFileText(notes))
  const copies = readdirSync(dir).filter(f => COPY.test(f)).sort()
  for (const old of copies.slice(0, -KEPT)) rmSync(join(dir, old), { force: true })
}
