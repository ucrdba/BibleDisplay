import { chapterKey, findBook, NOT_RECORDED } from '../../../src/shared/audio'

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

/**
 * Files whose title names a chapter the recording does not hold: they begin with the chapter after it, because
 * the file before ends with all of that chapter ("… Thou shalt not forget it." ends Deuteronomy 25).
 */
const FIRST_CHAPTER: Record<string, number> = { 'bible_019_kjv_64kb.mp3': 26, 'bible_103_kjv_64kb.mp3': 11 }

/**
 * The chapters in a LibriVox file, from its section title, as the recording has them (without the chapters it
 * leaves out); null if unreadable.
 */
export function sectionChapters(name: string, title: string): string[] | null {
  const chapters = parseSectionTitle(title)?.filter(key => !NOT_RECORDED.includes(key)) ?? null
  const first = FIRST_CHAPTER[name]
  if (!chapters || first === undefined) return chapters
  return chapters.filter(key => Number(key.split(' ').at(-1)) >= first)
}
