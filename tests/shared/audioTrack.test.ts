import { describe, expect, it } from 'vitest'
import { elapsed, locate, partLength, trackLength } from '../../src/shared/audioTrack'

const SPLIT = [
  { url: 'a', start: 50, end: 90 },
  { url: 'b', start: 3, end: 30 },
]
const WHOLE = [{ url: 'own', start: 0, end: null }]

describe('chapter time', () => {
  it('adds up the parts', () => {
    expect(partLength(SPLIT[0], undefined)).toBe(40)
    expect(trackLength(SPLIT, [])).toBe(67)
    expect(trackLength(WHOLE, [])).toBe(0)
    expect(trackLength(WHOLE, [123.4])).toBe(123.4)
  })

  it('turns chapter time into a part and a time in its file, and back', () => {
    expect(locate(SPLIT, [], 0)).toEqual({ index: 0, fileTime: 50 })
    expect(locate(SPLIT, [], 39)).toEqual({ index: 0, fileTime: 89 })
    expect(locate(SPLIT, [], 40)).toEqual({ index: 1, fileTime: 3 })
    expect(locate(SPLIT, [], 50)).toEqual({ index: 1, fileTime: 13 })
    expect(locate(SPLIT, [], 999)).toEqual({ index: 1, fileTime: 30 })
    expect(locate(SPLIT, [], -5)).toEqual({ index: 0, fileTime: 50 })
    expect(elapsed(SPLIT, [], 1, 13)).toBe(50)
    expect(elapsed(SPLIT, [], 0, 60)).toBe(10)
    expect(elapsed(WHOLE, [100], 0, 42)).toBe(42)
  })
})
