import { describe, expect, it } from 'vitest'
import { alignVerses, chapterWords, placeAtPauses, syllables } from '../../data/lib/audio/alignVerses'
import type { Word } from '../../data/lib/audio/findChapters'

const V1 = 'In the beginning God created the heaven and the earth.'
const V2 = 'And the earth was without form, and void.'
const V3 = 'And God said, Let there be light: and there was light.'

/** Words read one every half second from `start`. */
const say = (text: string, start: number): Word[] =>
  text.split(/\s+/).map((word, i) => ({ word, start: start + i * 0.5, end: start + i * 0.5 + 0.4 }))

describe('syllables', () => {
  it('counts vowel groups', () => {
    expect(syllables(V1)).toBe(14)
    expect(syllables(V2)).toBe(9)
    expect(syllables(V3)).toBe(13)
  })
})

describe('alignVerses', () => {
  it('starts each verse at its first word, after the announcement, whatever the case and punctuation', () => {
    const words = [...say('Chapter one.', 10), ...say(V1.toUpperCase(), 12), ...say(V2, 20), ...say(V3, 26)]
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.3, 16.3], heard: 3 })
  })

  it('places a verse whose first two words were not both heard between its neighbours, by length', () => {
    const words = [...say(V1, 12), ...say('And earth was without form, and void.', 20), ...say(V3, 26)]
    // 2.3 + (16.3 - 2.3) * 14 / (14 + 9)
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.82, 16.3], heard: 2 })
  })

  it('starts an unheard first verse at the start of the chapter', () => {
    const words = [...say('beginning God created the heaven and the earth.', 12), ...say(V2, 20), ...say(V3, 26)]
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [0, 10.3, 16.3], heard: 2 })
  })

  it('places an unheard last verse between the verse before and the end of the chapter', () => {
    const words = [...say(V1, 12), ...say(V2, 20), ...say('said, Let there be light: and there was light.', 27)]
    // 10.3 + (30.3 - 10.3) * 9 / (9 + 13)
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.3, 18.48], heard: 2 })
  })

  it('shares the chapter by length when nothing was heard', () => {
    const r = alignVerses([], [V1, V2, V3], 0, 36)
    expect(r.heard).toBe(0)
    expect(r.starts).toEqual([0, 14, 23])
  })
})

describe('chapterWords', () => {
  it('turns the words of each part into times from the chapter start, leaving out words outside the parts', () => {
    const a = [{ word: 'x', start: 5, end: 5.5 }, { word: 'in', start: 51, end: 51.5 }, { word: 'next', start: 95, end: 95.5 }]
    const b = [{ word: 'earlier', start: 1, end: 1.4 }, { word: 'two', start: 4, end: 4.5 }]
    expect(chapterWords([{ start: 50, end: 90 }, { start: 3, end: 30 }], [a, b])).toEqual({
      words: [{ word: 'in', start: 1, end: 1.5 }, { word: 'two', start: 41, end: 41.5 }],
      length: 67,
    })
  })
})

describe('placeAtPauses', () => {
  it('moves each start to just before the end of the nearest pause in reach', () => {
    expect(placeAtPauses([0, 10, 20], [[9, 9.6], [19.5, 20.5]])).toEqual([0, 9.55, 20.45])
  })
  it('leaves a start with no pause ending from 1.2 s before to 1.0 s after it', () => {
    expect(placeAtPauses([10], [[5, 8.7]])).toEqual([10])
    expect(placeAtPauses([10], [[10.5, 11.1]])).toEqual([10])
    expect(placeAtPauses([10], [[8, 8.8]])).toEqual([8.75])
    expect(placeAtPauses([10], [[10.5, 11]])).toEqual([10.95])
  })
  it('picks the closer of two pause ends', () => {
    expect(placeAtPauses([10], [[8, 9], [10, 10.3]])).toEqual([10.25])
  })
  it('never lets the starts stop rising, and never goes below 0', () => {
    // Start 1 would move to 1.55, not before start 2 (1.5), so it stays; start 2 then moves to 1.55.
    expect(placeAtPauses([1, 1.5], [[0.5, 1.6]])).toEqual([1, 1.55])
    expect(placeAtPauses([0.02], [[0, 0.03]])).toEqual([0])
  })
  it('changes nothing without pauses', () => {
    expect(placeAtPauses([0, 3.2, 7], [])).toEqual([0, 3.2, 7])
  })
})
