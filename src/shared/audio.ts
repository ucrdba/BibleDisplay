import { BOOKS, bookById } from './books'
import type { ChapterRef } from './chapters'
import type { Book } from './types'
import type { VerseTimed } from './verseStarts'

export type AudioSource = 'own' | 'librivox'

export const AUDIO_SPEEDS = [0.75, 1, 1.25, 1.5] as const
export type AudioSpeed = (typeof AUDIO_SPEEDS)[number]

export const DEFAULT_OWN_NAME = 'My recordings'
export const TOTAL_CHAPTERS = 1189
/**
 * Chapters the LibriVox reading leaves out: in the recording, Exodus 21 runs to the end of its file and the next
 * starts at 23, and 2 Chronicles goes from 3 to 5 and from 7 to 9, and Job from 13 to 15.
 */
export const NOT_RECORDED = ['Exod 22', '2Chr 4', '2Chr 8', 'Job 14']
/** How many chapters the LibriVox reading has. */
export const LIBRIVOX_CHAPTERS = TOTAL_CHAPTERS - NOT_RECORDED.length
const NAME_MAX = 40
/** Percent. The least that is kept: silence is a mute, which is not saved. */
export const VOLUME_MIN = 5
export const VOLUME_STEP = 5

/** Audio choices kept between sessions. */
export interface AudioPrefs {
  preferred: AudioSource
  ownFolder: string | null
  /** Shown in the player bar for the user's own recordings, e.g. "Scourby". */
  ownName: string
  /** null: the default folder, Documents\Bible Display Audio. */
  librivoxFolder: string | null
  speed: AudioSpeed
  /** Percent of the recording's own loudness, VOLUME_MIN to 100. */
  volume: number
  autoContinue: boolean
}

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  preferred: 'librivox',
  ownFolder: null,
  ownName: DEFAULT_OWN_NAME,
  librivoxFolder: null,
  speed: 1,
  volume: 100,
  autoContinue: false,
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})
// Only a full path: C:\ or C:/, \\server\share, or /. A relative one could point anywhere.
const folder = (v: unknown) => (typeof v === 'string' && /^(?:[A-Za-z]:[\\/]|\\\\|\/)/.test(v) ? v : null)

export function normalizeAudioPrefs(raw: unknown): AudioPrefs {
  const r = obj(raw)
  const D = DEFAULT_AUDIO_PREFS
  const name = typeof r.ownName === 'string' ? r.ownName.trim().slice(0, NAME_MAX) : ''
  return {
    preferred: r.preferred === 'own' ? 'own' : 'librivox',
    ownFolder: folder(r.ownFolder),
    ownName: name || D.ownName,
    librivoxFolder: folder(r.librivoxFolder),
    speed: (AUDIO_SPEEDS as readonly unknown[]).includes(r.speed) ? (r.speed as AudioSpeed) : D.speed,
    volume: typeof r.volume === 'number' && Number.isFinite(r.volume) ? Math.min(100, Math.max(VOLUME_MIN, Math.round(r.volume))) : D.volume,
    autoContinue: typeof r.autoContinue === 'boolean' ? r.autoContinue : D.autoContinue,
  }
}

export const nextSpeed = (s: AudioSpeed): AudioSpeed => AUDIO_SPEEDS[(AUDIO_SPEEDS.indexOf(s) + 1) % AUDIO_SPEEDS.length]

export const chapterKey = (c: ChapterRef) => `${bookById(c.bookId).osis} ${c.chapter}`

export function parseChapterKey(key: string): ChapterRef | null {
  const m = /^(\S+) (\d+)$/.exec(key)
  const book = m ? BOOKS.find(b => b.osis === m[1]) : undefined
  if (!m || !book) return null
  const chapter = Number(m[2])
  return chapter >= 1 && chapter <= book.chapters ? { bookId: book.id, chapter } : null
}

const squash = (s: string) => s.toLowerCase().replace(/[\s._-]+/g, '')

// Spellings found in recordings that the reference parser does not need.
const EXTRA_NAMES: [string, string][] = [['phillipians', 'Phil']]

const BOOK_NAMES = new Map<string, Book>()
for (const b of BOOKS) for (const n of [b.name, b.abbrev3, b.osis, ...b.aliases]) BOOK_NAMES.set(squash(n), b)
for (const [n, osis] of EXTRA_NAMES) BOOK_NAMES.set(n, BOOKS.find(b => b.osis === osis)!)

/** A book by its full name, code or a known alias, ignoring case and spaces. */
export const findBook = (text: string): Book | null => BOOK_NAMES.get(squash(text)) ?? null

/** The chapter a recording's file name stands for, e.g. "Psalm 001.mp3" or "Jude.mp3"; null if none. */
export function matchChapterFile(name: string): ChapterRef | null {
  const m = /^(.+)\.mp3$/i.exec(name)
  if (!m) return null
  // A book-order prefix such as "01-" or "44_" (two or three digits, so "1 John" keeps its 1).
  const base = m[1].trim().replace(/^\d{2,3}[\s._-]+/, '')
  const parts = /^(.+?)[\s._-]*(\d+)?$/.exec(base)
  const book = parts ? findBook(parts[1]) : null
  if (!parts || !book) return null
  if (parts[2] === undefined) return book.chapters === 1 ? { bookId: book.id, chapter: 1 } : null
  const chapter = Number(parts[2])
  return chapter >= 1 && chapter <= book.chapters ? { bookId: book.id, chapter } : null
}

export interface RecordingScan {
  /** Chapter key to file name. */
  files: Map<string, string>
  /** .mp3 files that are not a chapter. */
  unmatched: string[]
  /** Later files for a chapter that already has one; they are not played. */
  duplicates: string[]
}

/** Sorts a folder's file names into chapters. Files that are not .mp3 are ignored. */
export function scanRecordings(names: string[]): RecordingScan {
  const scan: RecordingScan = { files: new Map(), unmatched: [], duplicates: [] }
  for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
    if (!/\.mp3$/i.test(name)) continue
    const c = matchChapterFile(name)
    if (!c) scan.unmatched.push(name)
    else if (scan.files.has(chapterKey(c))) scan.duplicates.push(name)
    else scan.files.set(chapterKey(c), name)
  }
  return scan
}

export interface SourceChoice {
  source: AudioSource
  /** The preferred voice has no recording of this chapter. */
  filling: boolean
}

const otherSource = (s: AudioSource): AudioSource => (s === 'own' ? 'librivox' : 'own')

export function pickSource(
  chapter: ChapterRef,
  preferred: AudioSource,
  have: Record<AudioSource, ReadonlySet<string>>,
): SourceChoice | null {
  const key = chapterKey(chapter)
  if (have[preferred].has(key)) return { source: preferred, filling: false }
  if (have[otherSource(preferred)].has(key)) return { source: otherSource(preferred), filling: true }
  return null
}

export const voiceName = (source: AudioSource, prefs: AudioPrefs) => (source === 'own' ? prefs.ownName : 'LibriVox')

/** "Scourby", or "LibriVox (no Scourby for Acts)" when filling a gap. */
export function voiceText(choice: SourceChoice, prefs: AudioPrefs, chapter: ChapterRef): string {
  const name = voiceName(choice.source, prefs)
  if (!choice.filling) return name
  return `${name} (no ${voiceName(otherSource(choice.source), prefs)} for ${bookById(chapter.bookId).name})`
}

const count = (n: number) => n.toLocaleString('en-US')

/** "1,161 chapters found. Missing: Acts" */
export function coverageSummary(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return 'No chapters found.'
  if (keys.size === TOTAL_CHAPTERS) return `All ${count(TOTAL_CHAPTERS)} chapters found.`
  const missing: string[] = []
  for (const b of BOOKS) {
    let n = 0
    for (let c = 1; c <= b.chapters; c++) if (!keys.has(`${b.osis} ${c}`)) n++
    if (n === b.chapters) missing.push(b.name)
    else if (n > 0) missing.push(`${b.name} (${n} ${n === 1 ? 'chapter' : 'chapters'})`)
  }
  return `${count(keys.size)} ${keys.size === 1 ? 'chapter' : 'chapters'} found. Missing: ${missing.join(', ')}`
}

export const audioUrl = (source: AudioSource, file: string) => `bible-audio://${source}/${encodeURIComponent(file)}`

/** One stretch of one file. end null: to the end of the file. */
export interface AudioPart {
  url: string
  start: number
  end: number | null
}

/** What plays for a chapter. */
export interface ChapterAudio extends VerseTimed {
  source: AudioSource
  filling: boolean
  /** e.g. "Scourby" or "LibriVox (no Scourby for Acts)". */
  voice: string
  parts: AudioPart[]
}

export type DownloadState =
  | { kind: 'idle' }
  | { kind: 'running'; filesDone: number; filesTotal: number; bytesDone: number; bytesTotal: number }
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** "Find verse times" for the teacher's own recordings. */
export type FinderState =
  | { kind: 'idle' }
  | { kind: 'downloading'; bytesDone: number; bytesTotal: number }
  | { kind: 'running'; done: number; total: number; chapter: string; secondsLeft: number | null; paused: boolean }
  | { kind: 'finished' | 'stopped'; found: number; failed: string[]; fallback: boolean }
  | { kind: 'error'; message: string }

/** Everything the Audio settings window and the player bar need to know. */
export interface AudioState {
  prefs: AudioPrefs
  /** Where LibriVox goes when no folder has been chosen. */
  defaultLibrivoxFolder: string
  /** withTimes: recordings with verse starts. */
  own: { count: number; withTimes: number; summary: string; unmatched: string[]; duplicates: string[] }
  librivox: { count: number; ready: boolean; totalBytes: number }
  download: DownloadState
  finder: FinderState
  /** This copy can find verse times (a speech pack is set up or already downloaded). */
  speechAvailable: boolean
}
