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

  it('does not take a sentence-initial "I" for the heading of chapter 1 when its opening does not follow', () => {
    const t = transcript('Chapter 1. In the beginning God created the heaven and the earth. Here am I. I will go. Chapter 2. Words.')
    const opening = (key: string) => (key === 'Gen 1' ? 'In the beginning God created the heaven and the earth' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Gen 1', 'Gen 2']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Gen 1'].start).toBe(0)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('finds a chapter whose heading Whisper left out by its opening words, starting in the pause before them', () => {
    // As in Genesis 14: "…unto the Lord." then a pause where "Chapter 14" was read, then verse 1.
    const words = [
      ...'Chapter 13. And Abram went up out of Egypt, and built there an altar unto the Lord.'
        .split(' ')
        .map((word, i) => ({ word, start: i * 0.2, end: i * 0.2 + 0.15 })),
      ...'And it came to pass in the days of Amrafel, king of Shinar'.split(' ').map((word, i) => ({ word, start: 6 + i, end: 6.8 + i })),
    ]
    const t = { duration: 30, words }
    const opening = (key: string) => (key === 'Gen 14' ? 'And it came to pass in the days of Amraphel king of Shinar, Arioch king of Ellasar' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Gen 13', 'Gen 14']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Gen 14'].start).toBeCloseTo(3.5, 1)
    expect(parts['Gen 13'].end).toBe(parts['Gen 14'].start)
  })

  it('prefers a heading to an earlier chapter that opens with the same words', () => {
    // Exodus 13:1 and 14:1 are both "And the LORD spake unto Moses, saying"; the copy in 13 is further back than the
    // gap after a chapter's start, so only the heading for 14 keeps it from being taken.
    const t = transcript(
      'Chapter 13. These are the words of the chapter, more than a few of them, as chapters have. ' +
        'And the Lord spake unto Moses, saying, Speak unto the children of Israel. Words. ' +
        'Chapter 14. And the Lord spake unto Moses, saying, Speak unto the children of Israel. Words.',
    )
    const opening = (key: string) => (key === 'Exod 14' ? 'And the LORD spake unto Moses, saying, Speak unto the children of Israel' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Exod 13', 'Exod 14']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Exod 14'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('passes over a heading Whisper made up, which the chapter opening does not follow', () => {
    // Genesis: "…knowing good and evil. Chapter 4 And when the woman saw" is 3:6; chapter 4 opens "And Adam knew Eve".
    const t = transcript('Chapter 3. Now the serpent. Chapter 4 And when the woman saw. Words. Chapter 4 And Adam knew Eve his wife; and she conceived, and bare Cain, and said.')
    const opening = (key: string) => (key === 'Gen 4' ? 'And Adam knew Eve his wife; and she conceived, and bare Cain' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Gen 3', 'Gen 4']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Gen 4'].start).toBeCloseTo(at(t, 'Chapter', 2) - LEAD, 1)
  })

  it('confirms a psalm heading when its title comes before verse 1', () => {
    // "Psalm 38. A Psalm of David, to bring to remembrance. O LORD, rebuke me not…"; Whisper also wrote a stray "38." in Psalm 37.
    const t = transcript(
      'Psalm 37. Fret not thyself. 38. Rest in the Lord, and wait. Words. ' +
        'Psalm 38. A Psalm of David, to bring to remembrance. O Lord, rebuke me not in thy wrath, neither chasten me in thy hot displeasure.',
    )
    const opening = (key: string) => (key === 'Ps 38' ? 'O LORD, rebuke me not in thy wrath: neither chasten me' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Ps 37', 'Ps 38']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Ps 38'].start).toBeCloseTo(at(t, 'Psalm', 1) - LEAD, 1)
  })

  it('tells apart a chapter opening from a verse that begins much the same', () => {
    // Leviticus 16:2 begins much like 17:1; sixteen words differ where ten do not.
    const t = transcript(
      'Chapter 16. And the Lord spake unto Moses after the death of the two sons of Aaron when they offered before the Lord and died. ' +
        'And the Lord spake unto Moses, Speak unto Aaron thy brother, that he come not at all times into the holy place.',
    )
    const opening = (key: string) =>
      key === 'Lev 17' ? 'And the LORD spake unto Moses, saying, Speak unto Aaron, and unto his sons, and unto all the children of Israel' : undefined
    const { problems } = findChapterParts(t, file(['Lev 16', 'Lev 17']), false, opening)
    expect(problems).toEqual(['Lev 17: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('confirms a heading when Whisper got only most of the opening right', () => {
    // As Whisper wrote Psalm 38: "my wrath", "chasing", "hottest".
    const t = transcript(
      'Psalm 37. Fret not thyself because of evildoers. Words of the song. ' +
        '38 O Lord, rebuke me not in my wrath, neither chasing me in thy hottest pleasure, for thine arrows stick fast in me.',
    )
    const opening = (key: string) =>
      key === 'Ps 38' ? 'O LORD, rebuke me not in thy wrath: neither chasten me in thy hot displeasure. For thine arrows stick fast in me' : undefined
    const { parts, problems } = findChapterParts(t, file(['Ps 37', 'Ps 38']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Ps 38'].start).toBeCloseTo(at(t, '38') - LEAD, 1)
  })

  it('confirms a heading when Whisper got the first word of the opening wrong', () => {
    // Psalm 44:1 "We have heard with our ears" came out "Yea, have heard…"; a stray "44." came earlier, at Psalm 42:2.
    const t = transcript(
      'Psalm 42. As the hart panteth. 44. My soul thirsteth for God. Words. ' +
        '44. Yea, have heard with our ears, O God, our fathers have told us what work thou didst in their days.',
    )
    const opening = (key: string) =>
      key === 'Ps 44' ? 'We have heard with our ears, O God, our fathers have told us, what work thou didst in their days' : undefined
    const { parts, problems } = findChapterParts(t, file(['Ps 42', 'Ps 44']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Ps 44'].start).toBeCloseTo(at(t, '44.', 1) - LEAD, 1)
  })

  it("ends a file's last chapter where the next chapter is read too", () => {
    // File 029, "1 Samuel Ch. 18 - 25", goes on to read chapter 26, which the next file reads again.
    const t = transcript(
      'Chapter 25 And Samuel died; and all the Israelites were gathered together. Words. ' +
        'Chapter 26 And the Ziphites came unto Saul to Gibeah, saying, Doth not David hide himself in the hill.',
    )
    const opening = (key: string) =>
      key === '1Sam 26' ? 'And the Ziphites came unto Saul to Gibeah, saying, Doth not David hide himself in the hill of Hachilah' : undefined
    const { parts, problems } = findChapterParts(t, file(['1Sam 25']), false, opening)
    expect(problems).toEqual([])
    expect(parts['1Sam 25'].end).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it("ends a file's last chapter where the next recorded chapter is read too, skipping one the reading leaves out", () => {
    // 2 Chronicles 3 is followed by 5 in the recording.
    const t = transcript(
      'Chapter 3 And Solomon began to build the house of the Lord. Words. ' +
        'Chapter 5 Thus all the work that Solomon made for the house of the Lord was finished, and Solomon brought in.',
    )
    const opening = (key: string) =>
      key === '2Chr 5' ? 'Thus all the work that Solomon made for the house of the LORD was finished, and Solomon brought in' : undefined
    const { parts, problems } = findChapterParts(t, file(['2Chr 3']), false, opening)
    expect(problems).toEqual([])
    expect(parts['2Chr 3'].end).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('reads a number with no full stop when the chapter opening follows it', () => {
    const t = transcript('Chapter 15. Words of the chapter go here, and more of them. 16 Then went Samson to Gaza, and saw there an harlot, and went in unto her.')
    const opening = (key: string) => (key === 'Judg 16' ? 'Then went Samson to Gaza, and saw there an harlot, and went in unto her.' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Judg 15', 'Judg 16']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Judg 16'].start).toBeCloseTo(at(t, '16') - LEAD, 1)
  })

  it('does not take a number with no full stop alone for a heading', () => {
    const t = transcript('Chapter 15. And he slew 16 men of them. Words.')
    const { problems } = findChapterParts(t, file(['Judg 15', 'Judg 16']), false)
    expect(problems).toEqual(['Judg 16: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('starts a chapter found by its opening at the wrong number Whisper wrote before it', () => {
    // Psalm 43 came out as "41. Judge me, O God…".
    const t = transcript('Psalm 42. As the hart panteth after the water brooks, so panteth my soul. 41. Judge me, O God, and plead my cause against an ungodly nation.')
    const opening = (key: string) => (key === 'Ps 43' ? 'Judge me, O God, and plead my cause against an ungodly nation' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Ps 42', 'Ps 43']), false, opening)
    expect(problems).toEqual([])
    expect(parts['Ps 43'].start).toBeCloseTo(at(t, '41.') - LEAD, 1)
  })

  it('does not start a chapter within the first words of the one before', () => {
    // Amos 7:1 and 8:1 both begin "Thus hath the Lord GOD shewed unto me".
    // Chapter 8's whole opening comes right after chapter 7's heading, and nowhere else.
    const t = transcript('Chapter 7 Thus hath the Lord God shewed unto me, and behold a basket of summer fruit. Words.')
    const opening = (key: string) => (key === 'Amos 8' ? 'Thus hath the Lord GOD shewed unto me: and behold a basket of summer fruit' : undefined)
    const { problems } = findChapterParts(t, file(['Amos 7', 'Amos 8']), false, opening)
    expect(problems).toEqual(['Amos 8: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('looks for a missing heading by its opening words only before the next chapter heading', () => {
    // Chapter 14 is missing, heading and opening both; chapter 15 has the same opening, and must not be taken for 14.
    const t = transcript(
      'Chapter 13. These are the words of the chapter, more than a few of them, as chapters have. ' +
        'Chapter 15. And the Lord spake unto Moses, saying, Go.',
    )
    const opening = (key: string) => (key === 'Exod 14' || key === 'Exod 15' ? 'And the LORD spake unto Moses, saying, Go' : undefined)
    const { parts, problems } = findChapterParts(t, file(['Exod 13', 'Exod 14', 'Exod 15']), false, opening)
    expect(problems).toEqual(['Exod 14: announcement not found in bible_001_kjv_64kb.mp3'])
    expect(parts['Exod 15'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })

  it('takes the next chapter in the file, not the next number, as the end of the search for a missing heading', () => {
    // 2 Chronicles 4 is not in the recording: 3 is followed by 5, whose text opens as 3 does.
    const t = transcript(
      'Chapter 2. These are the words of the chapter, more than a few of them, as chapters have. ' +
        'Chapter 5. And the Lord spake unto Moses, saying, Go.',
    )
    const opening = (key: string) => (key === '2Chr 3' || key === '2Chr 5' ? 'And the LORD spake unto Moses, saying, Go' : undefined)
    const { parts, problems } = findChapterParts(t, file(['2Chr 2', '2Chr 3', '2Chr 5']), false, opening)
    expect(problems).toEqual(['2Chr 3: announcement not found in bible_001_kjv_64kb.mp3'])
    expect(parts['2Chr 5'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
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
