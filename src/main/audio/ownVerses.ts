import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fingerprint } from './fingerprint'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes, type OwnVerseEntry } from '../../shared/verseStarts'

export interface OwnVerses {
  starts: number[]
  /** The recording's size, part of the key its corrections are saved under. */
  size: number
}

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

async function entriesIn(path: string | undefined): Promise<Record<string, OwnVerseEntry>> {
  if (!path) return {}
  try {
    return parseOwnVerseTimes(await readFile(path, 'utf8'))?.files ?? {}
  } catch {
    return {}
  }
}

/**
 * The verse starts by chapter key, for the recordings they were made for (same size and fingerprint, so a copy of the
 * recording on another computer fits too), from the folder's verse-times file and then the settings-folder file kept
 * for a folder that cannot be written to. `files`: chapter key → file name, from the folder's scan. Chapters with no
 * fitting entry play as before, from their start.
 */
export async function readOwnVerses(folder: string, files: Map<string, string>, fallbackFile?: string): Promise<Map<string, OwnVerses>> {
  const out = new Map<string, OwnVerses>()
  const sources = [await entriesIn(join(folder, OWN_VERSE_FILE)), await entriesIn(fallbackFile)]
  for (const [key, name] of files) {
    const candidates = sources.map(s => s[name]).filter((e): e is OwnVerseEntry => e !== undefined)
    if (candidates.length === 0) continue
    try {
      const path = join(folder, name)
      const s = await stat(path)
      if (!candidates.some(e => e.size === s.size)) continue
      const print = await knownPrint(path, s.size, s.mtimeMs)
      const fit = candidates.find(e => entryFits(e, s.size, print))
      if (fit) out.set(key, { starts: fit.verses, size: s.size })
    } catch {
      // Gone since the folder was scanned.
    }
  }
  return out
}
