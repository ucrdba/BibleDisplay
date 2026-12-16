import { BOOKS } from './books'
import type { VerseRef } from './pickerSelection'
import type { VerseSpan } from './types'

/** One cross-reference: the passage it points to and that passage's KJV text. */
export interface CrossRef {
  target: VerseSpan
  text: string
}

/** How many the panel lists before "Show all". */
export const CROSSREFS_SHOWN = 10

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1

/** A verse sent over IPC: a real book and chapter and a verse number from 1, or null. */
export function toVerseRef(raw: unknown): VerseRef | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, chapter, verse } = raw as Record<string, unknown>
  if (!whole(bookId) || !whole(chapter) || !whole(verse) || bookId > BOOKS.length) return null
  if (chapter > BOOKS[bookId - 1].chapters) return null
  return { bookId, chapter, verse }
}
