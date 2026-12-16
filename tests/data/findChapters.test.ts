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

  it('reads Roman numerals, as Whisper writes "CHAPTER IX."', () => {
    const t = transcript('CHAPTER I. Paul and Timotheus. CHAPTER II. If there be. Chapter IX. Words.')
    const { parts, problems } = findChapterParts(t, file(['Gen 1', 'Gen 2', 'Gen 9']), false)
    expect(problems).toEqual([])
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'CHAPTER', 1) - LEAD, 1)
    expect(parts['Gen 9'].start).toBeCloseTo(at(t, 'Chapter') - LEAD, 1)
  })

  it('reads a number alone at the start of a sentence or file, where Whisper dropped "Psalm" or "Chapter"', () => {
    const t = transcript('81. Sing aloud unto God. 82. God standeth in the congregation. XXIX. Words.')
    const { parts, problems } = findChapterParts(t, file(['Ps 81', 'Ps 82', 'Ps 29']), false)
    expect(problems).toEqual([])
    expect(parts['Ps 81'].start).toBe(0)
    expect(parts['Ps 82'].start).toBeCloseTo(at(t, '82.') - LEAD, 1)
    expect(parts['Ps 29'].start).toBeCloseTo(at(t, 'XXIX.') - LEAD, 1)
  })

  it('does not take a number inside a sentence, or the pronoun "I", as a heading', () => {
    const t = transcript('Chapter 1. He lived 2 years. Here am I. I will go. Chapter 2. Words.')
    const { parts } = findChapterParts(t, file(['Gen 1', 'Gen 2']), false)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('finds a chapter whose heading Whisper left out by its opening words, starting in the pause before them', () => {
    // As in Genesis 14: "…unto the Lord." then a pause where "Chapter 14" was read, then verse 1.
    const words = [
      { word: 'Chapter', start: 0, end: 0.5 },
      { word: '13.', start: 0.6, end: 1 },
      { word: 'unto', start: 2, end: 2.5 },
      { word: 'the', start: 2.6, end: 3 },
      { word: 'Lord.', start: 3.1, end: 3.5 },
      ...'And it came to pass in the days of Amrafel, king of Shinar'.split(' ').map((word, i) => ({ word, start: 6 + i, end: 6.8 + i })),
    ]
    const t = { duration: 30, words }
    const opening = (key: string) => (key === 'Gen 14' ? 'And it came to pass in the days of Amraphel king of Shinar, Arioch king of Ellasar' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Gen 13', 'Gen 14']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Gen 14'].start).toBeCloseTo(3.6, 1)
    expect(parts['Gen 13'].end).toBe(parts['Gen 14'].start)
  })

  it('does not take a chapter whose opening only shares its first words', () => {
    // Leviticus 12 and 13 both begin "And the LORD spake unto Moses…"; 13 adds "and unto Aaron".
    const t = transcript('Chapter 12. And the Lord spake unto Moses, saying, Speak unto the children of Israel. Words.')
    const opening = (key: string) => (key === 'Lev 13' ? 'And the LORD spake unto Moses and unto Aaron, saying, When a man shall have' : undefined)
    const { problems } = findChapterParts(t, file(['Lev 12', 'Lev 13']), false, opening)
    expect(problems).toEqual(['Lev 13: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('does not search ahead by the book name, so a missed chapter 1 cannot hide the chapters after it', () => {
    // Philippians: "CHAPTER I." once went unread, and "Now ye Philippians" in 4:15 was taken for chapter 1.
    const t = transcript('CHAPTER Y. Paul and Timotheus. Chapter 2 If there be. Chapter 3 Finally. Chapter 4 Now ye Philippians, know.')
    const { parts, problems } = findChapterParts(t, file(['Phil 1', 'Phil 2', 'Phil 3', 'Phil 4']), false)
    expect(problems).toEqual(['Phil 1: announcement not found in bible_001_kjv_64kb.mp3'])
    expect(Object.keys(parts)).toEqual(['Phil 2', 'Phil 3', 'Phil 4'])
  })

  it('starts a carried-over chapter at the first word when Whisper wrote no LibriVox notice', () => {
    const t = transcript('And it shall be. Chapter 26. And it shall be.', 15)
    const { parts } = findChapterParts(t, file(['Deut 25', 'Deut 26']), true)
    expect(parts['Deut 25'].start).toBeCloseTo(15 - LEAD, 1)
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
