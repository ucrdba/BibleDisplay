import { describe, expect, it } from 'vitest'
import {
  applyVerseFixes,
  checkVerseFix,
  checkLibrivoxVerses,
  checkVerseList,
  entryFits,
  librivoxFixKey,
  ownFixKey,
  parseOwnVerseTimes,
  playFromTime, verseAt,
  roundTime,
  withVerseFixes,
} from '../../src/shared/verseStarts'

describe('playFromTime', () => {
  it('starts 0.15 s before the verse', () => expect(playFromTime([0.4, 5, 9.2], 2)).toBeCloseTo(4.85))
  it('never before the chapter starts', () => expect(playFromTime([0.1, 5], 1)).toBe(0))
})

describe('checkVerseFix', () => {
  const s = [1, 5, 9]
  it('accepts a start between the neighbours', () => expect(checkVerseFix(s, 2, 6)).toBeNull())
  it('refuses one at or before the verse before', () => expect(checkVerseFix(s, 2, 1)).toBe('Verse 2 must start after verse 1.'))
  it('refuses one at or after the verse after', () => expect(checkVerseFix(s, 2, 9)).toBe('Verse 2 must start before verse 3.'))
  it('refuses a time before the chapter', () =>
    expect(checkVerseFix(s, 1, -0.1)).toBe('Verse 1 cannot start before the chapter does.'))
  it('the last verse has no verse after', () => expect(checkVerseFix(s, 3, 100)).toBeNull())
  it('refuses a verse the chapter does not have', () => expect(checkVerseFix(s, 4, 10)).toBe('There is no such verse.'))
})

describe('applyVerseFixes', () => {
  it('puts the corrections in and lists them', () =>
    expect(applyVerseFixes([1, 5, 9], { 2: 6 })).toEqual({ starts: [1, 6, 9], fixed: [2] }))
  it('keeps corrections that fit each other', () =>
    expect(applyVerseFixes([1, 5, 9], { 2: 10, 3: 12 })).toEqual({ starts: [1, 10, 12], fixed: [2, 3] }))
  it('leaves out a correction that no longer fits', () =>
    expect(applyVerseFixes([1, 5, 9], { 2: 10 })).toEqual({ starts: [1, 5, 9], fixed: [] }))
  it('keeps a correction made earlier that fits the one made after it', () =>
    expect(applyVerseFixes([0, 10, 20, 30], { 2: 25, 3: 28 })).toEqual({ starts: [0, 25, 28, 30], fixed: [2, 3] }))
  it('leaves out both of two corrections that conflict, and keeps the others', () => {
    expect(applyVerseFixes([0, 10, 20, 30], { 2: 25, 3: 22 })).toEqual({ starts: [0, 10, 20, 30], fixed: [] })
    expect(applyVerseFixes([0, 10, 20, 30], { 1: 2, 2: 25, 3: 22 })).toEqual({ starts: [2, 10, 20, 30], fixed: [1] })
  })
  it('checks each correction against the ones before it', () =>
    expect(applyVerseFixes([1, 5, 9], { 1: 4, 2: 4.5 })).toEqual({ starts: [4, 4.5, 9], fixed: [1, 2] }))
})

describe('checkVerseList', () => {
  it('accepts rising starts, one per verse, inside the chapter', () => expect(checkVerseList([0, 2, 3.5], 3, 10)).toBeNull())
  it('wants one start per verse', () => expect(checkVerseList([0, 2], 3)).toBe('2 starts for 3 verses'))
  it('wants rising starts', () => expect(checkVerseList([0, 2, 2], 3)).toBe('verse 3 does not start after verse 2'))
  it('wants starts inside the chapter', () => {
    expect(checkVerseList([-1, 2, 3], 3)).toBe('verse 1 starts before the chapter')
    expect(checkVerseList([0, 2, 11], 3, 10)).toBe('verse 3 starts after the chapter ends')
  })
  it('wants numbers', () => expect(checkVerseList('x', 3)).toBe('not a list of times'))
})

describe('withVerseFixes', () => {
  const audio = { voice: 'x', verseStarts: [1, 5, 9], fixKey: 'librivox|John 3', fixedVerses: [] as number[] }
  it('applies the corrections saved for the recording', () =>
    expect(withVerseFixes(audio, key => (key === 'librivox|John 3' ? { 2: 6 } : {}))).toEqual({
      ...audio,
      verseStarts: [1, 6, 9],
      fixedVerses: [2],
    }))
  it('leaves audio with no verse starts alone', () => {
    const none = { ...audio, verseStarts: null, fixKey: null }
    expect(withVerseFixes(none, () => ({ 2: 6 }))).toBe(none)
    expect(withVerseFixes(null, () => ({}))).toBeNull()
  })
})

describe('fix keys', () => {
  it('name the LibriVox chapter, or the own file and its size', () => {
    expect(librivoxFixKey('John 3')).toBe('librivox|John 3')
    expect(ownFixKey('John 03.mp3', 5012345)).toBe('own|John 03.mp3|5012345')
  })
})

describe('roundTime', () => {
  it('keeps hundredths', () => expect(roundTime(4.56789)).toBe(4.57))
})

describe('the own verse-times file', () => {
  const entry = { size: 10, fingerprint: 'f00d', verses: [0.5, 3] }
  it('reads the file', () =>
    expect(parseOwnVerseTimes(JSON.stringify({ version: 2, files: { 'John 03.mp3': entry } }))).toEqual({
      version: 2,
      files: { 'John 03.mp3': entry },
    }))
  it('skips entries that are not right', () =>
    expect(
      parseOwnVerseTimes(
        JSON.stringify({ version: 2, files: { a: entry, b: { size: 'x' }, c: { ...entry, verses: [3, 1] }, d: { size: 10, verses: [0.5] } } }),
      ),
    ).toEqual({ version: 2, files: { a: entry } }))
  it('is null for a damaged file or another version', () => {
    expect(parseOwnVerseTimes('{')).toBeNull()
    // Version 1 matched recordings by modified time, which differs on every copy.
    expect(parseOwnVerseTimes(JSON.stringify({ version: 1, files: {} }))).toBeNull()
  })
  it('an entry fits only the same size and fingerprint', () => {
    expect(entryFits(entry, 10, 'f00d')).toBe(true)
    expect(entryFits(entry, 11, 'f00d')).toBe(false)
    expect(entryFits(entry, 10, 'beef')).toBe(false)
    expect(entryFits(undefined, 10, 'f00d')).toBe(false)
  })
})

describe('verseAt', () => {
  const starts = [0.5, 10, 20]
  it('is the verse being read, counting the moment before its first word', () => {
    expect([0.35, 0.5, 9.8, 9.85, 10, 19, 20, 500].map(t => verseAt(starts, t))).toEqual([1, 1, 1, 2, 2, 2, 3, 3])
  })
  it('agrees with where Play from verse starts', () => {
    for (const v of [1, 2, 3]) expect(verseAt(starts, playFromTime(starts, v))).toBe(v)
  })
  it('is none before the first verse or without starts', () => {
    expect(verseAt(starts, 0.2)).toBeNull()
    expect(verseAt([], 5)).toBeNull()
  })
})

describe('checkLibrivoxVerses', () => {
  const timings = { source: 'librivox-10501', chapters: { 'Jude 1': [{ file: 'f.mp3', start: 10, end: 40 }] } }
  const count = () => 3
  it('passes good starts', () =>
    expect(checkLibrivoxVerses({ source: 'librivox-10501', chapters: { 'Jude 1': [1, 5, 9] } }, timings, count)).toEqual([]))
  it('lists what is wrong', () =>
    expect(
      checkLibrivoxVerses({ source: 'librivox-10501', chapters: { 'Jude 1': [1, 5, 31], 'Gen 1': [0] } }, timings, count),
    ).toEqual(['Jude 1: verse 3 starts after the chapter ends', 'Gen 1: verse starts for a chapter with no timing']))
  it('wants every timed chapter, made for the same timings', () => {
    expect(checkLibrivoxVerses({ source: 'librivox-10501', chapters: {} }, timings, count)).toEqual(['Jude 1: no verse starts'])
    expect(checkLibrivoxVerses({ source: 'other', chapters: { 'Jude 1': [1, 5, 9] } }, timings, count)).toEqual([
      'made for other, but the timings are for librivox-10501',
    ])
  })
})
