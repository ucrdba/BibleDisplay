import { describe, expect, it } from 'vitest'
import { hasVerse, playlist } from '../../src/shared/playlist'
import type { RefGroup } from '../../src/shared/types'

const index = { verseCount: () => 20 }
const p = (label: string, startChapter: number, startVerse: number, endChapter = startChapter, endVerse = startVerse): RefGroup => ({
  label, bookId: 1, startChapter, startVerse, endChapter, endVerse, whole: false, inputStart: 0, inputEnd: 0,
})

describe('playlist', () => {
  it('has one piece per passage, in order', () => {
    const list = playlist([p('Genesis 8:1', 8, 1), p('Genesis 3:4-6', 3, 4, 3, 6)], index)
    expect(list.map(x => [x.label, x.chapter.chapter, x.from, x.to, x.whole, x.passage])).toEqual([
      ['Genesis 8:1', 8, 1, 1, false, 0],
      ['Genesis 3:4-6', 3, 4, 6, false, 1],
    ])
  })

  it('splits a passage over several chapters, and knows a whole chapter', () => {
    const list = playlist([p('Genesis 1:18-3:2', 1, 18, 3, 2)], index)
    expect(list.map(x => [x.label, x.from, x.to, x.whole, x.passage])).toEqual([
      ['Genesis 1', 18, 20, false, 0],
      ['Genesis 2', 1, 20, true, 0],
      ['Genesis 3', 1, 2, false, 0],
    ])
  })

  it('tells the same passage listed twice apart', () => {
    const keys = playlist([p('Genesis 8:1', 8, 1), p('Genesis 8:1', 8, 1)], index).map(x => x.key)
    expect(new Set(keys).size).toBe(2)
  })

  it('knows which verses a piece has', () => {
    const [a] = playlist([p('Genesis 3:4-6', 3, 4, 3, 6)], index)
    expect(hasVerse(a, { bookId: 1, chapter: 3, verse: 6 })).toBe(true)
    expect(hasVerse(a, { bookId: 1, chapter: 3, verse: 7 })).toBe(false)
    expect(hasVerse(a, { bookId: 1, chapter: 4, verse: 5 })).toBe(false)
  })
})
