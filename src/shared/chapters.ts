import { bookById } from './books'
import type { BibleIndex, RefGroup } from './types'

export interface ChapterRef {
  bookId: number
  chapter: number
}

const FIRST_BOOK = 1
const LAST_BOOK = 66

export const FIRST_CHAPTER: ChapterRef = { bookId: 1, chapter: 1 }

export const sameChapter = (a: ChapterRef, b: ChapterRef) => a.bookId === b.bookId && a.chapter === b.chapter

/** The chapter after this one, carrying on into the next book; null after Revelation 22. */
export function nextChapter({ bookId, chapter }: ChapterRef): ChapterRef | null {
  if (chapter < bookById(bookId).chapters) return { bookId, chapter: chapter + 1 }
  return bookId < LAST_BOOK ? { bookId: bookId + 1, chapter: 1 } : null
}

/** The chapter before this one, carrying on into the previous book; null before Genesis 1. */
export function prevChapter({ bookId, chapter }: ChapterRef): ChapterRef | null {
  if (chapter > 1) return { bookId, chapter: chapter - 1 }
  return bookId > FIRST_BOOK ? { bookId: bookId - 1, chapter: bookById(bookId - 1).chapters } : null
}

/** The chapters that verses come from, each once. */
export const chaptersOf = (verses: ChapterRef[]): ChapterRef[] =>
  verses.filter((v, i) => verses.findIndex(o => sameChapter(o, v)) === i).map(({ bookId, chapter }) => ({ bookId, chapter }))

export const chapterLabel = (c: ChapterRef) => `${bookById(c.bookId).name} ${c.chapter}`

/** The whole chapter as a passage that loadGroups can load. */
export function chapterGroup(c: ChapterRef, index: BibleIndex): RefGroup {
  return {
    label: chapterLabel(c),
    bookId: c.bookId,
    startChapter: c.chapter,
    startVerse: 1,
    endChapter: c.chapter,
    endVerse: index.verseCount(c.bookId, c.chapter),
    whole: true,
    inputStart: 0,
    inputEnd: 0,
  }
}

/** A saved chapter, or Genesis 1 when the value is not a real chapter. */
export function normalizeChapter(raw: unknown): ChapterRef {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const { bookId, chapter } = r
  if (typeof bookId !== 'number' || !Number.isInteger(bookId) || bookId < FIRST_BOOK || bookId > LAST_BOOK) return FIRST_CHAPTER
  if (typeof chapter !== 'number' || !Number.isInteger(chapter) || chapter < 1 || chapter > bookById(bookId).chapters) return FIRST_CHAPTER
  return { bookId, chapter }
}
