import { chapterKey, findBook } from '../../../src/shared/audio'

/** The chapter keys in a LibriVox section title such as "Genesis Ch. 1 - 14" or "Psalms 33 - 57"; null if unreadable. */
export function parseSectionTitle(title: string): string[] | null {
  const m = /^(.+?)\s+(?:Ch\.\s*)?(\d+)(?:\s*-\s*(\d+))?$/.exec(title.trim())
  const book = m ? findBook(m[1]) : null
  if (!m || !book) return null
  const from = Number(m[2])
  const to = m[3] === undefined ? from : Number(m[3])
  if (from < 1 || to < from || to > book.chapters) return null
  return Array.from({ length: to - from + 1 }, (_, i) => chapterKey({ bookId: book.id, chapter: from + i }))
}
