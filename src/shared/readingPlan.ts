import { bookById } from './books'
import type { LessonExportFormat } from './lessonExport'
import type { VerseRow } from './search'
import type { BibleIndex, RefGroup } from './types'

/** together: a passage from the Old and the New Testament every day. straight: Genesis to Revelation. */
export type PlanOrder = 'together' | 'straight'

export interface PlanPlace {
  bookId: number
  chapter: number
  verse: number
}

export interface PlanChoices {
  order: PlanOrder
  /** YYYY-MM-DD, as every date here: a calendar day, never a moment, so daylight saving time cannot shift it. */
  start: string
  /** The weekday without a reading, 0 for Sunday; null to read every day. */
  freeDay: number | null
  /** Where to begin, going on to the end of the Bible. Only for 'straight'; left out, it begins at Genesis 1. */
  begin?: PlanPlace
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

/** What is left to read from a verse on. */
function piecesFrom({ bookId, chapter, verse }: PlanPlace, bible: ChapterWords[]): Piece[] {
  const at = bible.findIndex(c => c.bookId === bookId && c.chapter === chapter)
  const first = bible[at]
  if (!first || verse > first.verses.length) throw new Error('There is no such verse to begin at.')
  const rest = bible.slice(at).map(wholeChapter)
  if (verse > 1) {
    const verses: [number, number] = [verse, first.verses.length]
    rest[0] = { passage: { bookId, from: chapter, to: chapter, verses }, words: sum(first.verses.slice(verse - 1)) }
  }
  return rest
}

/** The same choices always give the same plan. */
export function makePlan(choices: PlanChoices, bible: ChapterWords[]): MadePlan {
  if (choices.begin && choices.order === 'straight') return planFrom(choices, choices.begin, bible)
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

/** Goes on from a place to the end of the Bible. A day is as long as in a whole year's plan, so it takes less than a year. */
function planFrom({ order, start, freeDay }: PlanChoices, begin: PlanPlace, bible: ChapterWords[]): MadePlan {
  const year = freeDay === null ? 365 : 313
  const left = piecesFrom(begin, bible)
  const words = sum(left.map(p => p.words))
  const aDay = sum(bible.map(c => sum(c.verses))) / year
  const count = Math.min(left.length, Math.max(1, Math.round(words / aDay)))
  const parts = share(left, count)
  const dates = readingDates(start, freeDay, count)
  return {
    plan: { order, start, freeDay, begin, days: dates.map((date, i) => ({ date, passages: join(parts[i]), read: false })) },
    minutes: Math.max(1, Math.round(words / count / WORDS_A_MINUTE)),
  }
}

/** "Exodus 12:14", or "Exodus 12" from its first verse. */
export const placeText = ({ bookId, chapter, verse }: PlanPlace) => `${bookById(bookId).name} ${chapter}${verse > 1 ? `:${verse}` : ''}`

export function passageText(p: PlanPassage): string {
  const book = bookById(p.bookId)
  if (p.verses) return `${book.name} ${p.from}:${p.verses[0]}-${p.verses[1]}`
  if (book.chapters === 1) return book.name
  return p.from === p.to ? `${book.name} ${p.from}` : `${book.name} ${p.from}-${p.to}`
}
/** The passage as one that can be loaded and played. */
export const passageGroup = (p: PlanPassage, index: BibleIndex): RefGroup => ({
  label: passageText(p),
  bookId: p.bookId,
  startChapter: p.from,
  startVerse: p.verses?.[0] ?? 1,
  endChapter: p.to,
  endVerse: p.verses?.[1] ?? index.verseCount(p.bookId, p.to),
  whole: !p.verses,
  inputStart: 0,
  inputEnd: 0,
})
export const passagesText = (day: PlanDay) => day.passages.map(passageText).join(', ')

// Following it

export const readCount = (plan: ReadingPlan) => plan.days.filter(d => d.read).length
export const behind = (plan: ReadingPlan, today: string) => plan.days.filter(d => !d.read && d.date < today)
export const tick = (plan: ReadingPlan, date: string, read: boolean): ReadingPlan => ({
  ...plan,
  days: plan.days.map(d => (d.date === date ? { ...d, read } : d)),
})

/** Gives the unread readings, in order, the reading days from a date on, with this free weekday from then on. Days already read keep their dates. */
export function moveUnread(plan: ReadingPlan, from: string, freeDay = plan.freeDay): ReadingPlan {
  const read = plan.days.filter(d => d.read)
  const unread = plan.days.filter(d => !d.read)
  const dates = readingDates(from, freeDay, unread.length, new Set(read.map(d => d.date)))
  return { ...plan, freeDay, days: [...read, ...unread.map((d, i) => ({ ...d, date: dates[i] }))].sort((a, b) => (a.date < b.date ? -1 : 1)) }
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
  const { order, start, freeDay, begin } = raw as Record<string, unknown>
  if ((order !== 'together' && order !== 'straight') || !isPlanDate(start)) return null
  if (freeDay !== null && !(Number.isInteger(freeDay) && (freeDay as number) >= 0 && (freeDay as number) <= 6)) return null
  if (begin === undefined) return { order, start, freeDay: freeDay as number | null }
  const place = normalizePlace(begin)
  return place && { order, start, freeDay: freeDay as number | null, begin: place }
}

function normalizePlace(raw: unknown): PlanPlace | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, chapter, verse } = raw as Record<string, unknown>
  if (!isCount(bookId, 66) || !isCount(chapter, bookById(bookId).chapters) || !isCount(verse, 200)) return null
  return { bookId, chapter, verse }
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
