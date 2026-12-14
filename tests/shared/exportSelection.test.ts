import { describe, expect, it } from 'vitest'
import { createIndex } from '../../src/shared/bibleIndex'
import { BOOKS } from '../../src/shared/books'
import {
  BOOK_SETS,
  countVerses,
  needsSizeWarning,
  normalizeExportRequest,
  suggestedFileName,
  type ExportRequest,
} from '../../src/shared/exportSelection'

// Every chapter has 10 verses.
const index = createIndex(Object.fromEntries(BOOKS.map(b => [b.id, Array<number>(b.chapters).fill(10)])))
const books = (bookIds: number[], rest: Partial<ExportRequest> = {}): ExportRequest => ({
  selection: { kind: 'books', bookIds },
  format: 'pdf',
  size: 'standard',
  strongs: false,
  ...rest,
})
const john = { label: 'John 3:2-5:4', bookId: 43, startChapter: 3, startVerse: 2, endChapter: 5, endVerse: 4 }
const passages = (...list: object[]) => ({ ...books([]), selection: { kind: 'passages', passages: list } })

describe('BOOK_SETS', () => {
  it('has the whole Bible, both testaments and the Gospels', () => {
    expect(BOOK_SETS.map(s => [s.label, s.bookIds.length, s.bookIds[0]])).toEqual([
      ['Whole Bible', 66, 1],
      ['Old Testament', 39, 1],
      ['New Testament', 27, 40],
      ['Gospels', 4, 40],
    ])
  })
})

describe('countVerses', () => {
  it('counts books and passages that cross chapters', () => {
    expect(countVerses({ kind: 'books', bookIds: [1, 8] }, index)).toBe(540)
    expect(countVerses({ kind: 'passages', passages: [john] }, index)).toBe(9 + 10 + 4)
    expect(countVerses({ kind: 'passages', passages: [{ ...john, endChapter: 3 }] }, index)).toBe(3)
  })
})

describe('needsSizeWarning', () => {
  it('warns only for a large print PDF of a lot of verses', () => {
    const all = BOOK_SETS[0].bookIds
    expect(needsSizeWarning(books(all, { size: 'large' }), index)).toBe(true)
    expect(needsSizeWarning(books(all), index)).toBe(false)
    expect(needsSizeWarning(books(all, { size: 'large', format: 'text' }), index)).toBe(false)
    expect(needsSizeWarning(books([1], { size: 'large' }), index)).toBe(false)
  })
})

describe('suggestedFileName', () => {
  it('names sets, single books, other books and passages', () => {
    expect(BOOK_SETS.map(s => suggestedFileName(books(s.bookIds)))).toEqual([
      'KJV Bible.pdf',
      'KJV Old Testament.pdf',
      'KJV New Testament.pdf',
      'KJV Gospels.pdf',
    ])
    expect(suggestedFileName(books([1]))).toBe('KJV Genesis.pdf')
    expect(suggestedFileName(books([1, 2]))).toBe('KJV selected books.pdf')
    expect(suggestedFileName(passages(john) as ExportRequest)).toBe('KJV passages.pdf')
  })

  it("adds large print and Strong's to PDFs only", () => {
    const options = { size: 'large', strongs: true } as const
    expect(suggestedFileName(books([1], options))).toBe("KJV Genesis - Large print - Strong's.pdf")
    expect(suggestedFileName(books([1], { ...options, format: 'text' }))).toBe('KJV Genesis.txt')
  })
})

describe('normalizeExportRequest', () => {
  it('puts books in Bible order without repeats', () => {
    expect(normalizeExportRequest(books([43, 1, 43]), index)?.selection).toEqual({ kind: 'books', bookIds: [1, 43] })
  })

  it('keeps passages in the order given, repeats included', () => {
    const request = passages(john, { ...john, label: 'again' }, john)
    expect(normalizeExportRequest(request, index)).toEqual(request)
  })

  it('rejects requests that make no sense', () => {
    for (const bad of [
      null,
      'all',
      {},
      books([]),
      books([0]),
      books([1, 67]),
      { ...books([1]), format: 'docx' },
      { ...books([1]), size: 'huge' },
      passages(),
      passages({ ...john, bookId: 99 }),
      passages({ ...john, startVerse: 11 }),
      passages({ ...john, endVerse: 1.5 }),
      passages({ ...john, endChapter: 2 }),
      passages({ ...john, label: '' }),
    ]) {
      expect(normalizeExportRequest(bad, index)).toBeNull()
    }
  })
})
