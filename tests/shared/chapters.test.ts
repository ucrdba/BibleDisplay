import { describe, expect, it } from 'vitest'
import { chapterGroup, chapterLabel, nextChapter, normalizeChapter, prevChapter } from '../../src/shared/chapters'
import { fakeIndex } from '../helpers/fakeIndex'

const at = (bookId: number, chapter: number) => ({ bookId, chapter })

describe('nextChapter and prevChapter', () => {
  it('move within a book', () => {
    expect(nextChapter(at(43, 3))).toEqual(at(43, 4))
    expect(prevChapter(at(43, 3))).toEqual(at(43, 2))
  })

  it('carry on across books, including one-chapter books', () => {
    expect(nextChapter(at(39, 4))).toEqual(at(40, 1)) // Malachi 4 -> Matthew 1
    expect(prevChapter(at(40, 1))).toEqual(at(39, 4))
    expect(nextChapter(at(65, 1))).toEqual(at(66, 1)) // Jude -> Revelation 1
    expect(prevChapter(at(65, 1))).toEqual(at(64, 1)) // Jude -> 3 John
  })

  it('stop at Genesis 1 and Revelation 22', () => {
    expect(prevChapter(at(1, 1))).toBeNull()
    expect(nextChapter(at(66, 22))).toBeNull()
  })
})

describe('chapterGroup', () => {
  it('covers the whole chapter', () => {
    expect(chapterLabel(at(43, 3))).toBe('John 3')
    expect(chapterGroup(at(43, 3), fakeIndex)).toMatchObject({
      label: 'John 3', bookId: 43, startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 36, whole: true,
    })
  })
})

describe('normalizeChapter', () => {
  it('keeps real chapters and replaces anything else with Genesis 1', () => {
    expect(normalizeChapter(at(19, 150))).toEqual(at(19, 150))
    for (const bad of [null, 'x', {}, at(0, 1), at(67, 1), at(19, 151), at(43, 0), { bookId: 43, chapter: 1.5 }, { bookId: '43', chapter: 3 }]) {
      expect(normalizeChapter(bad)).toEqual(at(1, 1))
    }
  })
})
