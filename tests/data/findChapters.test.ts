import { describe, expect, it } from 'vitest'
import { findChapterParts, LEAD, numberAt, type Transcript } from '../../data/lib/audio/findChapters'
import type { LibrivoxFile } from '../../src/shared/audioTimings'

/** Words one second apart, starting at `from`; the file ends a second after the last word. */
function transcript(text: string, from = 0): Transcript {
  const words = text.split(' ').map((word, i) => ({ word, start: from + i, end: from + i + 0.8 }))
  return { duration: from + words.length + 1, words }
}

const file = (chapters: string[]): LibrivoxFile => ({ name: 'bible_001_kjv_64kb.mp3', size: 1, title: '', chapters })
const at = (t: Transcript, word: string, nth = 0) => t.words.filter(w => w.word === word)[nth].start

describe('numberAt', () => {
  const n = (text: string) => numberAt(text.split(' '), 0)
  it('reads digits and number words', () => {
    expect(n('15')).toEqual({ value: 15, length: 1 })
    expect(n('fifteen')).toEqual({ value: 15, length: 1 })
    expect(n('twenty five')).toEqual({ value: 25, length: 2 })
    expect(n('one hundred and nineteen')).toEqual({ value: 119, length: 4 })
    expect(n('one hundred fifty')).toEqual({ value: 150, length: 3 })
    expect(n('forty')).toEqual({ value: 40, length: 1 })
    expect(n('and')).toBeNull()
  })
})

describe('findChapterParts', () => {
  it('finds each announcement and ends each chapter where the next begins', () => {
    const t = transcript(
      'Section 1 of the Bible. This is a LibriVox recording. Genesis Chapter 1. In the beginning God created. ' +
        'Chapter 2. Thus the heavens. Chapter three. And the serpent. End of section 1.',
    )
    const { parts, problems } = findChapterParts(t, file(['Gen 1', 'Gen 2', 'Gen 3']), false)
    expect(problems).toEqual([])
    expect(parts['Gen 1'].start).toBeCloseTo(at(t, 'Chapter') - LEAD, 1)
    expect(parts['Gen 1'].end).toBe(parts['Gen 2'].start)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
    expect(parts['Gen 3'].start).toBeCloseTo(at(t, 'Chapter', 2) - LEAD, 1)
    // The last chapter stops before "End of section".
    expect(parts['Gen 3'].end).toBeCloseTo(at(t, 'End') - 0.2, 1)
    expect(parts['Gen 1'].file).toBe('bible_001_kjv_64kb.mp3')
  })

  it('reads "Psalm 23" and hyphenated numbers', () => {
    const t = transcript('Psalm twenty-two. My God. Psalm 23. The Lord is my shepherd.')
    const { parts, problems } = findChapterParts(t, file(['Ps 22', 'Ps 23']), false)
    expect(problems).toEqual([])
    expect(parts['Ps 23'].start).toBeCloseTo(at(t, 'Psalm', 1) - LEAD, 1)
    expect(parts['Ps 23'].end).toBe(t.duration)
  })

  it('uses the book name for a one-chapter book with no "chapter one"', () => {
    const t = transcript('This is a LibriVox recording. The Book of Obadiah. The vision of Obadiah.')
    const { parts } = findChapterParts(t, file(['Obad 1']), false)
    expect(parts['Obad 1'].start).toBeCloseTo(at(t, 'Obadiah.') - LEAD, 1)
  })

  it('starts a chapter carried over from the last file after the LibriVox notice', () => {
    const t = transcript('Section 19. This is a LibriVox recording. Please visit librivox.org. And it shall be. Chapter 26. And it shall be.')
    const { parts, problems } = findChapterParts(t, file(['Deut 25', 'Deut 26']), true)
    expect(problems).toEqual([])
    expect(parts['Deut 25'].start).toBeCloseTo(t.words.find(w => w.word === 'librivox.org.')!.end + 0.2, 1)
    expect(parts['Deut 26'].start).toBeCloseTo(at(t, 'Chapter') - LEAD, 1)
  })

  it('reports an announcement it cannot find', () => {
    const t = transcript('Chapter 1. Words. Chapter 3. Words.')
    const { problems } = findChapterParts(t, file(['Gen 1', 'Gen 2', 'Gen 3']), false)
    expect(problems).toEqual(['Gen 2: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('ignores "chapter" with the wrong number', () => {
    const t = transcript('Chapter 1. As in chapter 9 before. Chapter 2. Words.')
    const { parts } = findChapterParts(t, file(['Gen 1', 'Gen 2']), false)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('reads "twenty" at a sentence end, and "twenty one" as 21', () => {
    const t = transcript('Chapter twenty. One day it came. Chapter twenty one. Words.')
    const { parts, problems } = findChapterParts(t, file(['Gen 20', 'Gen 21']), false)
    expect(problems).toEqual([])
    expect(parts['Gen 20'].start).toBe(0)
    expect(parts['Gen 21'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('finds Psalm 119 written in words or digits', () => {
    for (const text of ['Psalm one hundred and nineteen. Blessed are', 'Psalm 119. Blessed are']) {
      const t = transcript(text)
      const { parts, problems } = findChapterParts(t, file(['Ps 119']), false)
      expect(problems).toEqual([])
      expect(parts['Ps 119'].start).toBe(0)
    }
  })
})
