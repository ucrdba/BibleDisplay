import { describe, expect, it } from 'vitest'
import { toVerseRef } from '../../src/shared/crossRefs'
import { spanLabel } from '../../src/shared/parser'

describe('spanLabel', () => {
  it('writes a verse, a range and a range into the next chapter', () => {
    expect(spanLabel({ bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 })).toBe('Romans 5:8')
    expect(spanLabel({ bookId: 62, startChapter: 4, startVerse: 9, endChapter: 4, endVerse: 10 })).toBe('1 John 4:9-10')
    expect(spanLabel({ bookId: 40, startChapter: 5, startVerse: 48, endChapter: 6, endVerse: 1 })).toBe('Matthew 5:48-6:1')
  })
})

describe('toVerseRef', () => {
  it('accepts a real book, chapter and verse number', () => {
    expect(toVerseRef({ bookId: 43, chapter: 3, verse: 16 })).toEqual({ bookId: 43, chapter: 3, verse: 16 })
  })

  it('refuses anything else', () => {
    for (const bad of [null, 'John 3:16', { bookId: 0, chapter: 1, verse: 1 }, { bookId: 67, chapter: 1, verse: 1 },
      { bookId: 43, chapter: 22, verse: 1 }, { bookId: 43, chapter: 3, verse: 0 }, { bookId: 43, chapter: 3.5, verse: 1 }, { bookId: 43, chapter: 3 }]) {
      expect(toVerseRef(bad)).toBeNull()
    }
  })
})
