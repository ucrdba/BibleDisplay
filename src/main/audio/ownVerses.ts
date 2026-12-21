import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fingerprint } from './fingerprint'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes } from '../../shared/verseStarts'

export interface OwnVerses {
  starts: number[]
  /** The recording's size, part of the key its corrections are saved under. */
  size: number
}

/**
 * The verse starts in the folder's verse-times file, by chapter key, for the recordings they were made for (same size
 * and fingerprint, so a copy of the recording on another computer fits too). `files`: chapter key → file name, from the folder's scan. Nothing when the file is missing or
 * damaged: those chapters play as before, from their start.
 */
const prints = new Map<string, string>()

/** The recording's fingerprint, read once and remembered while the file keeps its size and modified time. */
async function knownPrint(path: string, size: number, modified: number): Promise<string> {
  const key = `${path}|${size}|${modified}`
  let p = prints.get(key)
  if (p === undefined) {
    p = await fingerprint(path)
    prints.set(key, p)
  }
  return p
}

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
      const path = join(folder, name)
      const s = await stat(path)
      if (entry.size !== s.size) continue
      if (entryFits(entry, s.size, await knownPrint(path, s.size, s.mtimeMs))) out.set(key, { starts: entry.verses, size: s.size })
    } catch {
      // Gone since the folder was scanned.
    }
  }
  return out
}
