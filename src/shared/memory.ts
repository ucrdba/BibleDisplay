import { BOOKS, bookById } from './books'
import { verseWords, worth, type VerseText, type VerseWord } from './handout'
import type { LessonExportFormat } from './lessonExport'
import { spanLabel } from './parser'
import { addDays, dateText, isPlanDate } from './readingPlan'
import type { BibleIndex, VerseSpan } from './types'

/** A verse or short passage being learned by heart. Its text always comes from the Bible. */
export interface MemoryVerse extends VerseSpan {
  /** How many waits it has been given since the last "Not yet". */
  stage: number
  /** The day it comes back, YYYY-MM-DD. */
  due: string
}
export interface CardsRequest {
  verses: VerseSpan[]
  format: LessonExportFormat
  open: boolean
}

/** The longest passage that can be learned as one. */
export const MEMORY_VERSES_MAX = 12
/** The days before a verse comes back, longer each time it is known. */
export const WAITS = [1, 3, 7, 14, 30, 60, 120] as const
export const HIDING_STEPS = 5

const pick = (s: VerseSpan): VerseSpan => ({
  bookId: s.bookId, startChapter: s.startChapter, startVerse: s.startVerse, endChapter: s.endChapter, endVerse: s.endVerse,
})
/** Tells one passage from another, and sorts them in Bible order. */
const place = (s: VerseSpan) => [s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse].map(n => String(n).padStart(3, '0')).join('.')
export const sameSpan = (a: VerseSpan, b: VerseSpan) => place(a) === place(b)
export const inBibleOrder = <T extends VerseSpan>(spans: T[]): T[] => [...spans].sort((a, b) => (place(a) < place(b) ? -1 : 1))

// ---- Hiding the words

/** One word of a verse: "43.3.16/5" is the fifth word of John 3:16. */
export const wordId = (verse: string, at: number) => `${verse}/${at}`

interface Candidate {
  id: string
  worth: number
  length: number
}

/** The best word of each of `count` equal parts, so they are spread through the passage. */
function spread(words: Candidate[], count: number): Candidate[] {
  return Array.from({ length: count }, (_, part) =>
    words
      .slice(Math.floor((part * words.length) / count), Math.floor(((part + 1) * words.length) / count))
      .reduce((best, w) => (w.worth > best.worth || (w.worth === best.worth && w.length > best.length) ? w : best)),
  )
}

/** The words that disappear at each step, nearly as many each time: the telling ones first and the small ones last. */
export function hidingSteps(verses: VerseText[]): string[][] {
  let left: Candidate[] = verses.flatMap(v => verseWords(v.text).map((w: VerseWord) => ({ id: wordId(v.key, w.at), worth: worth(v.text, w), length: w.word.length })))
  const total = left.length
  const steps = Math.min(HIDING_STEPS, total)
  return Array.from({ length: steps }, (_, step) => {
    const count = Math.round(((step + 1) * total) / steps) - Math.round((step * total) / steps)
    const telling = left.filter(w => w.worth > 0)
    const little = left.filter(w => w.worth === 0)
    const now = telling.length >= count ? spread(telling, count) : [...telling, ...spread(little, count - telling.length)]
    left = left.filter(w => !now.includes(w))
    return now.map(w => w.id)
  })
}

// ---- When a verse comes back

/** The user knew it. A verse that is not due yet gets the same wait again, not a longer one. */
export function knewIt(v: MemoryVerse, today: string): MemoryVerse {
  if (v.due > today) return { ...v, due: addDays(today, WAITS[Math.max(0, v.stage - 1)]) }
  return { ...v, stage: Math.min(v.stage + 1, WAITS.length), due: addDays(today, WAITS[Math.min(v.stage, WAITS.length - 1)]) }
}
export const notYet = (v: MemoryVerse, today: string): MemoryVerse => ({ ...v, stage: 0, due: addDays(today, 1) })

/** "tomorrow", "in 5 days", "March 3". */
export function dueText(due: string, today: string): string {
  if (due <= today) return 'today'
  for (let n = 1; n <= 14; n++) if (due === addDays(today, n)) return n === 1 ? 'tomorrow' : `in ${n} days`
  return dateText(due, due.slice(0, 4) !== today.slice(0, 4))
}

const byDue = (a: MemoryVerse, b: MemoryVerse) => (a.due + place(a) < b.due + place(b) ? -1 : 1)
export const dueNow = (list: MemoryVerse[], today: string) => list.filter(v => v.due <= today).sort(byDue)
export const dueLater = (list: MemoryVerse[], today: string) => list.filter(v => v.due > today).sort(byDue)

// ---- The list

function verseCount(s: VerseSpan, index: BibleIndex): number {
  let count = s.endVerse - s.startVerse + 1
  for (let c = s.startChapter; c < s.endChapter; c++) count += index.verseCount(s.bookId, c)
  return count
}

/** Adds passages, due today. `message` says what happened. */
export function addMemory(list: MemoryVerse[], spans: VerseSpan[], index: BibleIndex, today: string): { list: MemoryVerse[]; message: string } {
  const next = [...list]
  const added: string[] = []
  const problems: string[] = []
  for (const s of spans) {
    const label = spanLabel(s)
    if (next.some(v => sameSpan(v, s))) problems.push(`${label} is already in your list.`)
    else if (verseCount(s, index) > MEMORY_VERSES_MAX) problems.push(`${label} is too long. Choose up to ${MEMORY_VERSES_MAX} verses at a time.`)
    else {
      next.push({ ...pick(s), stage: 0, due: today })
      added.push(label)
    }
  }
  if (added.length > 0) problems.unshift(`Added to your memory verses: ${added.join(', ')}.`)
  return { list: added.length > 0 ? next : list, message: problems.join(' ') }
}
export const removeMemory = (list: MemoryVerse[], span: VerseSpan) => list.filter(v => !sameSpan(v, span))
export const answerMemory = (list: MemoryVerse[], span: VerseSpan, knew: boolean, today: string) =>
  list.map(v => (sameSpan(v, span) ? (knew ? knewIt : notYet)(v, today) : v))

// ---- Reading what was kept or sent

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1

/** A passage in the right order, in a chapter that is there. */
export function normalizeSpan(raw: unknown): VerseSpan | null {
  if (typeof raw !== 'object' || raw === null) return null
  const s = raw as VerseSpan
  if (![s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse].every(whole) || s.bookId > BOOKS.length) return null
  if (s.endChapter > bookById(s.bookId).chapters || s.startChapter > s.endChapter) return null
  return s.startChapter === s.endChapter && s.startVerse > s.endVerse ? null : pick(s)
}

/** The whole list, or null when any of it is damaged. */
export function normalizeMemory(raw: unknown): MemoryVerse[] | null {
  if (!Array.isArray(raw)) return null
  const list: MemoryVerse[] = []
  for (const r of raw as MemoryVerse[]) {
    const span = normalizeSpan(r)
    if (!span || !Number.isInteger(r.stage) || r.stage < 0 || r.stage > WAITS.length || !isPlanDate(r.due)) return null
    list.push({ ...span, stage: r.stage, due: r.due })
  }
  return list
}

export function normalizeCards(raw: unknown): CardsRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as CardsRequest
  const verses = Array.isArray(r.verses) ? r.verses.map(normalizeSpan) : []
  if (verses.length === 0 || verses.includes(null) || (r.format !== 'pdf' && r.format !== 'docx')) return null
  return { verses: inBibleOrder(verses as VerseSpan[]), format: r.format, open: r.open === true }
}
