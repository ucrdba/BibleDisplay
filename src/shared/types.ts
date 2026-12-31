import type { DisplaySlide } from './slides'
import type { DisplayMap } from './maps'

export interface Book {
  id: number
  name: string
  abbrev3: string
  osis: string
  chapters: number
  aliases: string[]
}

export interface BibleIndex {
  /** Number of verses in the chapter, or 0 if the chapter does not exist. */
  verseCount(bookId: number, chapter: number): number
}

/** verseCounts[bookId][chapter - 1] = number of verses */
export type VerseCounts = Record<number, number[]>

export interface VerseSpan {
  bookId: number
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
}

export interface RefGroup extends VerseSpan {
  label: string
  /** A chapter-only reference such as "ps 23" or "ps 23-24". */
  whole: boolean
  inputStart: number
  inputEnd: number
}

export interface RefError {
  message: string
  inputStart: number
  inputEnd: number
}

export interface ParseResult {
  groups: RefGroup[]
  errors: RefError[]
}

export interface Span {
  start: number
  end: number
}

/** A word in a verse's text that has a Strong's number, e.g. { start: 4, end: 7, id: 'G2316' }. */
export interface StrongsSpan {
  start: number
  end: number
  id: string
}

export interface StrongsEntry {
  id: string
  lemma: string
  xlit: string
  pron: string
  derivation: string
  definition: string
  kjvDef: string
}

export interface Highlight extends Span {
  id: number
  color: string
}

export type WordMarkKind = 'bold' | 'underline'

/** Words the user made bold or underlined, with or without a highlight color. */
export interface WordMark extends Span {
  kind: WordMarkKind
}

export interface BibleVerse {
  bookId: number
  chapter: number
  verse: number
  text: string
  redLetter: Span[]
  /** Strong's-tagged words; [] when the data isn't installed. Optional so verse literals elsewhere stay valid. */
  strongs?: StrongsSpan[]
}

export interface VerseData extends BibleVerse {
  highlights: Highlight[]
  /** Optional so verse literals elsewhere stay valid. */
  marks?: WordMark[]
}

export interface DisplayGroup {
  label: string
  verses: VerseData[]
}

/** A Strong's entry shown in a band under the verses on the display. */
export interface DisplayStrongs {
  entry: StrongsEntry
  /** The looked-up word to tint, or null. */
  mark: VerseRange | null
}

export interface VerseRange {
  bookId: number
  chapter: number
  verse: number
  start: number
  end: number
}

/** Verses drawn side by side: each account has the next `count` groups. */
export interface DisplayColumns {
  title: string
  accounts: { label: string; count: number }[]
}

/** A verse of another translation. */
export interface OtherVerse {
  text: string
  redLetter: Span[]
  /** Its own number, "14:24", where that is not the KJV's. */
  own?: string
}

/** Another translation's verses, to go beside the KJV's. Those it does not have are left out. */
export interface OtherText {
  id: string
  /** Over its column. */
  short: string
  /** By the KJV's number, "43.3.16". */
  verses: Record<string, OtherVerse>
}

export type ScrollCommand =
  | { kind: 'lineUp' | 'lineDown' | 'pageUp' | 'pageDown' | 'home' | 'end' }
  | { kind: 'by'; px: number }
  | { kind: 'to'; px: number }

export interface DisplayState {
  groups: DisplayGroup[]
  blank: boolean
  /** The Strong's entry to show in a band under the verses, or null. */
  strongs: DisplayStrongs | null
  /** A map to show instead of the verses, or null. */
  map: DisplayMap | null
  /** A slide to show instead of the verses; left out at other times. */
  slide?: DisplaySlide
  /** The verse the audio is reading ("43.3.16"), to stand out from the others; left out when there is none. */
  reading?: string
  /** Practicing by heart: the words drawn as blanks ("43.3.16/5"); left out at other times. */
  hidden?: string[]
  /** An event from the harmony of the Gospels: the groups side by side; left out at other times. */
  columns?: DisplayColumns
  /** Other translations beside the verses; left out when there are none. */
  others?: OtherText[]
}

export interface MonitorInfo {
  id: number
  label: string
  primary: boolean
}

export interface DisplayInfo {
  width: number
  height: number
  secondMonitor: boolean
  monitors: MonitorInfo[]
  chosenMonitorId: number | null
  activeMonitorId: number | null
}

export type SaveResult = { kind: 'saved'; fileName: string } | { kind: 'canceled' } | { kind: 'error'; message: string }

export type PrintResult = { kind: 'printed' } | { kind: 'canceled' } | { kind: 'error'; message: string }

/** A PowerPoint file as a PDF, with the number and notes of each slide that is not hidden. */
export type Presentation = { kind: 'ok'; pdf: Uint8Array; slides: { number: number; note: string }[] } | { kind: 'error'; message: string }
