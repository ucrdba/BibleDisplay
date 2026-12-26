import { chapterKey } from './audio'
import { chapterLabel, type ChapterRef } from './chapters'
import type { VerseRef } from './pickerSelection'
import type { BibleIndex, RefGroup } from './types'

/** A stretch of verses in one chapter: a selected passage, or one chapter of a passage that spans several. */
export interface Piece {
  /** Tells it from every other piece in the list. */
  key: string
  label: string
  chapter: ChapterRef
  from: number
  to: number
  /** It is the whole chapter, which can be played without verse times. */
  whole: boolean
  /** Which selected passage it belongs to, from 0. */
  passage: number
}

/** What playing the selected passages goes through, in order. */
export function playlist(passages: RefGroup[], index: BibleIndex): Piece[] {
  const seen = new Map<string, number>()
  return passages.flatMap((p, passage) => {
    const pieces: Piece[] = []
    for (let c = p.startChapter; c <= p.endChapter; c++) {
      const chapter = { bookId: p.bookId, chapter: c }
      const count = index.verseCount(p.bookId, c)
      const from = c === p.startChapter ? p.startVerse : 1
      const to = c === p.endChapter ? p.endVerse : count
      const id = `${chapterKey(chapter)}:${from}-${to}`
      const nth = seen.get(id) ?? 0
      seen.set(id, nth + 1)
      pieces.push({
        key: nth ? `${id} #${nth}` : id,
        label: p.startChapter === p.endChapter ? p.label : chapterLabel(chapter),
        chapter,
        from,
        to,
        whole: from === 1 && to === count,
        passage,
      })
    }
    return pieces
  })
}

export const hasVerse = (p: Piece, v: VerseRef) =>
  p.chapter.bookId === v.bookId && p.chapter.chapter === v.chapter && v.verse >= p.from && v.verse <= p.to
