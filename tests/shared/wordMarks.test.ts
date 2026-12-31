import { describe, expect, it } from 'vitest'
import type { VerseData, WordMark } from '../../src/shared/types'
import { allMarked, covered, isWordMarkKind } from '../../src/shared/wordMarks'

const b = (start: number, end: number): WordMark => ({ start, end, kind: 'bold' })
const verse = (n: number, marks?: WordMark[]): VerseData => ({ bookId: 43, chapter: 3, verse: n, text: 'For God so loved', redLetter: [], highlights: [], marks })
const word = (n: number, start: number, end: number) => ({ bookId: 43, chapter: 3, verse: n, start, end })

describe('word marks', () => {
  it('knows when a span is covered, also by pieces in any order, and when there is a gap', () => {
    expect(covered({ start: 2, end: 8 }, [b(5, 9), b(0, 5)], 'bold')).toBe(true)
    expect(covered({ start: 2, end: 8 }, [b(6, 9), b(0, 5)], 'bold')).toBe(false)
    expect(covered({ start: 2, end: 8 }, [b(0, 9)], 'underline')).toBe(false)
  })

  it('counts words as marked only when all are', () => {
    const verses = [verse(16, [b(0, 7)]), verse(17)]
    expect(allMarked(verses, [word(16, 0, 7)], 'bold')).toBe(true)
    expect(allMarked(verses, [word(16, 0, 7), word(17, 0, 3)], 'bold')).toBe(false)
    expect(allMarked(verses, [word(18, 0, 7)], 'bold')).toBe(false)
    expect(allMarked(verses, [], 'bold')).toBe(false)
  })

  it('takes only the kinds it knows', () => {
    expect(['bold', 'underline', 'italic', null].map(isWordMarkKind)).toEqual([true, true, false, false])
  })
})
