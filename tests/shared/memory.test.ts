import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { createIndex } from '../../src/shared/bibleIndex'
import { verseWords } from '../../src/shared/handout'
import {
  addMemory, answerMemory, dueLater, dueNow, dueText, hidingSteps, knewIt, normalizeCards, normalizeMemory, notYet, removeMemory, type MemoryVerse,
} from '../../src/shared/memory'
import type { VerseSpan } from '../../src/shared/types'

const db = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
afterAll(() => db.close())
const index = createIndex(db.verseCounts())
const span = (bookId: number, startChapter: number, startVerse: number, endVerse = startVerse, endChapter = startChapter): VerseSpan => ({ bookId, startChapter, startVerse, endChapter, endVerse })
const JOHN_3_16 = span(43, 3, 16)
const texts = (s: VerseSpan) => db.getVerses(s).map(v => ({ key: `${v.bookId}.${v.chapter}.${v.verse}`, text: v.text }))
/** The words of each step, in place of their ids. */
const words = (s: VerseSpan) => {
  const verses = texts(s)
  return hidingSteps(verses).map(step =>
    step.map(id => {
      const [key, at] = id.split('/')
      return verseWords(verses.find(v => v.key === key)!.text)[Number(at) - 1].word
    }),
  )
}

describe('hiding the words', () => {
  it('hides every word once, nearly as many at each of five steps', () => {
    for (const s of [JOHN_3_16, span(19, 23, 1, 6), span(1, 1, 1), span(17, 8, 9), span(40, 5, 48, 1, 6), span(23, 8, 1)]) {
      const steps = hidingSteps(texts(s))
      const all = texts(s).flatMap(v => verseWords(v.text).map(w => `${v.key}/${w.at}`))
      expect(steps).toHaveLength(5)
      expect(steps.flat().sort()).toEqual([...all].sort())
      const sizes = steps.map(x => x.length)
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
      expect(hidingSteps(texts(s))).toEqual(steps)
    }
  })
  it('starts with the telling words and ends with the small ones', () => {
    const steps = words(JOHN_3_16)
    expect([...steps[0], ...steps[1]]).toEqual(expect.arrayContaining(['loved', 'world', 'begotten', 'everlasting', 'perish']))
    for (const small of ['the', 'he', 'that', 'in', 'not']) expect([...steps[0], ...steps[1]]).not.toContain(small)
  })
  it('spreads the first words through the passage', () => {
    const verses = hidingSteps(texts(span(19, 23, 1, 6)))[0].map(id => id.split('/')[0])
    expect(new Set(verses).size).toBe(6)
  })
  it('has fewer steps for a verse of a few words', () => {
    const verse = (text: string) => [{ key: '1.1.1', text }]
    expect(hidingSteps(verse('Jesus wept.'))).toHaveLength(2)
    expect(hidingSteps(verse('Rejoice evermore, ye all.'))).toHaveLength(4)
    expect(hidingSteps(verse('Amen.'))).toEqual([['1.1.1/1']])
    expect(hidingSteps(verse(''))).toEqual([])
  })
})

describe('when a verse comes back', () => {
  const fresh: MemoryVerse = { ...JOHN_3_16, stage: 0, due: '2027-01-01' }
  it('waits longer each time it is known on the day', () => {
    let v = fresh
    const waits: number[] = []
    for (let i = 0; i < 9; i++) {
      const today = v.due
      v = knewIt(v, today)
      waits.push((Date.parse(v.due) - Date.parse(today)) / 86_400_000)
    }
    expect(waits).toEqual([1, 3, 7, 14, 30, 60, 120, 120, 120])
  })
  it('starts again after Not yet', () => {
    const v = notYet({ ...fresh, stage: 5 }, '2027-03-09')
    expect(v).toMatchObject({ stage: 0, due: '2027-03-10' })
    expect(knewIt(v, '2027-03-10').due).toBe('2027-03-11')
  })
  it('gives the same wait again when it is practiced early, however often', () => {
    let v = knewIt(knewIt(knewIt(fresh, '2027-01-01'), '2027-01-02'), '2027-01-05')
    expect(v.due).toBe('2027-01-12')
    for (let i = 0; i < 5; i++) v = knewIt(v, '2027-01-06')
    expect(v).toMatchObject({ stage: 3, due: '2027-01-13' })
    expect(knewIt(v, '2027-01-13').due).toBe('2027-01-27')
    // On the day it was missed, too.
    expect(knewIt(notYet(fresh, '2027-01-01'), '2027-01-01')).toMatchObject({ stage: 0, due: '2027-01-02' })
    // After the longest wait it is still the longest.
    expect(knewIt({ ...fresh, stage: 7, due: '2027-06-01' }, '2027-02-01').due).toBe('2027-06-01')
  })
  it('counts from the day it is practiced when that is late, and over the clock changes and the new year', () => {
    expect(knewIt({ ...fresh, stage: 2 }, '2027-02-20').due).toBe('2027-02-27')
    expect(knewIt({ ...fresh, stage: 1, due: '2027-03-13' }, '2027-03-13').due).toBe('2027-03-16')
    expect(knewIt({ ...fresh, stage: 1, due: '2027-11-06' }, '2027-11-06').due).toBe('2027-11-09')
    expect(knewIt({ ...fresh, stage: 1, due: '2027-12-30' }, '2027-12-30').due).toBe('2028-01-02')
  })
  it('says when', () => {
    expect(['2027-01-01', '2027-01-06', '2027-01-07', '2027-01-10', '2027-03-03', '2028-01-02'].map(d => dueText(d, '2027-01-05'))).toEqual([
      'today', 'tomorrow', 'in 2 days', 'in 5 days', 'March 3', 'January 2, 2028',
    ])
  })
})

describe('the list', () => {
  const add = (list: MemoryVerse[], ...spans: VerseSpan[]) => addMemory(list, spans, index, '2027-01-01')
  it('adds passages, due today, and never one twice', () => {
    const one = add([], JOHN_3_16, span(19, 23, 1, 6))
    expect(one.message).toBe('Added to your memory verses: John 3:16, Psalms 23:1-6.')
    expect(one.list).toEqual([{ ...JOHN_3_16, stage: 0, due: '2027-01-01' }, { ...span(19, 23, 1, 6), stage: 0, due: '2027-01-01' }])
    const again = add(one.list, JOHN_3_16)
    expect(again.message).toBe('John 3:16 is already in your list.')
    expect(again.list).toBe(one.list)
  })
  it('takes up to 12 verses, also over two chapters', () => {
    expect(add([], span(43, 3, 1, 12)).list).toHaveLength(1)
    expect(add([], span(43, 3, 1, 13))).toEqual({ list: [], message: 'John 3:1-13 is too long. Choose up to 12 verses at a time.' })
    // John 3 has 36 verses, so seven of them and five or six more.
    expect(add([], span(43, 3, 30, 5, 4)).list).toHaveLength(1)
    expect(add([], span(43, 3, 30, 6, 4)).list).toHaveLength(0)
  })
  it('puts the longest overdue first, then what comes soonest', () => {
    const list = [
      { ...span(45, 5, 8), stage: 1, due: '2027-01-05' }, { ...JOHN_3_16, stage: 1, due: '2027-01-02' }, { ...span(1, 1, 1), stage: 1, due: '2027-01-05' },
      { ...span(45, 8, 28), stage: 1, due: '2027-02-01' }, { ...span(45, 6, 23), stage: 1, due: '2027-01-06' },
    ]
    expect(dueNow(list, '2027-01-05').map(v => v.bookId)).toEqual([43, 1, 45])
    expect(dueLater(list, '2027-01-05').map(v => v.startChapter)).toEqual([6, 8])
  })
  it('answers and removes one passage only', () => {
    const { list } = add([], JOHN_3_16, span(45, 5, 8))
    const answered = answerMemory(list, JOHN_3_16, true, '2027-01-01')
    expect(answered.map(v => v.due)).toEqual(['2027-01-02', '2027-01-01'])
    expect(removeMemory(answered, JOHN_3_16)).toEqual([list[1]])
  })
})

describe('what was kept or sent', () => {
  const good = { ...JOHN_3_16, stage: 2, due: '2027-01-01' }
  it('is read back unchanged, or not at all', () => {
    expect(normalizeMemory(JSON.parse(JSON.stringify([good])))).toEqual([good])
    expect(normalizeMemory([])).toEqual([])
    for (const bad of [{ stage: -1 }, { stage: 8 }, { stage: 1.5 }, { due: 'soon' }, { bookId: 67 }, { bookId: 0 }, { startChapter: 22, endChapter: 22 }, { startVerse: 17 }, { endChapter: 2 }])
      expect(normalizeMemory([good, { ...good, ...bad }]), JSON.stringify(bad)).toBeNull()
    expect(normalizeMemory({})).toBeNull()
    expect(normalizeMemory([null])).toBeNull()
  })
  it('asks for cards in Bible order', () => {
    expect(normalizeCards({ verses: [span(45, 5, 8), JOHN_3_16], format: 'pdf', open: true })).toEqual({ verses: [JOHN_3_16, span(45, 5, 8)], format: 'pdf', open: true })
    for (const bad of [null, {}, { verses: [], format: 'pdf' }, { verses: [JOHN_3_16], format: 'exe' }, { verses: [{}], format: 'pdf' }]) expect(normalizeCards(bad)).toBeNull()
  })
})
