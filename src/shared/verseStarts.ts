// Where each verse starts in a chapter's audio: the rules shared by the build scripts, the main process and the window.
import type { TimingTable } from './audioTimings'

/** "Play from verse N" starts this long before the verse's first word, so the word is not clipped. */
export const VERSE_LEAD = 0.15
/** "Verse N starts here" sets the start this much before where the audio is: the time it takes to react. */
export const REACTION = 0.3
/** One press of "Start ½ second earlier" or "later". */
export const NUDGE = 0.5
/** The file of verse starts that `npm run own-verse-times` writes beside the user's recordings. */
export const OWN_VERSE_FILE = 'Bible Display verse times.json'

/** resources/audio/librivox-verses.json: one start per verse, seconds from the start of the chapter's audio. */
export interface LibrivoxVerses {
  source: string
  chapters: Record<string, number[]>
}

/** One recording in the own verse-times file. A recording with another size or fingerprint is not the one measured. */
export interface OwnVerseEntry {
  size: number
  /** A checksum of the recording's size and its first and last 64 KB (src/main/audio/fingerprint.ts): the same for
   * every copy of the recording, so one verse-times file serves every teacher who has the same recordings. */
  fingerprint: string
  verses: number[]
}

export interface OwnVerseTimes {
  version: 2
  /** By file name. */
  files: Record<string, OwnVerseEntry>
}

/** The user's corrected starts for one recording of a chapter, by verse number. */
export type VerseFixes = Record<number, number>

/** What a chapter's audio carries about its verses. */
export interface VerseTimed {
  /** Seconds into the chapter where each verse starts, corrections applied; null when unknown. */
  verseStarts: number[] | null
  /** Names this recording of the chapter for the user's corrections; null when it has no verse starts. */
  fixKey: string | null
  /** Verses whose start the user corrected. */
  fixedVerses: number[]
}

export const roundTime = (t: number): number => Math.round(t * 100) / 100

/** Where "Play from verse N" goes: just before the verse's start, never before 0. */
export const playFromTime = (starts: number[], verse: number): number => Math.max(0, starts[verse - 1] - VERSE_LEAD)

/** The verse being read `t` seconds into the chapter (from the moment Play from verse starts it), or null before the first. */
export function verseAt(starts: number[], t: number): number | null {
  // A player may land a hair before the time it was sent to.
  const at = t + VERSE_LEAD + 0.01
  let verse = 0
  while (verse < starts.length && starts[verse] <= at) verse++
  return verse > 0 ? verse : null
}

/** Why `t` cannot be saved as the start of `verse`, or null when it can: it must stay between its neighbours. */
export function checkVerseFix(starts: number[], verse: number, t: number): string | null {
  if (!Number.isInteger(verse) || verse < 1 || verse > starts.length || !Number.isFinite(t)) return 'There is no such verse.'
  if (t < 0) return `Verse ${verse} cannot start before the chapter does.`
  if (verse > 1 && t <= starts[verse - 2]) return `Verse ${verse} must start after verse ${verse - 1}.`
  if (verse < starts.length && t >= starts[verse]) return `Verse ${verse} must start before verse ${verse + 1}.`
  return null
}

/**
 * The automatic starts with all the corrections put in together. A correction that does not fit its final neighbours
 * (the neighbour's correction if that is kept, else its automatic start) is left out, and the rest are checked again.
 * Two corrections that conflict with each other are both left out.
 */
export function applyVerseFixes(auto: number[], fixes: VerseFixes): { starts: number[]; fixed: number[] } {
  const kept = new Map<number, number>()
  for (const [key, t] of Object.entries(fixes)) {
    const verse = Number(key)
    if (Number.isInteger(verse) && verse >= 1 && verse <= auto.length && typeof t === 'number' && Number.isFinite(t) && t >= 0) kept.set(verse, t)
  }
  const at = (verse: number): number => kept.get(verse) ?? auto[verse - 1]
  let changed = true
  while (changed) {
    changed = false
    const drop: number[] = []
    for (const [verse, t] of kept) {
      if ((verse > 1 && t <= at(verse - 1)) || (verse < auto.length && t >= at(verse + 1))) drop.push(verse)
    }
    for (const verse of drop) {
      kept.delete(verse)
      changed = true
    }
  }
  const fixed = [...kept.keys()].sort((x, y) => x - y)
  return { starts: auto.map((t, i) => kept.get(i + 1) ?? t), fixed }
}

/** What is wrong with a chapter's list of starts, or null: one per verse, rising, from 0 and before `length`. */
export function checkVerseList(starts: unknown, verseCount: number, length?: number): string | null {
  if (!Array.isArray(starts) || !starts.every(t => typeof t === 'number' && Number.isFinite(t))) return 'not a list of times'
  if (starts.length !== verseCount) return `${starts.length} starts for ${verseCount} verses`
  if (starts[0] < 0) return 'verse 1 starts before the chapter'
  for (let i = 1; i < starts.length; i++) if (starts[i] <= starts[i - 1]) return `verse ${i + 1} does not start after verse ${i}`
  if (length !== undefined && starts[starts.length - 1] >= length) return `verse ${starts.length} starts after the chapter ends`
  return null
}

/** The chapter's audio with the user's corrections for its recording applied. */
export function withVerseFixes<T extends VerseTimed>(audio: T | null, fixesFor: (fixKey: string) => Partial<VerseFixes>): T | null {
  if (!audio || !audio.verseStarts || !audio.fixKey) return audio
  const { starts, fixed } = applyVerseFixes(audio.verseStarts, fixesFor(audio.fixKey) as VerseFixes)
  return { ...audio, verseStarts: starts, fixedVerses: fixed }
}

export const librivoxFixKey = (chapterKey: string): string => `librivox|${chapterKey}`
/** A replaced recording (another size) does not take the corrections made for the old one. */
export const ownFixKey = (fileName: string, size: number): string => `own|${fileName}|${size}`

const isEntry = (e: unknown): e is OwnVerseEntry => {
  const x = e as OwnVerseEntry | null
  return (
    typeof x === 'object' && x !== null &&
    Number.isInteger(x.size) && x.size >= 0 &&
    typeof x.fingerprint === 'string' && x.fingerprint !== '' &&
    Array.isArray(x.verses) && x.verses.length > 0 &&
    checkVerseList(x.verses, x.verses.length) === null
  )
}

/** The own verse-times file; entries that are not right are left out. Null when it is damaged or of another version. */
export function parseOwnVerseTimes(text: string): OwnVerseTimes | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  const r = raw as { version?: unknown; files?: unknown } | null
  if (typeof r !== 'object' || r === null || r.version !== 2 || typeof r.files !== 'object' || r.files === null) return null
  const files: Record<string, OwnVerseEntry> = {}
  for (const [name, e] of Object.entries(r.files as Record<string, unknown>)) if (isEntry(e)) files[name] = e
  return { version: 2, files }
}

/** The entry was made for this recording, or a copy of it: same size and fingerprint. */
export const entryFits = (e: OwnVerseEntry | undefined, size: number, fingerprint: string): boolean =>
  e !== undefined && e.size === size && e.fingerprint === fingerprint

/** Problems with the LibriVox verse starts; [] when every timed chapter has one rising start per verse inside its audio. */
export function checkLibrivoxVerses(verses: LibrivoxVerses, timings: TimingTable, verseCount: (key: string) => number): string[] {
  const problems: string[] = []
  if (verses.source !== timings.source) problems.push(`made for ${verses.source}, but the timings are for ${timings.source}`)
  for (const [key, parts] of Object.entries(timings.chapters)) {
    const starts = verses.chapters[key]
    if (!starts) {
      problems.push(`${key}: no verse starts`)
      continue
    }
    const bad = checkVerseList(starts, verseCount(key), parts.reduce((n, p) => n + p.end - p.start, 0))
    if (bad) problems.push(`${key}: ${bad}`)
  }
  for (const key of Object.keys(verses.chapters)) {
    if (!(key in timings.chapters)) problems.push(`${key}: verse starts for a chapter with no timing`)
  }
  return problems
}
