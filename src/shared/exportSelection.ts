import { BOOKS, bookById } from './books'
import type { BibleIndex, VerseSpan } from './types'

export type ExportFormat = 'pdf' | 'text'
export type ExportSize = 'standard' | 'large'

export interface ExportPassage extends VerseSpan {
  label: string
}

export type ExportSelection =
  | { kind: 'books'; bookIds: number[] }
  | { kind: 'passages'; passages: ExportPassage[] }

export interface ExportRequest {
  selection: ExportSelection
  format: ExportFormat
  /** PDF only. */
  size: ExportSize
  /** Print Strong's numbers after the words. PDF only. */
  strongs: boolean
}

export interface ExportProgress {
  /** Verses written so far. */
  done: number
  total: number
}

const ids = (from: number, to: number) => BOOKS.filter(b => b.id >= from && b.id <= to).map(b => b.id)

export const BOOK_SETS: { label: string; fileName: string; bookIds: number[] }[] = [
  { label: 'Whole Bible', fileName: 'KJV Bible', bookIds: ids(1, 66) },
  { label: 'Old Testament', fileName: 'KJV Old Testament', bookIds: ids(1, 39) },
  { label: 'New Testament', fileName: 'KJV New Testament', bookIds: ids(40, 66) },
  { label: 'Gospels', fileName: 'KJV Gospels', bookIds: ids(40, 43) },
]

/** A large print PDF of more verses than this gets a size warning. */
export const LARGE_PRINT_WARNING_VERSES = 7500

function bookVerses(bookId: number, index: BibleIndex): number {
  let n = 0
  for (let c = 1; c <= bookById(bookId).chapters; c++) n += index.verseCount(bookId, c)
  return n
}

function passageVerses(p: VerseSpan, index: BibleIndex): number {
  if (p.startChapter === p.endChapter) return p.endVerse - p.startVerse + 1
  let n = index.verseCount(p.bookId, p.startChapter) - p.startVerse + 1 + p.endVerse
  for (let c = p.startChapter + 1; c < p.endChapter; c++) n += index.verseCount(p.bookId, c)
  return n
}

export function countVerses(selection: ExportSelection, index: BibleIndex): number {
  return selection.kind === 'books'
    ? selection.bookIds.reduce((n, id) => n + bookVerses(id, index), 0)
    : selection.passages.reduce((n, p) => n + passageVerses(p, index), 0)
}

export function needsSizeWarning(request: ExportRequest, index: BibleIndex): boolean {
  return (
    request.format === 'pdf' &&
    request.size === 'large' &&
    countVerses(request.selection, index) > LARGE_PRINT_WARNING_VERSES
  )
}

/** The suggested file name, without its folder. */
export function suggestedFileName(request: ExportRequest): string {
  const { selection, format, size, strongs } = request
  let name = 'KJV passages'
  if (selection.kind === 'books') {
    const key = selection.bookIds.join()
    name =
      BOOK_SETS.find(s => s.bookIds.join() === key)?.fileName ??
      (selection.bookIds.length === 1 ? `KJV ${bookById(selection.bookIds[0]).name}` : 'KJV selected books')
  }
  if (format === 'text') return `${name}.txt`
  return `${name}${size === 'large' ? ' - Large print' : ''}${strongs ? " - Strong's" : ''}.pdf`
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function normalizePassage(raw: unknown, index: BibleIndex): ExportPassage | null {
  if (!isRecord(raw)) return null
  const { label, bookId, startChapter, startVerse, endChapter, endVerse } = raw as unknown as ExportPassage
  if (typeof label !== 'string' || label.length === 0 || label.length > 100) return null
  if (![bookId, startChapter, startVerse, endChapter, endVerse].every(n => Number.isInteger(n) && n >= 1)) return null
  if (startVerse > index.verseCount(bookId, startChapter) || endVerse > index.verseCount(bookId, endChapter)) return null
  if (endChapter < startChapter || (endChapter === startChapter && endVerse < startVerse)) return null
  return { label, bookId, startChapter, startVerse, endChapter, endVerse }
}

/** Checks a request from the window: books in Bible order without repeats, or null when it makes no sense. */
export function normalizeExportRequest(raw: unknown, index: BibleIndex): ExportRequest | null {
  if (!isRecord(raw) || !isRecord(raw.selection)) return null
  if (raw.format !== 'pdf' && raw.format !== 'text') return null
  if (raw.size !== 'standard' && raw.size !== 'large') return null
  const options = { format: raw.format, size: raw.size, strongs: raw.strongs === true } as const
  const sel = raw.selection
  if (sel.kind === 'books' && Array.isArray(sel.bookIds)) {
    const wanted = new Set<unknown>(sel.bookIds)
    const bookIds = BOOKS.filter(b => wanted.has(b.id)).map(b => b.id)
    if (bookIds.length === 0 || bookIds.length !== wanted.size) return null
    return { selection: { kind: 'books', bookIds }, ...options }
  }
  if (sel.kind === 'passages' && Array.isArray(sel.passages) && sel.passages.length > 0) {
    const passages: ExportPassage[] = []
    for (const p of sel.passages) {
      const ok = normalizePassage(p, index)
      if (!ok) return null
      passages.push(ok)
    }
    return { selection: { kind: 'passages', passages }, ...options }
  }
  return null
}
