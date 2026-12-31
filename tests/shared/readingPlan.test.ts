import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import {
  addDays, behind, byMonth, chapterWords, isPlanDate, localDate, makePlan, moveUnread, normalizePlan, normalizePlanPrint, passagesText, passageText,
  planSections, readCount, readingDates, suggestedStart, tick, weekday, type ChapterWords, type PlanChoices, type ReadingPlan,
} from '../../src/shared/readingPlan'

let bible: ChapterWords[]
beforeAll(() => {
  const db = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
  bible = chapterWords(db.allVerses())
  db.close()
})
const choices = (order: PlanChoices['order'], freeDay: number | null = null, start = '2027-01-01'): PlanChoices => ({ order, start, freeDay })

/** Every verse a plan reads, as "book.chapter.verse", in the order given. */
const versesRead = (plan: ReadingPlan, testament?: 'old' | 'new') => {
  const size = new Map(bible.map(c => [`${c.bookId}.${c.chapter}`, c.verses.length]))
  return plan.days
    .flatMap(d => d.passages)
    .filter(p => !testament || p.bookId < 40 === (testament === 'old'))
    .flatMap(p =>
      Array.from({ length: p.to - p.from + 1 }, (_, i) => `${p.bookId}.${p.from + i}`).flatMap(c => {
        const [first, last] = p.verses ?? [1, size.get(c)!]
        return Array.from({ length: last - first + 1 }, (_, i) => `${c}.${first + i}`)
      }),
    )
}
const wordsIn = (plan: ReadingPlan) => {
  const at = new Map(bible.map(c => [`${c.bookId}.${c.chapter}`, c.verses]))
  return plan.days.map(d =>
    d.passages.reduce((n, p) => {
      for (let c = p.from; c <= p.to; c++) n += at.get(`${p.bookId}.${c}`)!.slice((p.verses?.[0] ?? 1) - 1, p.verses?.[1]).reduce((a, b) => a + b, 0)
      return n
    }, 0),
  )
}

describe('beginning at a place', () => {
  const from = (bookId: number, chapter: number, verse: number, freeDay: number | null = null) =>
    makePlan({ ...choices('straight', freeDay), begin: { bookId, chapter, verse } }, bible)

  it('reads on from that very verse to the end of the Bible, at the usual pace', () => {
    const { plan, minutes } = from(2, 12, 14)
    const every = bible.flatMap(c => c.verses.map((_, i) => `${c.bookId}.${c.chapter}.${i + 1}`))
    expect(versesRead(plan)).toEqual(every.slice(every.indexOf('2.12.14')))
    expect(plan.days[0].date).toBe('2027-01-01')
    expect(passagesText(plan.days[0])).toMatch(/^Exodus 12:14-51/)
    expect(plan.days.length).toBeGreaterThan(330)
    expect(plan.days.length).toBeLessThan(350)
    expect(minutes).toBe(11)
    expect(plan.begin).toEqual({ bookId: 2, chapter: 12, verse: 14 })
    expect(normalizePlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan)
    const words = wordsIn(plan)
    expect(Math.max(...words) / 200).toBeLessThan(18)
    expect(planSections(plan, true)[0].rows[0].passages[0]).toBe('Exodus 12:14-51')
  })
  it('is the usual plan from Genesis 1, and names a whole chapter by its number', () => {
    expect(from(1, 1, 1).plan.days).toEqual(makePlan(choices('straight'), bible).plan.days)
    expect(passagesText(from(2, 12, 1).plan.days[0])).toMatch(/^Exodus 12/)
    expect(passagesText(from(2, 12, 1).plan.days[0])).not.toContain(':')
  })
  it('works from every chapter, with or without a free day', () => {
    // Every seventh, and all of the last book, where the least is left.
    for (const [i, c] of bible.entries()) {
      if (i % 7 !== 0 && c.bookId !== 66) continue
      const { plan } = from(c.bookId, c.chapter, c.verses.length, i % 2 ? 0 : null)
      expect(versesRead(plan)[0]).toBe(`${c.bookId}.${c.chapter}.${c.verses.length}`)
      expect(versesRead(plan).at(-1)).toBe('66.22.21')
      expect(plan.days.every(d => d.passages.length > 0)).toBe(true)
    }
  })
  it('leaves the two testaments together as they are, and refuses a place that is not there', () => {
    const begin = { bookId: 2, chapter: 12, verse: 14 }
    expect(makePlan({ ...choices('together'), begin }, bible).plan).toEqual(makePlan(choices('together'), bible).plan)
    expect(() => from(2, 12, 52)).toThrow()
    const { plan } = from(66, 22, 1)
    for (const bad of [{ bookId: 2, chapter: 41, verse: 1 }, { bookId: 67, chapter: 1, verse: 1 }, { bookId: 2, chapter: 1 }, 'ex 12']) expect(normalizePlan({ ...plan, begin: bad })).toBeNull()
  })
})

describe('the readings, from the real Bible', () => {
  for (const order of ['together', 'straight'] as const) {
    for (const freeDay of [null, 0]) {
      it(`${order}, ${freeDay === null ? 'every day' : 'Sundays free'}: every verse once, in order, in even days`, () => {
        const { plan, minutes } = makePlan(choices(order, freeDay), bible)
        const every = bible.flatMap(c => c.verses.map((_, i) => `${c.bookId}.${c.chapter}.${i + 1}`))
        const read = order === 'straight' ? versesRead(plan) : [...versesRead(plan, 'old'), ...versesRead(plan, 'new')]
        expect(read).toEqual(every)
        expect(plan.days).toHaveLength(freeDay === null ? 365 : 313)
        const words = wordsIn(plan)
        expect(Math.max(...words) / 200).toBeLessThan(18)
        expect(Math.min(...words) / 200).toBeGreaterThan(6)
        expect(minutes).toBe(freeDay === null ? 11 : 13)
        expect(makePlan(choices(order, freeDay), bible).plan).toEqual(plan)
      })
    }
  }
  it('has both testaments every day, with only as many chapters cut in two as it takes', () => {
    for (const [freeDay, cut] of [[null, 105], [3, 53]] as const) {
      const { plan } = makePlan(choices('together', freeDay), bible)
      for (const d of plan.days) expect([d.passages.some(p => p.bookId < 40), d.passages.some(p => p.bookId >= 40)]).toEqual([true, true])
      expect(plan.days.flatMap(d => d.passages).filter(p => p.verses)).toHaveLength(cut * 2)
    }
  })
  it('begins and ends as people expect', () => {
    const together = makePlan(choices('together'), bible).plan
    expect(passagesText(together.days[0])).toBe('Genesis 1-2, Matthew 1')
    expect(passagesText(together.days[364])).toBe('Malachi 1-4, Revelation 22')
    expect(together.days.map(passagesText)).toEqual(expect.arrayContaining([expect.stringMatching(/Matthew 25:1-25$/)]))
    expect(passagesText(makePlan(choices('straight'), bible).plan.days[364])).toBe('Revelation 20-22')
  })
  it('names a book of one chapter by its name alone', () => {
    expect(passageText({ bookId: 65, from: 1, to: 1 })).toBe('Jude')
    expect(passageText({ bookId: 19, from: 23, to: 23 })).toBe('Psalms 23')
  })
})

describe('the dates', () => {
  it('end the year when no day is missed', () => {
    expect(makePlan(choices('straight'), bible).plan.days.at(-1)!.date).toBe('2027-12-31')
    expect(readingDates('2028-01-01', null, 365).at(-1)).toBe('2028-12-30') // a leap year
    for (let i = 0; i < 7; i++) expect(readingDates(addDays('2027-01-01', i), i, 313).at(-1)! <= addDays('2027-01-01', i + 365)).toBe(true)
  })
  it('never fall on the free day, also when it is the first', () => {
    expect(weekday('2027-01-03')).toBe(0)
    const dates = readingDates('2027-01-03', 0, 313)
    expect(dates[0]).toBe('2027-01-04')
    expect(dates.some(d => weekday(d) === 0)).toBe(false)
  })
  it('go on by one across both clock changes, and today is the day where the user is', () => {
    expect(readingDates('2027-03-13', null, 3)).toEqual(['2027-03-13', '2027-03-14', '2027-03-15'])
    expect(readingDates('2027-11-06', null, 3)).toEqual(['2027-11-06', '2027-11-07', '2027-11-08'])
    expect(localDate(new Date(2027, 2, 14, 23, 59))).toBe('2027-03-14')
    expect(localDate(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
  })
  it('suggest January 1', () => {
    expect(suggestedStart('2026-12-26')).toBe('2027-01-01')
    expect(suggestedStart('2027-01-01')).toBe('2027-01-01')
    expect(suggestedStart('2027-01-02')).toBe('2028-01-01')
  })
  it('must be real', () => {
    expect(['2027-02-29', '2028-02-29', '27-01-01', '', 5].map(isPlanDate)).toEqual([false, true, false, false, false])
  })
})

/** Psalms 1 to n from Friday, January 1, 2027. */
const psalms = (n: number, freeDay: number | null = null): ReadingPlan => ({
  ...choices('straight', freeDay),
  days: readingDates('2027-01-01', freeDay, n).map((date, i) => ({ date, passages: [{ bookId: 19, from: i + 1, to: i + 1 }], read: false })),
})
const list = (p: ReadingPlan) => p.days.map(d => `${d.date.slice(5)} ${d.passages[0].from}${d.read ? ' read' : ''}`)

describe('falling behind', () => {
  it('counts unread days before today, not today', () => {
    const plan = tick(psalms(10), '2027-01-02', true)
    expect(behind(plan, '2027-01-04').map(d => d.date)).toEqual(['2027-01-01', '2027-01-03'])
    expect(behind(plan, '2026-12-31')).toEqual([])
    expect(readCount(plan)).toBe(1)
  })
  it('moves the unread days to start today, in order, around days that were read', () => {
    let plan = psalms(6)
    for (const d of ['2027-01-01', '2027-01-03', '2027-01-06']) plan = tick(plan, d, true)
    expect(list(moveUnread(plan, '2027-01-05'))).toEqual(['01-01 1 read', '01-03 3 read', '01-05 2', '01-06 6 read', '01-07 4', '01-08 5'])
  })
  it('skips free days, also when today is one', () => {
    // Sundays free: January 3 and 10.
    expect(list(moveUnread(psalms(3, 0), '2027-01-10'))).toEqual(['01-11 1', '01-12 2', '01-13 3'])
    expect(list(moveUnread(psalms(3, 0), '2027-01-09'))).toEqual(['01-09 1', '01-11 2', '01-12 3'])
  })
  it('can take another free day from then on, and keeps what was read', () => {
    const plan = tick(psalms(5, 0), '2027-01-01', true)
    const moved = moveUnread(plan, '2027-01-04', 2) // Tuesdays: January 5
    expect(moved.freeDay).toBe(2)
    expect(list(moved)).toEqual(['01-01 1 read', '01-04 2', '01-06 3', '01-07 4', '01-08 5'])
    expect(moveUnread(plan, '2027-01-04', null).freeDay).toBeNull()
  })
  it('leaves nobody behind afterwards, and changes nothing once all is read', () => {
    expect(behind(moveUnread(psalms(6), '2027-03-01'), '2027-03-01')).toEqual([])
    const done = { ...psalms(3), days: psalms(3).days.map(d => ({ ...d, read: true })) }
    expect(moveUnread(done, '2027-02-01')).toEqual(done)
  })
})

describe('a kept plan', () => {
  it('is there and back unchanged', () => {
    const plan = tick(makePlan(choices('together', 6), bible).plan, '2027-01-04', true)
    expect(normalizePlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan)
  })
  it('is nothing when any part of it is damaged', () => {
    const p = psalms(3)
    const day = p.days[0]
    const bad = [
      null, 'x', {}, { ...p, days: [] }, { ...p, start: 'soon' }, { ...p, order: 'x' }, { ...p, freeDay: 7 }, { ...p, days: [null] }, { ...p, days: [day, day] },
      { ...p, days: [{ ...day, passages: [] }] }, { ...p, days: [{ ...day, passages: [{ bookId: 19, from: 1, to: 151 }] }] },
      { ...p, days: [{ ...day, passages: [{ bookId: 67, from: 1, to: 1 }] }] }, { ...p, days: [{ ...day, passages: [{ bookId: 19, from: 1, to: 1, verses: [3, 1] }] }] },
    ]
    for (const b of bad) expect(normalizePlan(b)).toBeNull()
  })
})

describe('what is printed', () => {
  it('has the dates by month, or day numbers by thirties', () => {
    const plan = psalms(40)
    expect(planSections(plan, false).map(s => [s.heading, s.rows.length])).toEqual([['January 2027', 31], ['February 2027', 9]])
    expect(planSections(plan, false)[0].rows[0]).toEqual({ when: 'Fri 1', passages: ['Psalms 1'] })
    expect(planSections(plan, true).map(s => s.heading)).toEqual(['Days 1-30', 'Days 31-40'])
    expect(planSections(plan, true)[1].rows[0]).toEqual({ when: '31', passages: ['Psalms 31'] })
  })
  it('is the same for a plan that was read ahead and moved', () => {
    for (const order of ['together', 'straight'] as const) {
      const plan = makePlan(choices(order, 0), bible).plan
      const moved = moveUnread(tick(tick(plan, '2027-01-05', true), '2027-03-20', true), '2027-02-01')
      for (const numbers of [true, false]) expect(planSections(moved, numbers)).toEqual(planSections(plan, numbers))
    }
  })
  it('checks what the window asks for', () => {
    expect(normalizePlanPrint({ title: 'x' })).toBeNull()
    expect(normalizePlanPrint({ plan: psalms(2), title: '  ', format: 'x' })).toMatchObject({ title: 'Bible reading plan', numbers: false, format: 'docx', open: true })
  })
  it('groups by month and year', () => {
    expect(byMonth(makePlan(choices('straight', null, '2027-06-15'), bible).plan.days).map(m => m.month)).toHaveLength(13)
  })
})
