# Yearly Reading Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Read the whole Bible in a year with a plan the app keeps, and print a clean copy of it for the class.

**Architecture:** What a plan is (sharing out the chapters, dates, falling behind, what is printed) is pure shared code. The main process counts the Bible's words, makes plans, keeps the one being followed in the user's database and writes the Word and PDF files. A third tab in Lists follows it.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3, docx, pdfkit, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-reading-plan-design.md`

The code of Tasks 1 to 3 and its tests were run in a copy of the project while this plan was written: types clean, all tests passing, and the printed pages looked at as PDF and in Microsoft Word. The window has not been seen on a screen, and Task 4's test has not been run.

## Global Constraints

- The same choices always give the same readings: every verse of the Bible once, 365 readings, or 313 with a free day.
- A kept plan holds its own readings and dates. Nothing recalculates them.
- Opening a reading never changes the display, Recent or a tick.
- A printed plan never shows what was read, and has the dates the plan began with.
- Dates are `YYYY-MM-DD` calendar days; today is the day in the computer's own time zone.
- **Export…** and **Handout…** give the same files as before.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/readingPlan.test.ts`. Types: `npm run typecheck`.

---

### Task 1: The plan itself

**Files:** Create `src/shared/readingPlan.ts`; test `tests/shared/readingPlan.test.ts`.

**Interfaces — Produces:** `PlanChoices`, `PlanPassage`, `PlanDay`, `ReadingPlan`, `MadePlan`, `PlanPrintRequest`, `PlanSection`, `chapterWords(rows)`, `makePlan(choices, bible)`, `readingDates`, `localDate`, `suggestedStart`, `behind`, `tick`, `moveUnread`, `byMonth`, `passageText`, `passagesText`, `planSections(plan, numbers)`, `normalizeChoices`, `normalizePlan`, `normalizePlanPrint`.

- [ ] **Step 1: Write the failing test** `tests/shared/readingPlan.test.ts`

```ts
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
```

- [ ] **Step 2:** Run it — expect FAIL: module not found.
- [ ] **Step 3: Write** `src/shared/readingPlan.ts`

```ts
import { bookById } from './books'
import type { LessonExportFormat } from './lessonExport'
import type { VerseRow } from './search'

/** together: a passage from the Old and the New Testament every day. straight: Genesis to Revelation. */
export type PlanOrder = 'together' | 'straight'

export interface PlanChoices {
  order: PlanOrder
  /** YYYY-MM-DD, as every date here: a calendar day, never a moment, so daylight saving time cannot shift it. */
  start: string
  /** The weekday without a reading, 0 for Sunday; null to read every day. */
  freeDay: number | null
}

/** Whole chapters of one book, or with verses, part of one chapter. */
export interface PlanPassage {
  bookId: number
  from: number
  to: number
  verses?: [first: number, last: number]
}

export interface PlanDay {
  date: string
  passages: PlanPassage[]
  read: boolean
}

/** A plan holds its own readings, so a later version of the app cannot change one that is being followed. */
export interface ReadingPlan extends PlanChoices {
  /** By date. */
  days: PlanDay[]
}

export interface MadePlan {
  plan: ReadingPlan
  /** To read a day's passages at an ordinary pace, on average. */
  minutes: number
}

export interface PlanPrintRequest {
  plan: ReadingPlan
  title: string
  /** Day numbers in place of dates. */
  numbers: boolean
  format: LessonExportFormat
  open: boolean
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
] as const
export const DEFAULT_PLAN_TITLE = 'Bible reading plan'
export const PLAN_TITLE_MAX = 100
const WORDS_A_MINUTE = 200
const FIRST_NEW_TESTAMENT = 40

// Dates

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`)
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export const isPlanDate = (x: unknown): x is string =>
  typeof x === 'string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(x) && !Number.isNaN(utc(x)) && toDate(utc(x)) === x
export const addDays = (date: string, n: number) => toDate(utc(date) + n * 86_400_000)
export const weekday = (date: string) => new Date(utc(date)).getUTCDay()
/** The calendar day where the user is. */
export const localDate = (now: Date) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-')
/** "January 1", or with a year "January 1, 2027". */
export function dateText(date: string, year = false): string {
  const [y, m, d] = date.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}${year ? `, ${y}` : ''}`
}
/** Today when it is January 1, otherwise the next January 1. */
export const suggestedStart = (today: string) => (today.endsWith('-01-01') ? today : `${Number(today.slice(0, 4)) + 1}-01-01`)

/** The next `count` reading days from a date on, without the free weekday and the days in `taken`. */
export function readingDates(from: string, freeDay: number | null, count: number, taken: ReadonlySet<string> = new Set()): string[] {
  const out: string[] = []
  for (let date = from; out.length < count; date = addDays(date, 1)) if (weekday(date) !== freeDay && !taken.has(date)) out.push(date)
  return out
}

// Sharing out the Bible

export interface ChapterWords {
  bookId: number
  chapter: number
  /** Words in each verse. */
  verses: number[]
}

export function chapterWords(rows: VerseRow[]): ChapterWords[] {
  const out: ChapterWords[] = []
  for (const [bookId, chapter, , text] of rows) {
    const last = out.at(-1)
    if (last?.bookId !== bookId || last.chapter !== chapter) out.push({ bookId, chapter, verses: [] })
    out.at(-1)!.verses.push(text.split(/\s+/).filter(Boolean).length)
  }
  return out
}

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)

interface Piece {
  passage: PlanPassage
  words: number
}
const wholeChapter = (c: ChapterWords): Piece => ({ passage: { bookId: c.bookId, from: c.chapter, to: c.chapter }, words: sum(c.verses) })

/** The chapters, the longest cut in two where there are fewer than days. */
function pieces(chapters: ChapterWords[], days: number): Piece[] {
  const missing = Math.max(0, days - chapters.length)
  const cut = new Set([...chapters].sort((a, b) => sum(b.verses) - sum(a.verses)).slice(0, missing))
  return chapters.flatMap(c => {
    if (!cut.has(c)) return [wholeChapter(c)]
    const total = sum(c.verses)
    let last = 0
    let words = 0
    while (words < total / 2) words += c.verses[last++]
    const part = (first: number, to: number, n: number): Piece => ({ passage: { bookId: c.bookId, from: c.chapter, to: c.chapter, verses: [first, to] }, words: n })
    return [part(1, last, words), part(last + 1, c.verses.length, total - words)]
  })
}

/** More pieces than this are never read in one day. */
const MOST_IN_A_DAY = 14

/** Cuts the pieces, in order, into days as equal in words as can be: the least sum of squared differences. */
function share(all: Piece[], days: number): Piece[][] {
  const upTo = [0]
  for (const p of all) upTo.push(upTo.at(-1)! + p.words)
  const target = upTo.at(-1)! / days
  // cost[j]: the best for the days so far when they hold the first j pieces.
  let cost = new Float64Array(all.length + 1).fill(Infinity)
  cost[0] = 0
  const starts: Int32Array[] = []
  for (let day = 1; day <= days; day++) {
    const next = new Float64Array(all.length + 1).fill(Infinity)
    const start = new Int32Array(all.length + 1)
    for (let j = day; j <= all.length - (days - day); j++) {
      for (let i = Math.max(day - 1, j - MOST_IN_A_DAY); i < j; i++) {
        const c = cost[i] + (upTo[j] - upTo[i] - target) ** 2
        if (c < next[j]) {
          next[j] = c
          start[j] = i
        }
      }
    }
    starts.push(start)
    cost = next
  }
  if (cost[all.length] === Infinity) throw new Error('The Bible text cannot be shared out over a year.')
  const out: Piece[][] = []
  for (let day = days - 1, end = all.length; day >= 0; day--) {
    out.unshift(all.slice(starts[day][end], end))
    end = starts[day][end]
  }
  return out
}

/** A day's pieces as passages: chapters of a book that follow each other become one. */
function join(day: Piece[]): PlanPassage[] {
  const out: PlanPassage[] = []
  for (const { passage: p } of day) {
    const last = out.at(-1)
    if (last && last.bookId === p.bookId && !last.verses && !p.verses && last.to + 1 === p.from) last.to = p.to
    else out.push({ ...p })
  }
  return out
}

/** The same choices always give the same plan. */
export function makePlan(choices: PlanChoices, bible: ChapterWords[]): MadePlan {
  const count = choices.freeDay === null ? 365 : 313
  const part = (chapters: ChapterWords[]) => share(pieces(chapters, count), count)
  const parts =
    choices.order === 'straight'
      ? [part(bible)]
      : [part(bible.filter(c => c.bookId < FIRST_NEW_TESTAMENT)), part(bible.filter(c => c.bookId >= FIRST_NEW_TESTAMENT))]
  const dates = readingDates(choices.start, choices.freeDay, count)
  const { order, start, freeDay } = choices
  return {
    plan: { order, start, freeDay, days: dates.map((date, i) => ({ date, passages: parts.flatMap(p => join(p[i])), read: false })) },
    minutes: Math.round(sum(bible.map(c => sum(c.verses))) / count / WORDS_A_MINUTE),
  }
}

export function passageText(p: PlanPassage): string {
  const book = bookById(p.bookId)
  if (p.verses) return `${book.name} ${p.from}:${p.verses[0]}-${p.verses[1]}`
  if (book.chapters === 1) return book.name
  return p.from === p.to ? `${book.name} ${p.from}` : `${book.name} ${p.from}-${p.to}`
}
export const passagesText = (day: PlanDay) => day.passages.map(passageText).join(', ')

// Following it

export const readCount = (plan: ReadingPlan) => plan.days.filter(d => d.read).length
export const behind = (plan: ReadingPlan, today: string) => plan.days.filter(d => !d.read && d.date < today)
export const tick = (plan: ReadingPlan, date: string, read: boolean): ReadingPlan => ({
  ...plan,
  days: plan.days.map(d => (d.date === date ? { ...d, read } : d)),
})

/** Gives the unread readings, in order, the reading days from today on. Days already read keep their dates. */
export function moveUnread(plan: ReadingPlan, today: string): ReadingPlan {
  const read = plan.days.filter(d => d.read)
  const unread = plan.days.filter(d => !d.read)
  const dates = readingDates(today, plan.freeDay, unread.length, new Set(read.map(d => d.date)))
  return { ...plan, days: [...read, ...unread.map((d, i) => ({ ...d, date: dates[i] }))].sort((a, b) => (a.date < b.date ? -1 : 1)) }
}

/** The days under month headings, "January 2027". */
export function byMonth(days: PlanDay[]): { month: string; days: PlanDay[] }[] {
  const out: { month: string; days: PlanDay[] }[] = []
  for (const day of days) {
    const [y, m] = day.date.split('-').map(Number)
    const month = `${MONTHS[m - 1]} ${y}`
    if (out.at(-1)?.month !== month) out.push({ month, days: [] })
    out.at(-1)!.days.push(day)
  }
  return out
}

// What comes from the window or the database

const isCount = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= max

export function normalizeChoices(raw: unknown): PlanChoices | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { order, start, freeDay } = raw as Record<string, unknown>
  if ((order !== 'together' && order !== 'straight') || !isPlanDate(start)) return null
  if (freeDay !== null && !(Number.isInteger(freeDay) && (freeDay as number) >= 0 && (freeDay as number) <= 6)) return null
  return { order, start, freeDay: freeDay as number | null }
}

function normalizePassage(raw: unknown): PlanPassage | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, from, to, verses } = raw as Record<string, unknown>
  if (!isCount(bookId, 66)) return null
  const book = bookById(bookId)
  if (!isCount(from, book.chapters) || !isCount(to, book.chapters) || to < from) return null
  if (verses === undefined) return { bookId: book.id, from, to }
  if (!Array.isArray(verses) || !isCount(verses[0], 200) || !isCount(verses[1], 200) || verses[1] < verses[0] || from !== to) return null
  return { bookId: book.id, from, to, verses: [verses[0], verses[1]] }
}

/** A kept plan, or null when any part of it cannot be read: half a plan would leave out readings unnoticed. */
export function normalizePlan(raw: unknown): ReadingPlan | null {
  const choices = normalizeChoices(raw)
  const list = (raw as { days?: unknown } | null)?.days
  if (!choices || !Array.isArray(list) || list.length === 0 || list.length > 366) return null
  const days: PlanDay[] = []
  for (const d of list as ({ date?: unknown; passages?: unknown; read?: unknown } | null)[]) {
    const passages = Array.isArray(d?.passages) ? d.passages.map(normalizePassage) : []
    if (!d || !isPlanDate(d.date) || passages.length === 0 || passages.includes(null)) return null
    days.push({ date: d.date, passages: passages as PlanPassage[], read: d.read === true })
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1))
  return new Set(days.map(d => d.date)).size === days.length ? { ...choices, days } : null
}

export const planTitle = (raw: unknown) => (typeof raw === 'string' && raw.trim().slice(0, PLAN_TITLE_MAX)) || DEFAULT_PLAN_TITLE

export function normalizePlanPrint(raw: unknown): PlanPrintRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const plan = normalizePlan(r.plan)
  return plan && { plan, title: planTitle(r.title), numbers: r.numbers === true, format: r.format === 'pdf' ? 'pdf' : 'docx', open: r.open !== false }
}

// The printed plan

export interface PlanSection {
  heading: string
  rows: { when: string; passages: string[] }[]
}

const DAYS_A_SECTION = 30

/** What is printed. It never tells what was read; a plan that was moved has the dates it began with. */
export function planSections(plan: ReadingPlan, numbers: boolean): PlanSection[] {
  const readings = inBibleOrder(plan)
  if (!numbers) {
    const dates = readingDates(plan.start, plan.freeDay, readings.length)
    return byMonth(readings.map((d, i) => ({ ...d, date: dates[i] }))).map(({ month, days }) => ({
      heading: month,
      rows: days.map(d => ({ when: `${WEEKDAYS[weekday(d.date)].slice(0, 3)} ${Number(d.date.slice(8))}`, passages: d.passages.map(passageText) })),
    }))
  }
  const out: PlanSection[] = []
  for (let i = 0; i < readings.length; i += DAYS_A_SECTION) {
    const some = readings.slice(i, i + DAYS_A_SECTION)
    out.push({ heading: `Days ${i + 1}-${i + some.length}`, rows: some.map((d, k) => ({ when: String(i + k + 1), passages: d.passages.map(passageText) })) })
  }
  return out
}

/** The readings as the plan began: moving some of them can put a later reading, read ahead, before an earlier one. */
function inBibleOrder(plan: ReadingPlan): PlanDay[] {
  const place = ({ passages: [p] }: PlanDay) => p.bookId * 1e6 + p.from * 1e3 + (p.verses?.[0] ?? 0)
  return [...plan.days].sort((a, b) => place(a) - place(b))
}
```

- [ ] **Step 4:** Run it — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(reading plan): share the Bible out over a year`.

---

### Task 2: Keeping it and printing it

**Files:** Create `src/main/planExport/{planPdf,planDocx,exportPlan}.ts`; modify `src/main/lessonExport/exportLesson.ts`, `src/main/userDb.ts`; test `tests/main/planExport.test.ts`.

**Interfaces**
- Consumes: Task 1.
- Produces: `UserDb.getPlan()`, `UserDb.setPlan(raw)`, `exportPlan(request, deps)`, `saveFile(name, request, write, deps)`, `SaveFileDeps`.

- [ ] **Step 1: Write the failing test** `tests/main/planExport.test.ts`

```ts
import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { exportPlan } from '../../src/main/planExport/exportPlan'
import { planDocx } from '../../src/main/planExport/planDocx'
import { planPdf } from '../../src/main/planExport/planPdf'
import { UserDb } from '../../src/main/userDb'
import { chapterWords, makePlan, planSections, tick, type ReadingPlan } from '../../src/shared/readingPlan'
import { pdfText } from '../helpers/pdfText'

const plans: ReadingPlan[] = []
beforeAll(() => {
  const db = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
  const bible = chapterWords(db.allVerses())
  db.close()
  for (const order of ['together', 'straight'] as const) for (const freeDay of [null, 0]) plans.push(makePlan({ order, freeDay, start: '2027-01-01' }, bible).plan)
})
const plain = (s: string) => s.replace(/\s+/g, '')
const wordText = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replaceAll('<w:noBreakHyphen/>', '-').replace(/<[^>]+>/g, '')

describe('the printed plan', () => {
  it('has every reading once, in order, with a box each, on at most 5 pages', async () => {
    for (const plan of plans) {
      for (const numbers of [false, true]) {
        const sections = planSections(plan, numbers)
        const all = plain('Our church' + sections.map(s => s.heading + s.rows.map(r => r.when + r.passages.join(',')).join('')).join(''))
        const pdf = await planPdf('Our church', sections, false)
        expect(plain(pdfText(pdf).join(''))).toBe(all)
        const raw = pdf.toString('latin1')
        expect(raw.match(/\/Type \/Page\b/g)!.length).toBeLessThanOrEqual(5)
        expect(raw.match(/ re\b/g)).toHaveLength(plan.days.length)
        const word = wordText(await planDocx('Our church', sections))
        expect(plain(word).replaceAll('☐', '')).toBe(all)
        expect(word.match(/☐/g)).toHaveLength(plan.days.length)
      }
    }
  })
  it('is the same file whatever was read', async () => {
    const read = tick(plans[0], '2027-01-01', true)
    expect(planSections(read, false)).toEqual(planSections(plans[0], false))
  })
  it('is saved under its title', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'plan-'))
    for (const format of ['pdf', 'docx'] as const) {
      const r = await exportPlan(
        { plan: plans[0], title: 'Our church: 2027', numbers: false, format, open: false },
        { askPath: async name => join(dir, name), openPath: async () => '' },
      )
      expect(r).toEqual({ kind: 'saved', fileName: `Our church 2027.${format}`, openError: null })
      expect(readFileSync(join(dir, `Our church 2027.${format}`)).length).toBeGreaterThan(5000)
    }
  })
})

describe('the plan in the database', () => {
  it('is kept, and one that cannot be read is left alone', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'plan-')), 'user.db')
    const kept = () => {
      const db = new Database(path, { readonly: true })
      const row = db.prepare("SELECT value FROM settings WHERE key = 'readingPlan'").get() as { value: string }
      db.close()
      return row.value
    }
    let db = UserDb.open(path)
    expect(db.getPlan()).toBeNull()
    db.setPlan(plans[1])
    db.close()
    db = UserDb.open(path)
    expect(db.getPlan()).toEqual(plans[1])
    expect(() => db.setPlan({ start: 'x' })).toThrow()
    expect(db.getPlan()).toEqual(plans[1])
    db.close()
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = '{broken' WHERE key = 'readingPlan'").run()
    raw.close()
    db = UserDb.open(path)
    expect(db.getPlan()).toBeNull()
    db.close()
    expect(kept()).toBe('{broken')
  })
})
```

- [ ] **Step 2:** Run it — expect FAIL.
- [ ] **Step 3: Write the code**

`src/main/planExport/planPdf.ts`:

```ts
import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import type { PlanSection } from '../../shared/readingPlan'

const COLUMNS = 3
const COLUMN = (PAGE.width - 2 * PAGE.margin - (COLUMNS - 1) * PAGE.gutter) / COLUMNS
const BOTTOM = PAGE.height - PAGE.margin
const SIZE = 9.5
const BOX = 7
/** From the column's edge to the date, and to the passages. */
const WHEN = 12
const TEXT = 47
const LINE = 11
const GAP = 3

/** The plan on Letter pages in three columns, a box to tick beside every reading. */
export async function planPdf(title: string, sections: PlanSection[], compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: PAGE.margin, compress, info: { Title: title } })
  const done = buffer(pdf)
  pdf.font('Times-Bold').fontSize(18).text(title, { align: 'center' })
  let top = pdf.y + 10
  let column = 0
  let y = top
  const x = () => PAGE.margin + column * (COLUMN + PAGE.gutter)
  /** Goes to the next column, or page, when this much does not fit below. */
  const keep = (height: number) => {
    if (y + height <= BOTTOM) return
    if (++column === COLUMNS) {
      pdf.addPage()
      column = 0
      top = PAGE.margin
    }
    y = top
  }
  /** A line breaks only between passages, never inside "2 Chronicles 1-3". */
  const linesOf = (passages: string[]) => {
    pdf.font('Times-Roman').fontSize(SIZE)
    const lines: string[] = []
    passages.forEach((p, i) => {
      const text = i < passages.length - 1 ? `${p},` : p
      const longer = `${lines.at(-1)} ${text}`
      if (i > 0 && pdf.widthOfString(longer) <= COLUMN - TEXT) lines[lines.length - 1] = longer
      else lines.push(text)
    })
    return lines
  }
  const heightOf = (lines: string[]) => lines.length * LINE + GAP

  for (const { heading, rows } of sections) {
    // Never alone at the foot of a column.
    keep(22 + heightOf(linesOf(rows[0].passages)))
    if (y > top) y += 6
    pdf.font('Times-Bold').fontSize(11).text(heading, x(), y, { width: COLUMN, lineBreak: false })
    y += 16
    for (const { when, passages } of rows) {
      const lines = linesOf(passages)
      const height = heightOf(lines)
      keep(height)
      pdf.rect(x(), y + 0.5, BOX, BOX).lineWidth(0.6).stroke('black')
      pdf.font('Times-Roman').fontSize(SIZE)
      pdf.text(when, x() + WHEN, y, { width: TEXT - WHEN, lineBreak: false })
      lines.forEach((line, i) => pdf.text(line, x() + TEXT, y + i * LINE, { lineBreak: false }))
      y += height
    }
  }
  pdf.end()
  return done
}
```

`src/main/planExport/planDocx.ts`:

```ts
import { AlignmentType, Document, HeadingLevel, NoBreakHyphen, Packer, Paragraph, SectionType, TabStopType, TextRun } from 'docx'
import type { PlanSection } from '../../shared/readingPlan'

/** In twentieths of a point: a Letter page with 0.75-inch margins. */
const PAGE = { size: { width: 12240, height: 15840 }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } }
const WHEN = 280
const TEXT = 1000
/** Half points. */
const SIZE = 19

/** A line breaks only between passages, never inside "2 Chronicles 1-3". */
const unbroken = (passages: string[]) =>
  passages
    .map(p => p.replaceAll(' ', '\u00a0'))
    .join(', ')
    .split('-')
    .flatMap((part, i) => (i === 0 ? [part] : [new NoBreakHyphen(), part]))

/** The same page as the PDF, as a Word document that can be edited. */
export async function planDocx(title: string, sections: PlanSection[]): Promise<Buffer> {
  const children = sections.flatMap(({ heading, rows }) => [
    new Paragraph({ text: heading, heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 120, after: 40 } }),
    ...rows.map(
      ({ when, passages }) =>
        new Paragraph({
          keepLines: true,
          spacing: { after: 40 },
          indent: { left: TEXT, hanging: TEXT },
          tabStops: [
            { type: TabStopType.LEFT, position: WHEN },
            { type: TabStopType.LEFT, position: TEXT },
          ],
          children: [new TextRun({ text: '☐', font: 'Segoe UI Symbol', size: SIZE - 3 }), new TextRun({ text: `\t${when}\t`, size: SIZE }), new TextRun({ children: unbroken(passages), size: SIZE })],
        }),
    ),
  ])
  return Packer.toBuffer(
    new Document({
      title,
      sections: [
        {
          properties: { page: PAGE },
          children: [new Paragraph({ text: title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { after: 120 } })],
        },
        { properties: { type: SectionType.CONTINUOUS, page: PAGE, column: { count: 3, space: 300 } }, children },
      ],
    }),
  )
}
```

`src/main/planExport/exportPlan.ts`:

```ts
import type { LessonExportResult } from '../../shared/lessonExport'
import { planSections, type PlanPrintRequest } from '../../shared/readingPlan'
import { saveFile, type SaveFileDeps } from '../lessonExport/exportLesson'
import { safeFileName } from '../lessonFiles'
import { planDocx } from './planDocx'
import { planPdf } from './planPdf'

/** Asks where to save the plan to print, writes it (whole or not at all), then opens it if asked. */
export const exportPlan = (request: PlanPrintRequest, deps: SaveFileDeps): Promise<LessonExportResult> =>
  saveFile(
    safeFileName(request.title),
    request,
    () => {
      const sections = planSections(request.plan, request.numbers)
      return request.format === 'pdf' ? planPdf(request.title, sections) : planDocx(request.title, sections)
    },
    deps,
  )
```

Changes:

```diff
--- a/src/main/lessonExport/exportLesson.ts
+++ b/src/main/lessonExport/exportLesson.ts
@@ -7,6 +7,5 @@
 import { lessonPdf } from './lessonPdf'
 
-export interface LessonExportDeps {
-  sources: LessonDocSources
+export interface SaveFileDeps {
   /** The save dialog: the chosen path, or null when cancelled. */
   askPath(suggestedName: string, format: LessonExportFormat): Promise<string | null>
@@ -15,13 +14,25 @@
 }
 
+export interface LessonExportDeps extends SaveFileDeps {
+  sources: LessonDocSources
+}
+
 /** Asks where to save, writes the lesson there (whole or not at all), then opens it if asked. */
 export const exportLesson = (request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult> =>
   saveDocument(safeFileName(request.lesson.title), request, () => buildLessonDoc(request.lesson, request.includeNotes, deps.sources), deps)
 
-export async function saveDocument(
+export const saveDocument = (name: string, request: SaveFileRequest, build: () => LessonDoc, deps: SaveFileDeps): Promise<LessonExportResult> =>
+  saveFile(name, request, async () => (request.format === 'pdf' ? lessonPdf(build()) : lessonDocx(build())), deps)
+
+interface SaveFileRequest {
+  format: LessonExportFormat
+  open: boolean
+}
+
+export async function saveFile(
   name: string,
-  request: { format: LessonExportFormat; open: boolean },
-  build: () => LessonDoc,
-  deps: LessonExportDeps,
+  request: SaveFileRequest,
+  write: () => Promise<Buffer>,
+  deps: SaveFileDeps,
 ): Promise<LessonExportResult> {
   const outPath = await deps.askPath(`${name}.${request.format}`, request.format)
@@ -29,7 +40,5 @@
   const part = `${outPath}.part`
   try {
-    const doc = build()
-    const bytes = request.format === 'pdf' ? await lessonPdf(doc) : await lessonDocx(doc)
-    await writeFile(part, bytes)
+    await writeFile(part, await write())
     await rename(part, outPath)
   } catch (e) {
```

```diff
--- a/src/main/userDb.ts
+++ b/src/main/userDb.ts
@@ -6,4 +6,5 @@
 import { FOLDED_AT_FIRST, type PanelName } from '../shared/panels'
 import { emptyPopouts, normalizePopouts, type PopoutBounds, type PopoutPanel, type PopoutState } from '../shared/popouts'
+import { normalizePlan, type ReadingPlan } from '../shared/readingPlan'
 import { DEFAULT_SEARCH_PREFS, normalizeSearchPrefs, type SearchPrefs } from '../shared/search'
 import { DEFAULT_LINKS, normalizeLinks, type ResourceLink } from '../shared/resourceLinks'
@@ -406,4 +407,23 @@
   }
 
+  /** The reading plan being followed; null when there is none or it cannot be read (what is kept is left alone then). */
+  getPlan(): ReadingPlan | null {
+    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('readingPlan') as { value: string } | undefined
+    if (!row) return null
+    try {
+      return normalizePlan(JSON.parse(row.value))
+    } catch {
+      return null
+    }
+  }
+
+  setPlan(raw: unknown): void {
+    const plan = normalizePlan(raw)
+    if (!plan) throw new Error('Not a reading plan')
+    this.db
+      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
+      .run('readingPlan', JSON.stringify(plan))
+  }
+
   close(): void {
     this.db.close()
```

- [ ] **Step 4:** Run all of `tests/main` — expect PASS; the lesson and handout tests are unchanged. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(reading plan): keep the plan, and save it as Word or PDF to print`.

---

### Task 3: The Plan tab

**Files:** Create `src/renderer/src/control/{usePlan.ts,PlanPanel.tsx,PlanPrintDialog.tsx,plan.css}`; modify `src/shared/{ipc,api,studyPrefs}.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/renderer/src/control/{ListTabs,ControlScreen}.tsx`, `tests/helpers/fakeControlApi.ts`, `tests/renderer/LessonStudy.test.tsx`, `tests/shared/studyPrefs.test.ts`; test `tests/renderer/PlanStudy.test.tsx`.

**Interfaces**
- Consumes: Tasks 1 and 2.
- Produces: `ControlApi.makePlan`, `getPlan`, `setPlan`, `exportPlan`; `StudyPrefs.planTitle`; the **Plan** tab.

- [ ] **Step 1: Write the failing tests** `tests/renderer/PlanStudy.test.tsx`

```tsx
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { readingDates, type ReadingPlan } from '../../src/shared/readingPlan'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2027, 0, 5, 9)) // Tuesday
})
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

/** John 1 to 8 a day from January 1; Sundays free, so not on January 3. */
const PLAN: ReadingPlan = {
  order: 'straight',
  start: '2027-01-01',
  freeDay: 0,
  days: readingDates('2027-01-01', 0, 8).map((date, i) => ({ date, passages: [{ bookId: 43, from: (i % 4) + 1, to: (i % 4) + 1 }], read: false })),
}
const open = async (more: Partial<ControlApi> = {}, plan: ReadingPlan | null = PLAN) => {
  const api = await openStudyWindow({ getPlan: async () => plan, ...more })
  if (!button('Plan')) await click(find('section[aria-label="Lists"] .section__head button'))
  await click(button('Plan'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => api.setPlan.mock.calls.at(-1)![0]
const today = () => find('.plan-today')!.textContent!
const day = (date: string) => find(`.plan-day[data-date="${date}"]`)!
const box = (date: string) => day(date).querySelector('input')!
const set = (selector: string, value: string) =>
  settle(() => {
    const el = find<HTMLInputElement | HTMLSelectElement>(selector)!
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })

describe('starting a plan', () => {
  it('suggests the next January 1, says what it gives, and starts it', async () => {
    const api = await open({}, null)
    expect(find<HTMLInputElement>('.plan-choices input[type="date"]')!.value).toBe('2028-01-01')
    await set('.plan-choices input[type="date"]', '2027-01-04')
    await settle()
    expect(find('.plan [role="status"]')!.textContent).toBe('60 readings, January 4, 2027 to March 4, 2027. About 11 minutes a day.')
    await click(button('Start plan'))
    expect(kept(api)).toMatchObject({ order: 'together', start: '2027-01-04', freeDay: null })
    expect(today()).toContain('Today, Tuesday, January 5')
    expect(today()).toContain('Psalms 2')
  })
  it('asks for a date when there is none, and offers to try again when it fails', async () => {
    let works = false
    const { fakePlan } = await import('../helpers/fakeControlApi')
    await open({ makePlan: async c => (works ? fakePlan(c) : Promise.reject(new Error('no'))) }, null)
    expect(find('.plan [role="alert"]')!.textContent).toContain("Couldn't make the plan.")
    works = true
    await click(button('Retry'))
    await settle()
    expect(button('Start plan')!.hasAttribute('disabled')).toBe(false)
    await set('.plan-choices input[type="date"]', '')
    expect(button('Start plan')!.hasAttribute('disabled')).toBe(true)
  })
  it('asks before a new plan clears the ticks, and Cancel keeps the old one', async () => {
    const api = await open()
    await click(box('2027-01-01'))
    await click(button('New plan…'))
    expect(find('.confirm-row')!.textContent).toContain('Start a new plan? Your 1 tick will be cleared.')
    await click(button('New plan'))
    expect(button('Start plan')).toBeTruthy()
    await click(button('Cancel'))
    expect(box('2027-01-01').checked).toBe(true)
    expect(api.setPlan).toHaveBeenCalledTimes(1)
  })
})

describe('following a plan', () => {
  it('shows today, ticks it and keeps the tick', async () => {
    const api = await open()
    expect(today()).toContain('John 4')
    await click(find('.plan-today input'))
    expect(kept(api).days.filter(d => d.read).map(d => d.date)).toEqual(['2027-01-05'])
    expect(box('2027-01-05').checked).toBe(true)
    expect(find('.plan')!.textContent).toContain('1 of 8 read')
  })
  it('says how far behind, moves the unread days, and takes that back', async () => {
    const api = await open()
    expect(find('.plan-behind')!.textContent).toContain('3 days behind')
    await click(button('Move the unread days to start today'))
    expect(find('.plan-behind')).toBeNull()
    expect(today()).toContain('John 1')
    expect(find('.plan')!.textContent).toContain('The plan now ends on January 13, 2027.')
    await click(button('Undo'))
    expect(kept(api)).toEqual(PLAN)
    expect(button('Undo')).toBeUndefined()
  })
  it('knows a free day, the time before the start, and the end', async () => {
    vi.setSystemTime(new Date(2027, 0, 3, 9))
    await open()
    expect(today()).toContain('Free day. Next, on Monday, January 4: John 3')
    closeStudyWindow()
    vi.setSystemTime(new Date(2026, 11, 30, 9))
    await open()
    expect(today()).toContain('The plan begins on Friday, January 1.')
    closeStudyWindow()
    await open({}, { ...PLAN, days: PLAN.days.map(d => ({ ...d, read: true })) })
    expect(today()).toContain('You have read the whole Bible.')
  })
  it('goes on to the next day at midnight', async () => {
    await open()
    vi.setSystemTime(new Date(2027, 0, 6, 0, 0, 1))
    await settle(() => vi.advanceTimersByTime(31_000))
    expect(today()).toContain('Wednesday, January 6')
    expect(day('2027-01-06').className).toContain('is-today')
  })
  it('opens a passage for the user alone: not on the display, not in Recent, not ticked', async () => {
    const api = await open()
    await click(button('Present ▶') ?? button('Present'))
    api.present.mockClear()
    api.addRecent?.mockClear()
    await click([...day('2027-01-02').querySelectorAll('button')][0])
    await settle()
    expect(title()).toBe('John 2')
    expect(api.present).not.toHaveBeenCalled()
    if (api.addRecent) expect(api.addRecent).not.toHaveBeenCalled()
    expect(api.setPlan).not.toHaveBeenCalled()
  })
  it('says when a tick could not be saved, and keeps it on the screen', async () => {
    const setPlan = vi.fn(async () => {})
    setPlan.mockRejectedValueOnce(new Error('full'))
    await open({ setPlan })
    await click(box('2027-01-01'))
    expect(find('.plan [role="alert"]')!.textContent).toBe("Couldn't save your plan.")
    expect(box('2027-01-01').checked).toBe(true)
    await click(box('2027-01-02'))
    expect(find('.plan [role="alert"]')).toBeNull()
  })
})

describe('printing', () => {
  it('saves the plan with its choices, and Esc closes the window without clearing anything', async () => {
    const exportPlan = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Our church.docx', openError: null }))
    const api = await open({ exportPlan })
    await click(button('Print plan…'))
    await set('.plan-print input[type="text"]', 'Our church')
    await click(all('.plan-print label').find(l => l.textContent!.startsWith('Day numbers'))!.querySelector('input'))
    await click(all('.plan-print label').find(l => l.textContent!.startsWith('Word'))!.querySelector('input'))
    await click(button('Save…'))
    expect((exportPlan.mock.calls as unknown[][])[0][0]).toEqual({ plan: PLAN, title: 'Our church', numbers: true, format: 'docx', open: true })
    expect(find('.plan-print [role="status"]')!.textContent).toBe('Saved: Our church.docx')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ planTitle: 'Our church' }))
    await press('Escape')
    expect(find('.plan-print')).toBeNull()
  })
  it('prints a chosen plan without starting it', async () => {
    const api = await open({}, null)
    await click(button('Print plan…'))
    await click(button('Save…'))
    expect(api.exportPlan.mock.calls[0][0].plan.days).toHaveLength(60)
    expect(api.setPlan).not.toHaveBeenCalled()
  })
})
```

```diff
--- a/tests/helpers/fakeControlApi.ts
+++ b/tests/helpers/fakeControlApi.ts
@@ -6,4 +6,5 @@
 import type { CrossRef } from '../../src/shared/crossRefs'
 import type { ArticleText, DictionaryRow } from '../../src/shared/dictionary'
+import { readingDates, type MadePlan, type PlanChoices, type PlanPrintRequest, type ReadingPlan } from '../../src/shared/readingPlan'
 import type { SearchHit } from '../../src/shared/search'
 import type { KeptLesson, LessonFileResult, SaveLessonResult } from '../../src/shared/lesson'
@@ -119,4 +120,8 @@
     exportBible: vi.fn(async () => ({ kind: 'canceled' as const })),
     cancelExport: vi.fn(async () => {}),
+    makePlan: vi.fn(async (choices: PlanChoices): Promise<MadePlan> => fakePlan(choices)),
+    getPlan: vi.fn(async (): Promise<ReadingPlan | null> => null),
+    setPlan: vi.fn(async (_: ReadingPlan) => {}),
+    exportPlan: vi.fn(async (_: PlanPrintRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
     getLesson: vi.fn(async (): Promise<KeptLesson | null> => null),
     setLesson: vi.fn(async () => {}),
@@ -155,2 +160,11 @@
   return api
 }
+
+/** Sixty readings, one Psalm a day. */
+export const fakePlan = (choices: PlanChoices): MadePlan => ({
+  plan: {
+    ...choices,
+    days: readingDates(choices.start, choices.freeDay, 60).map((date, i) => ({ date, passages: [{ bookId: 19, from: i + 1, to: i + 1 }], read: false })),
+  },
+  minutes: 11,
+})
```

```diff
--- a/tests/renderer/LessonStudy.test.tsx
+++ b/tests/renderer/LessonStudy.test.tsx
@@ -31,5 +31,5 @@
     await openStudyWindow({ ...OPEN, getLesson: vi.fn(async () => KEPT) })
     const tabs = all('.list-tab').map(t => t.textContent)
-    expect(tabs).toEqual(['Lesson', 'Recent'])
+    expect(tabs).toEqual(['Lesson', 'Recent', 'Plan'])
     expect(find('.lesson')!.textContent).toContain('Psalms')
     expect(find('.lesson')!.textContent).toContain('Psalms 23')
```

```diff
--- a/tests/shared/studyPrefs.test.ts
+++ b/tests/shared/studyPrefs.test.ts
@@ -19,4 +19,5 @@
       dictionary: 'smith',
       studyOrder: ['notes', 'maps', 'display', 'strongs', 'crossrefs', 'commentary', 'dictionary'],
+      planTitle: 'Our church',
     }
     expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
```

- [ ] **Step 2:** Run the three test files — expect FAIL.
- [ ] **Step 3: Write the code**

`src/renderer/src/control/usePlan.ts`:

```ts
import { useEffect, useState } from 'react'
import { localDate, moveUnread, tick, type ReadingPlan } from '../../../shared/readingPlan'

export interface PlanControl {
  /** undefined while it is being fetched. */
  plan: ReadingPlan | null | undefined
  today: string
  /** The last change is not in the database. */
  failed: boolean
  start(plan: ReadingPlan): void
  tick(date: string, read: boolean): void
  moveUnread(): void
  /** Takes the move back; null once something else has changed. */
  undoMove: (() => void) | null
}

/** Today's date, also after midnight without a restart. */
function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])
  return today
}

/** The reading plan being followed. Every change is kept at once. */
export function usePlan(): PlanControl {
  const today = useToday()
  const [plan, setPlan] = useState<ReadingPlan | null>()
  const [before, setBefore] = useState<ReadingPlan | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    window.bible.control.getPlan().then(
      p => live && setPlan(p),
      () => live && setPlan(null),
    )
    return () => {
      live = false
    }
  }, [])

  const keep = (next: ReadingPlan, undo: ReadingPlan | null = null) => {
    setPlan(next)
    setBefore(undo)
    window.bible.control.setPlan(next).then(
      () => setFailed(false),
      () => setFailed(true),
    )
  }
  return {
    plan,
    today,
    failed,
    start: keep,
    tick: (date, read) => plan && keep(tick(plan, date, read)),
    moveUnread: () => plan && keep(moveUnread(plan, today), plan),
    undoMove: before && (() => keep(before)),
  }
}
```

`src/renderer/src/control/PlanPanel.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react'
import {
  behind, byMonth, dateText, passageText, passagesText, readCount, suggestedStart, weekday, WEEKDAYS, isPlanDate,
  type MadePlan, type PlanChoices, type PlanDay, type PlanPassage, type ReadingPlan,
} from '../../../shared/readingPlan'
import type { PlanControl } from './usePlan'
import './plan.css'

interface Props {
  control: PlanControl
  onOpen(passage: PlanPassage): void
  onPrint(plan: ReadingPlan): void
}

/** The Plan tab: choosing a yearly plan, or following it. */
export function PlanPanel({ control, onOpen, onPrint }: Props) {
  const [asking, setAsking] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const { plan } = control
  if (plan === undefined) return <p className="muted">Loading…</p>
  return (
    <section className="list plan">
      <h3 className="panel__title">Yearly reading plan</h3>
      {control.failed && (
        <p className="error-text" role="alert">
          Couldn&apos;t save your plan.
        </p>
      )}
      {!plan || choosing ? (
        <PlanChooser
          today={control.today}
          onStart={p => {
            control.start(p)
            setChoosing(false)
          }}
          onPrint={onPrint}
          onCancel={plan ? () => setChoosing(false) : null}
        />
      ) : (
        <>
          {asking ? (
            <div className="button-row confirm-row">
              <span>{`Start a new plan? Your ${readCount(plan)} ${readCount(plan) === 1 ? 'tick' : 'ticks'} will be cleared.`}</span>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => {
                  setAsking(false)
                  setChoosing(true)
                }}
              >
                New plan
              </button>
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <div className="button-row">
              <button type="button" className="btn" onClick={() => onPrint(plan)}>
                Print plan…
              </button>
              <button type="button" className="btn" onClick={() => setAsking(true)}>
                New plan…
              </button>
            </div>
          )}
          <Following plan={plan} control={control} onOpen={onOpen} />
        </>
      )}
    </section>
  )
}

interface ChooserProps {
  today: string
  onStart(plan: ReadingPlan): void
  onPrint(plan: ReadingPlan): void
  onCancel: (() => void) | null
}

function PlanChooser({ today, onStart, onPrint, onCancel }: ChooserProps) {
  const [choices, setChoices] = useState<PlanChoices>({ order: 'together', start: suggestedStart(today), freeDay: null })
  const [made, setMade] = useState<MadePlan | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const change = (patch: Partial<PlanChoices>) => setChoices(c => ({ ...c, ...patch }))
  const valid = isPlanDate(choices.start)

  useEffect(() => {
    setMade(null)
    setError(false)
    if (!valid) return
    let live = true
    window.bible.control.makePlan(choices).then(
      m => live && setMade(m),
      () => live && setError(true),
    )
    return () => {
      live = false
    }
  }, [choices, valid, attempt])

  const days = made?.plan.days
  return (
    <div className="plan-choices">
      <label>
        Order
        <select value={choices.order} onChange={e => change({ order: e.target.value as PlanChoices['order'] })}>
          <option value="together">Old and New Testament together</option>
          <option value="straight">Straight through, Genesis to Revelation</option>
        </select>
      </label>
      <label>
        Start on
        <input type="date" value={choices.start} onChange={e => change({ start: e.target.value })} />
      </label>
      <label>
        Free day
        <select value={choices.freeDay ?? ''} onChange={e => change({ freeDay: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">None</option>
          {WEEKDAYS.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p className="error-text" role="alert">
          Couldn&apos;t make the plan.{' '}
          <button type="button" className="link-btn" onClick={() => setAttempt(n => n + 1)}>
            Retry
          </button>
        </p>
      ) : (
        <p className="muted" role="status">
          {days
            ? `${days.length} readings, ${dateText(days[0].date, true)} to ${dateText(days.at(-1)!.date, true)}. About ${made.minutes} minutes a day.`
            : valid
              ? 'Making the plan…'
              : 'Choose a date to start on.'}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="btn btn--primary" disabled={!made} onClick={() => onStart(made!.plan)}>
          Start plan
        </button>
        <button type="button" className="btn" disabled={!made} onClick={() => onPrint(made!.plan)}>
          Print plan…
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}

const longDate = (date: string) => `${WEEKDAYS[weekday(date)]}, ${dateText(date)}`
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

function Following({ plan, control, onOpen }: { plan: ReadingPlan; control: PlanControl; onOpen(p: PlanPassage): void }) {
  const { today } = control
  const months = byMonth(plan.days)
  const monthOf = (date: string) => months.find(m => m.days.some(d => d.date.slice(0, 7) === date.slice(0, 7)))?.month
  const [open, setOpen] = useState(() => new Set([monthOf(today) ?? months[0].month]))
  const yearRef = useRef<HTMLDivElement>(null)
  const [goTo, setGoTo] = useState(today)

  // Scrolls only the year's own box, so today's reading above it stays in view.
  useEffect(() => {
    const box = yearRef.current
    const row = box?.querySelector<HTMLElement>(`[data-date="${goTo}"]`)
    if (box && row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - 40
  }, [goTo, open])
  const show = (date: string) => {
    setOpen(o => new Set([...o, monthOf(date)!]))
    setGoTo(date)
  }

  const late = behind(plan, today)
  const read = readCount(plan)
  const current = plan.days.find(d => d.date === today)
  const next = plan.days.find(d => d.date > today)
  const links = (d: PlanDay) =>
    d.passages.map((p, i) => (
      <button key={i} type="button" className="link-btn" onClick={() => onOpen(p)}>
        {passageText(p)}
      </button>
    ))

  return (
    <>
      <div className="plan-today">
        <strong>Today, {longDate(today)}</strong>
        {read === plan.days.length ? (
          <p>You have read the whole Bible.</p>
        ) : current ? (
          <>
            <p className="plan-links">{links(current)}</p>
            <label>
              <input type="checkbox" checked={current.read} onChange={e => control.tick(today, e.target.checked)} /> Read
            </label>
          </>
        ) : today < plan.days[0].date ? (
          <p>The plan begins on {longDate(plan.days[0].date)}.</p>
        ) : next ? (
          <p>
            Free day. Next, on {longDate(next.date)}: {passagesText(next)}
          </p>
        ) : (
          <p>The plan&apos;s last day was {longDate(plan.days.at(-1)!.date)}.</p>
        )}
      </div>
      <p className="muted">{`${read} of ${plan.days.length} read`}</p>
      {late.length > 0 && (
        <div className="plan-behind">
          <span>{days(late.length)} behind</span>
          <button type="button" className="link-btn" onClick={() => show(late[0].date)}>
            Go to the first one
          </button>
          <button type="button" className="link-btn" onClick={control.moveUnread}>
            Move the unread days to start today
          </button>
        </div>
      )}
      {control.undoMove && (
        <p role="status">
          Moved. The plan now ends on {dateText(plan.days.at(-1)!.date, true)}.{' '}
          <button type="button" className="link-btn" onClick={control.undoMove}>
            Undo
          </button>
        </p>
      )}
      <div className="plan-year" ref={yearRef}>
        {months.map(m => {
          const isOpen = open.has(m.month)
          return (
            <div key={m.month}>
              <button
                type="button"
                className="plan-month"
                aria-expanded={isOpen}
                onClick={() => setOpen(o => new Set(isOpen ? [...o].filter(x => x !== m.month) : [...o, m.month]))}
              >
                {isOpen ? '▾' : '▸'} {m.month} <span className="muted">{`${m.days.filter(d => d.read).length}/${m.days.length}`}</span>
              </button>
              {isOpen &&
                m.days.map(d => (
                  <div key={d.date} data-date={d.date} className={d.date === today ? 'plan-day is-today' : 'plan-day'}>
                    <input
                      type="checkbox"
                      aria-label={`${dateText(d.date)}: ${passagesText(d)}`}
                      checked={d.read}
                      onChange={e => control.tick(d.date, e.target.checked)}
                    />
                    <span className="plan-day__date">{`${WEEKDAYS[weekday(d.date)].slice(0, 3)} ${Number(d.date.slice(8))}`}</span>
                    <span className="plan-links">{links(d)}</span>
                  </div>
                ))}
            </div>
          )
        })}
      </div>
    </>
  )
}
```

`src/renderer/src/control/PlanPrintDialog.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react'
import type { LessonExportResult } from '../../../shared/lessonExport'
import { PLAN_TITLE_MAX, type PlanPrintRequest } from '../../../shared/readingPlan'

export type PlanPrintPrefs = Omit<PlanPrintRequest, 'plan' | 'title'>

interface Props {
  title: string
  onTitle(title: string): void
  prefs: PlanPrintPrefs
  onPrefs(prefs: PlanPrintPrefs): void
  onSave(): Promise<LessonExportResult>
  onClose(): void
}

/** Print plan: saves it as Word or PDF, to print from there. */
export function PlanPrintDialog({ title, onTitle, prefs, onPrefs, onSave, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  // Runs before the study window's own key handler, so Esc can never clear the display from here.
  const latest = useRef({ busy, onClose })
  latest.current = { busy, onClose }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (!latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const save = async () => {
    setBusy(true)
    setStatus(null)
    try {
      const r = await onSave()
      if (r.kind === 'saved') setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      else if (r.kind === 'error') setStatus(`Could not save: ${r.message}`)
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  const radio = <K extends 'numbers' | 'format'>(key: K, value: PlanPrintPrefs[K], label: string) => (
    <label className="export-choice">
      <input type="radio" name={`plan-${key}`} checked={prefs[key] === value} onChange={() => onPrefs({ ...prefs, [key]: value })} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Print plan">
      <div className="help-panel export-panel lesson-export plan-print">
        <h2>Print plan</h2>
        <p className="muted">Saves the whole year as a file to print, with an empty box beside each reading.</p>
        <fieldset disabled={busy}>
          <legend>Title</legend>
          <input type="text" aria-label="Title" maxLength={PLAN_TITLE_MAX} value={title} onChange={e => onTitle(e.target.value)} />
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Show</legend>
          {radio('numbers', false, 'Dates')}
          {radio('numbers', true, 'Day numbers (Day 1, Day 2…)')}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Format</legend>
          {radio('format', 'docx', 'Word (.docx)')}
          {radio('format', 'pdf', 'PDF')}
          <label className="export-choice export-choice--block">
            <input type="checkbox" checked={prefs.open} onChange={e => onPrefs({ ...prefs, open: e.target.checked })} />
            Open it when saved
          </label>
        </fieldset>
        <div className="button-row">
          <button type="button" className="btn btn--primary" autoFocus disabled={busy} onClick={() => void save()}>
            Save…
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Close
          </button>
        </div>
        {status && (
          <p className="muted" role="status">
            {status}
          </p>
        )}
      </div>
    </div>
  )
}
```

`src/renderer/src/control/plan.css`:

```css
.plan-choices label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 8px;
  font-size: 13px;
}
.plan-choices select,
.plan-choices input {
  width: 100%;
  box-sizing: border-box;
  padding: 3px 4px;
  font: inherit;
}
.plan-today {
  margin: 8px 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.plan-today p {
  margin: 4px 0;
}
.plan-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 10px;
}
.plan-links .link-btn {
  padding: 0;
  text-align: left;
}
.plan-behind {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin-bottom: 6px;
}
.plan-year {
  max-height: 340px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.plan-month {
  position: sticky;
  top: 0;
  width: 100%;
  padding: 5px 8px;
  border: none;
  background: var(--panel);
  color: inherit;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.plan-day {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 2px 8px;
  font-size: 13px;
}
.plan-day.is-today {
  background: var(--current);
}
.plan-day__date {
  flex: none;
  width: 46px;
  color: var(--muted);
}
.plan-print input[type='text'] {
  width: 100%;
  box-sizing: border-box;
  padding: 4px 6px;
  font: inherit;
}
```

Changes:

```diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -55,4 +55,8 @@
   exportLesson: 'lesson:export',
   exportHandout: 'lesson:handout',
+  makePlan: 'plan:make',
+  getPlan: 'plan:get',
+  setPlan: 'plan:set',
+  exportPlan: 'plan:export',
   removeRecent: 'recent:remove',
   clearRecent: 'recent:clear',
```

```diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -6,4 +6,5 @@
 import type { ExportProgress, ExportRequest } from './exportSelection'
 import type { KeptLesson, LessonFileResult, SaveLessonResult } from './lesson'
+import type { MadePlan, PlanChoices, PlanPrintRequest, ReadingPlan } from './readingPlan'
 import type { HandoutRequest, LessonExportRequest, LessonExportResult } from './lessonExport'
 import type { MapEntry } from './maps'
@@ -119,4 +120,11 @@
   /** Saves a lesson's student handout, or its answer sheet. */
   exportHandout(request: HandoutRequest): Promise<LessonExportResult>
+  /** A yearly reading plan for these choices. It is not kept. */
+  makePlan(choices: PlanChoices): Promise<MadePlan>
+  /** The plan being followed. */
+  getPlan(): Promise<ReadingPlan | null>
+  setPlan(plan: ReadingPlan): Promise<void>
+  /** Saves a plan as a file to print. */
+  exportPlan(request: PlanPrintRequest): Promise<LessonExportResult>
   listFonts(): Promise<string[]>
   getDisplayInfo(): Promise<DisplayInfo>
```

```diff
--- a/src/shared/studyPrefs.ts
+++ b/src/shared/studyPrefs.ts
@@ -5,4 +5,5 @@
 import { normalizeStudyOrder, type StudySection } from './studyOrder'
 import type { MapView } from './maps'
+import { DEFAULT_PLAN_TITLE, PLAN_TITLE_MAX } from './readingPlan'
 import { normalizeMapView } from './mapView'
 
@@ -62,4 +63,6 @@
   /** The Study column's sections, top to bottom. */
   studyOrder: StudySection[]
+  /** The title of a printed reading plan. */
+  planTitle: string
 }
 
@@ -85,4 +88,5 @@
   dictionary: 'easton',
   studyOrder: normalizeStudyOrder(null),
+  planTitle: DEFAULT_PLAN_TITLE,
 }
 
@@ -128,4 +132,5 @@
     dictionary: isDictionaryWork(r.dictionary) ? r.dictionary : 'easton',
     studyOrder: normalizeStudyOrder(r.studyOrder),
+    planTitle: typeof r.planTitle === 'string' ? r.planTitle.slice(0, PLAN_TITLE_MAX) : D.planTitle,
   }
 }
```

```diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -69,4 +69,8 @@
     exportLesson: request => ipcRenderer.invoke(IPC.exportLesson, request),
     exportHandout: request => ipcRenderer.invoke(IPC.exportHandout, request),
+    makePlan: choices => ipcRenderer.invoke(IPC.makePlan, choices),
+    getPlan: () => ipcRenderer.invoke(IPC.getPlan),
+    setPlan: plan => ipcRenderer.invoke(IPC.setPlan, plan),
+    exportPlan: request => ipcRenderer.invoke(IPC.exportPlan, request),
     listFonts: () => ipcRenderer.invoke(IPC.listFonts),
     getDisplayInfo: () => ipcRenderer.invoke(IPC.getDisplayInfo),
```

```diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -38,4 +38,6 @@
 import { openLink } from './openLink'
 import { LessonPaths, readLessonFile, safeFileName, writeLessonFile } from './lessonFiles'
+import { chapterWords, makePlan, normalizeChoices, normalizePlanPrint, type ChapterWords } from '../shared/readingPlan'
+import { exportPlan } from './planExport/exportPlan'
 import type { UserDb } from './userDb'
 
@@ -126,4 +128,18 @@
   })
 
+  // Counted once, when a plan is first asked for.
+  let words: ChapterWords[] | null = null
+  ipcMain.handle(IPC.makePlan, (_e, raw: unknown) => {
+    const choices = normalizeChoices(raw)
+    if (!choices) throw new Error('Not a plan')
+    return makePlan(choices, (words ??= chapterWords(ctx.bible.allVerses())))
+  })
+  ipcMain.handle(IPC.getPlan, () => ctx.user.getPlan())
+  ipcMain.handle(IPC.setPlan, (_e, raw: unknown) => ctx.user.setPlan(raw))
+  ipcMain.handle(IPC.exportPlan, async (_e, raw: unknown): Promise<LessonExportResult> => {
+    const request = normalizePlanPrint(raw)
+    return request ? exportPlan(request, documentDeps('Save reading plan')) : { kind: 'error', message: 'There is no plan to print.' }
+  })
+
   ipcMain.handle(IPC.verseCounts, () => ctx.bible.verseCounts())
   ipcMain.handle(IPC.allVerses, () => ctx.bible.allVerses())
```

```diff
--- a/src/renderer/src/control/ListTabs.tsx
+++ b/src/renderer/src/control/ListTabs.tsx
@@ -1,7 +1,8 @@
-export type ListTab = 'lesson' | 'recent'
+export type ListTab = 'lesson' | 'recent' | 'plan'
 
 const TABS: { id: ListTab; label: string }[] = [
   { id: 'lesson', label: 'Lesson' },
   { id: 'recent', label: 'Recent' },
+  { id: 'plan', label: 'Plan' },
 ]
 
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -45,5 +45,9 @@
 import { useLinks } from './useLinks'
 import { keyToAction } from './keys'
+import type { PlanPassage, ReadingPlan } from '../../../shared/readingPlan'
 import { HandoutWindow } from './HandoutWindow'
+import { PlanPanel } from './PlanPanel'
+import { PlanPrintDialog, type PlanPrintPrefs } from './PlanPrintDialog'
+import { usePlan } from './usePlan'
 import { LessonExportDialog } from './LessonExportDialog'
 import { LessonList } from './LessonList'
@@ -177,4 +181,7 @@
   const [lessonExportPrefs, setLessonExportPrefs] = useState(DEFAULT_LESSON_EXPORT_PREFS)
   const [handoutOpen, setHandoutOpen] = useState(false)
+  const plan = usePlan()
+  const [printPlan, setPrintPlan] = useState<ReadingPlan | null>(null)
+  const [planPrint, setPlanPrint] = useState<PlanPrintPrefs>({ numbers: false, format: 'pdf', open: true })
   const [handoutFiles, setHandoutFiles] = useState({ format: DEFAULT_LESSON_EXPORT_PREFS.format, open: DEFAULT_LESSON_EXPORT_PREFS.open })
   const [styleOpen, setStyleOpen] = useState(false)
@@ -447,4 +454,12 @@
   }
 
+  /** Opens a plan's passage for the user alone: nothing goes to the display or into Recent. */
+  const openReading = (p: PlanPassage) => {
+    byHand()
+    toText()
+    updatePrefs({ view: 'chapter' })
+    const chapter = { bookId: p.bookId, chapter: p.from }
+    reading.open(chapter, { ...chapter, verse: p.verses?.[0] ?? 1 })
+  }
   const goToPassage = (p: RefGroup) => {
     if (prefs.view === 'chapter') openAt(p)
@@ -871,5 +886,5 @@
   const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
-  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || styleOpen || audioOpen || settingsOpen
+  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || styleOpen || audioOpen || settingsOpen
   // Esc first drops dragged words (and their toolbar); only the next Esc clears.
   const dropWords = () => {
@@ -1031,4 +1046,6 @@
             onAnswer={lessonFiles.answer}
           />
+        ) : listTab === 'plan' ? (
+          <PlanPanel control={plan} onOpen={openReading} onPrint={setPrintPlan} />
         ) : (
           <RecentList
@@ -1426,4 +1443,14 @@
           />
         )}
+        {printPlan && (
+          <PlanPrintDialog
+            title={prefs.planTitle}
+            onTitle={planTitle => updatePrefs({ planTitle })}
+            prefs={planPrint}
+            onPrefs={setPlanPrint}
+            onSave={() => api().exportPlan({ plan: printPlan, title: prefs.planTitle, ...planPrint })}
+            onClose={() => setPrintPlan(null)}
+          />
+        )}
         {settingsOpen && (
           <SettingsDialog
```

- [ ] **Step 4:** `npm test` beside `npm run typecheck` — expect all PASS.
- [ ] **Step 5:** Commit: `feat(reading plan): the Plan tab`.

---

### Task 4: The real app

**Files:** Create `e2e/reading-plan.spec.ts`; modify `e2e/lessons.spec.ts` (step A2: the tabs are now `['Lesson', 'Recent', 'Plan']`, and its name says so).

- [ ] **Step 1: Write the test** `e2e/reading-plan.spec.ts`

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* The yearly reading plan, driving the real app built by `npm run e2e`, with the real Bible. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const lists = () => page.locator('section[aria-label="Lists"]')
const plan = () => page.locator('.plan')
/** Today as the app writes it, some days from now. */
const day = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
  await standIns.stubOpenPath(app)
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a plan is chosen, started two days ago, and today is ticked', async () => {
  const head = lists().getByRole('button', { name: /^\W*Lists$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await lists().getByRole('tab', { name: 'Plan' }).click()
  await expect(plan().getByRole('status')).toContainText('365 readings, January 1')
  await expect(plan().getByRole('status')).toContainText('About 11 minutes a day.')
  await page.screenshot({ path: test.info().outputPath('choose.png') })
  await plan().getByLabel('Start on').fill(day(-2))
  await expect(button('Start plan')).toBeEnabled()
  await button('Start plan').click()
  await expect(plan()).toContainText('2 days behind')
  await expect(page.locator('.plan-today')).toContainText('Genesis 5-7')
  await page.locator('.plan-today').getByLabel('Read').check()
  await expect(plan()).toContainText('1 of 365 read')
  await page.screenshot({ path: test.info().outputPath('follow.png') })
})

test('a reading opens in the reading window', async () => {
  await page.locator('.plan-today').getByRole('button', { name: 'Matthew 3', exact: true }).click()
  await expect(page.locator('.reading-pane__title')).toHaveText('Matthew 3')
  await expect(plan()).toContainText('1 of 365 read')
})

test('the unread days move on, and it is all there after a restart', async () => {
  await button('Move the unread days to start today').click()
  await expect(plan()).not.toContainText('behind')
  await expect(page.locator(`.plan-day[data-date="${day(1)}"]`)).toContainText('Genesis 1-2')
  await app.close()
  await launch()
  await standIns.stubOpenPath(app)
  await lists().getByRole('tab', { name: 'Plan' }).click()
  await expect(plan()).toContainText('1 of 365 read')
  await expect(page.locator(`.plan-day[data-date="${day(1)}"]`)).toContainText('Genesis 1-2')
})

test('it is printed under a title, as Word and PDF', async () => {
  await button('Print plan…').click()
  const dialog = page.getByRole('dialog', { name: 'Print plan' })
  await dialog.getByLabel('Title').fill('Our church')
  await page.screenshot({ path: test.info().outputPath('print.png') })
  for (const [label, ext] of [['Word (.docx)', 'docx'], ['PDF', 'pdf']]) {
    const path = join(work, `plan.${ext}`)
    await standIns.stubDialogs(app, { save: path })
    await dialog.getByLabel(label).check()
    await dialog.getByRole('button', { name: 'Save…' }).click()
    await expect(dialog.getByRole('status')).toHaveText(`Saved: plan.${ext}`)
    expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe(`Our church.${ext}`)
  }
  expect(await standIns.openedPaths(app)).toEqual([join(work, 'plan.docx'), join(work, 'plan.pdf')])
  const word = strFromU8(unzipSync(new Uint8Array(readFileSync(join(work, 'plan.docx'))))['word/document.xml'])
  expect(word.match(/☐/g)).toHaveLength(365)
  expect(word).toContain('Our church')
  expect(readFileSync(join(work, 'plan.pdf')).subarray(0, 5).toString()).toBe('%PDF-')
})
```

- [ ] **Step 2:** `npx electron-vite build && npx playwright test e2e/reading-plan.spec.ts --reporter=line` — expect 4 passed. The features exist by now, so a failure is a bug to track down (superpowers:systematic-debugging). After a restart Lists starts folded for an instant while its settings load: do not click its heading then.
- [ ] **Step 3: Prove a test can fail.** In `pieces` cut after `last - 1` for the first half only, so a verse is lost: `tests/shared/readingPlan.test.ts` must FAIL. In `openReading` add `presenting.showNow(NOTHING_SHOWN)`: `PlanStudy.test.tsx` must FAIL. Put both back.
- [ ] **Step 4:** Look at the three pictures, and at the tab in dark mode and in a narrow column.
- [ ] **Step 5:** Commit: `test(reading plan): the reading plan in the real app`.

---

### Task 5: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the failing test** in `HelpPanel.test.tsx`:

```tsx
  it('explains the yearly reading plan', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Yearly reading plan', 'Start plan', 'Move the unread days to start today', 'Print plan…']) expect(out).toContain(text)
  })
```

- [ ] **Step 2: Write the help**, before `<h3>Student handouts</h3>`:

```tsx
        <h3>Yearly reading plan</h3>
        <p>
          The <strong>Plan</strong> tab in Lists takes you through the whole Bible in a year, about 11 minutes a day.
        </p>
        <ul>
          <li>
            Choose the order, the day to start on and, if you like, a free day each week, then <strong>Start plan</strong>. With
            the Old and New Testament together, long New Testament chapters are read over two days.
          </li>
          <li>
            Click a reading to open it. Only you see it: the display does not change. Tick <strong>Read</strong> when you are done.
          </li>
          <li>
            If you fall behind, <strong>Move the unread days to start today</strong> gives them new dates. The plan then ends later.
          </li>
          <li>
            <strong>Print plan…</strong> saves the whole year as a Word or PDF file to print, with an empty box beside each
            reading. Your own ticks are never printed. You can print a plan without starting it.
          </li>
        </ul>
```

- [ ] **Step 3: README**, a new item after the Lessons item:

```markdown
- Yearly reading plan: the **Plan** tab in Lists takes you through the Bible in a year, with the Old and New Testament together or straight through, from any start day and with a free day each week if you want one. Tick off each day, move the unread days on if you fall behind, and print the plan as Word or PDF for the class.
```

- [ ] **Step 4: Release notes**, at the top of `RELEASE_NOTES` (`date` is the day the installer is built):

```ts
  {
    version: '0.1.36',
    date: '2026-12-26',
    changes: [
      'Yearly reading plan: the new Plan tab in Lists takes you through the whole Bible in a year. Choose the Old and New Testament together or straight through, the day to start, and a free day each week if you want one.',
      'Click a reading to open it and tick it off. If you fall behind, one click moves the unread days on.',
      'Print the plan for the class as Word or PDF, with dates or day numbers and your own title.',
    ],
  },
```

- [ ] **Step 5: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `reading-plan handouts study-order dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes.
- [ ] **Step 6:** Commit: `docs(reading plan): help, README and release notes`.
- [ ] **Step 7:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
