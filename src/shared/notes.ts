import { BOOKS } from './books'
import { parseReferences, plural, spanLabel } from './parser'
import type { Passage, VerseRef } from './pickerSelection'
import type { BibleIndex, VerseSpan } from './types'

/** What a note says and the passage it is on. */
export interface NoteText {
  span: VerseSpan
  text: string
}
/** A note the teacher wrote. Private: it never goes to the display or into an export. */
export interface VerseNote extends NoteText {
  id: number
  createdAt: string
  changedAt: string
}

export const NOTE_MAX = 20_000
/** Far more than anyone writes; a backup must never be too large to bring back. */
export const NOTES_FILE_MAX_BYTES = 100 * 1_048_576
export const NOTES_HEADER = 'Bible Display notes'

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1
const point = (chapter: number, verse: number) => chapter * 1000 + verse
const startOf = (s: VerseSpan) => point(s.startChapter, s.startVerse)
const endOf = (s: VerseSpan) => point(s.endChapter, s.endVerse)
const pick = (s: VerseSpan): VerseSpan => ({
  bookId: s.bookId, startChapter: s.startChapter, startVerse: s.startVerse, endChapter: s.endChapter, endVerse: s.endVerse,
})

/** A passage sent over IPC: real verses in one book, in order; otherwise null. */
export function checkSpan(raw: unknown, index: BibleIndex): VerseSpan | null {
  if (typeof raw !== 'object' || raw === null) return null
  const s = raw as VerseSpan
  if (![s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse].every(whole) || s.bookId > BOOKS.length) return null
  if (s.startVerse > index.verseCount(s.bookId, s.startChapter) || s.endVerse > index.verseCount(s.bookId, s.endChapter)) return null
  return endOf(s) < startOf(s) ? null : pick(s)
}

/** The text with plain line ends; null when it is blank, too long or not text. */
export function cleanNoteText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.replace(/\r\n?/g, '\n')
  return text.trim() === '' || text.length > NOTE_MAX ? null : text
}

export const sortNotes = (notes: VerseNote[]): VerseNote[] =>
  [...notes].sort((a, b) => a.span.bookId - b.span.bookId || startOf(a.span) - startOf(b.span) || endOf(a.span) - endOf(b.span) || a.id - b.id)

export const covers = (s: VerseSpan, v: VerseRef): boolean =>
  s.bookId === v.bookId && startOf(s) <= point(v.chapter, v.verse) && point(v.chapter, v.verse) <= endOf(s)

export const notesFor = (notes: VerseNote[], v: VerseRef): VerseNote[] => sortNotes(notes.filter(n => covers(n.span, v)))

export const verseSpan = (v: VerseRef): VerseSpan => ({
  bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse,
})

/** What a new note on this verse is about: the selected passage that has it, or the verse alone. */
export function passageFor(passages: Passage[], v: VerseRef): VerseSpan {
  const p = passages.find(x => covers(x, v))
  return p ? pick(p) : verseSpan(v)
}

/** How many notes start at each verse ("43.3.16"). */
export function noteCounts(notes: VerseNote[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { span: s } of notes) {
    const key = `${s.bookId}.${s.startChapter}.${s.startVerse}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function searchNotes(notes: VerseNote[], query: string): VerseNote[] {
  const q = query.trim().toLowerCase()
  return q ? notes.filter(n => n.text.toLowerCase().includes(q) || spanLabel(n.span).toLowerCase().includes(q)) : notes
}

/** Two notes with the same key say the same thing about the same passage. */
export const sameNoteKey = (n: NoteText): string =>
  `${spanLabel(n.span)}\n${n.text.split('\n').map(l => l.trimEnd()).join('\n').trimEnd()}`

export function notesFileText(notes: VerseNote[]): string {
  const parts = sortNotes(notes).map(n => [spanLabel(n.span), ...n.text.split('\n').map(l => (l === '' ? '>' : `> ${l}`))].join('\n'))
  return `${[NOTES_HEADER, ...parts].join('\n\n')}\n`
}

export interface NotesFile {
  notes: NoteText[]
  /** The passages (as written) whose notes could not be read. */
  unreadable: string[]
}

/** Reads a notes file; null when it is some other kind of file. */
export function readNotesText(text: string, index: BibleIndex): NotesFile | null {
  const lines = text.split(/\r?\n/)
  const first = lines.findIndex(l => l.trim() !== '')
  if (first < 0 || lines[first].trim() !== NOTES_HEADER) return null
  const file: NotesFile = { notes: [], unreadable: [] }
  let passage: string | null = null
  let body: string[] = []
  const finish = () => {
    if (passage === null && body.length === 0) return
    const { groups, errors } = parseReferences(passage ?? '', index)
    const span = groups.length === 1 && errors.length === 0 ? checkSpan(groups[0], index) : null
    const noteText = cleanNoteText(body.join('\n'))
    if (span && noteText !== null) file.notes.push({ span, text: noteText })
    else file.unreadable.push(passage ?? '(no passage)')
  }
  for (const line of lines.slice(first + 1)) {
    if (line.startsWith('>')) body.push(line.slice(1).replace(/^ /, ''))
    else if (line.trim() !== '') {
      finish()
      passage = line.trim()
      body = []
    }
  }
  finish()
  return file
}

export type BringInResult =
  | { kind: 'ok'; added: number; already: number; unreadable: string[] }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

export function broughtInText(r: Extract<BringInResult, { kind: 'ok' }>): string {
  const out = [`Added ${plural(r.added, 'note')}.`]
  if (r.already > 0) out.push(`${r.already} ${r.already === 1 ? 'was' : 'were'} already here.`)
  const bad = r.unreadable
  if (bad.length > 0) out.push(`${bad.length} could not be read: ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : '.'}`)
  return out.join(' ')
}
