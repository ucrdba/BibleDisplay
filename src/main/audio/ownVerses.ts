import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes } from '../../shared/verseStarts'

export interface OwnVerses {
  starts: number[]
  /** The recording's size, part of the key its corrections are saved under. */
  size: number
}

/**
 * The verse starts in the folder's verse-times file, by chapter key, for the recordings they were made for (same size
 * and modified time). `files`: chapter key → file name, from the folder's scan. Nothing when the file is missing or
 * damaged: those chapters play as before, from their start.
 */
export async function readOwnVerses(folder: string, files: Map<string, string>): Promise<Map<string, OwnVerses>> {
  const out = new Map<string, OwnVerses>()
  let text: string
  try {
    text = await readFile(join(folder, OWN_VERSE_FILE), 'utf8')
  } catch {
    return out
  }
  const data = parseOwnVerseTimes(text)
  if (!data) return out
  for (const [key, name] of files) {
    const entry = data.files[name]
    if (!entry) continue
    try {
      const s = await stat(join(folder, name))
      if (entryFits(entry, s.size, s.mtime.toISOString())) out.set(key, { starts: entry.verses, size: s.size })
    } catch {
      // Gone since the folder was scanned.
    }
  }
  return out
}
