# Memory Verses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learn verses by heart by hiding a few more words at a time, alone or with the class, and print them as cards.

**Architecture:** The list, the schedule and the order in which words disappear are pure shared code. `usePresenting` stays the only code that tells the display what to show; it gets a way to hold the display while the class practices. The main process keeps the list in the user's database and writes the cards as Word and PDF. A fourth tab in Lists and a practice window are the face of it.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3, docx, pdfkit, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-memory-verses-design.md`

All the code below was built and run in a copy of the project while this plan was written: types clean, every unit test passing, the real app driven through Task 5's test, its windows looked at in light and dark, and the cards looked at as PDF and in Microsoft Word.

## Global Constraints

- The class sees only the passage with its blanks: never the list, the due dates or a hidden word.
- While the class practices, nothing else may change the display. Finishing, closing, or Esc puts back what was there.
- Practicing with the class never changes the user's schedule. Practicing alone never reaches the display.
- Hiding a word never moves another.
- A kept list that cannot be read is never lost: it is put aside before a new one is written.
- In Word, an exact line height is `LineRuleType.EXACT`. `EXACTLY` is ignored by Word.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/memory.test.ts`. Types: `npm run typecheck`.

---

### Task 1: The list, the schedule and the hidden words

**Files:** Create `src/shared/memory.ts`; modify `src/shared/handout.ts`; test `tests/shared/memory.test.ts`.

**Interfaces — Produces:** `MemoryVerse` (a `VerseSpan` with `stage` and `due`), `CardsRequest`, `hidingSteps(verses): string[][]`, `wordId(verse, at)`, `knewIt`, `notYet`, `dueText`, `dueNow`, `dueLater`, `addMemory(list, spans, index, today): { list, message }`, `removeMemory`, `answerMemory`, `inBibleOrder`, `normalizeMemory`, `normalizeCards`.

- [ ] **Step 1: Write the failing test** `tests/shared/memory.test.ts`

```ts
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
```

- [ ] **Step 2:** Run it. Expected: it fails, the module is not found.
- [ ] **Step 3: Export the word weights** from the handouts

```diff
--- a/src/shared/handout.ts
+++ b/src/shared/handout.ts
@@ -90,5 +90,5 @@
 
 /** How good a word is as a blank; 0: not at all. Names first, then longer words. */
-function worth(text: string, w: VerseWord): number {
+export function worth(text: string, w: VerseWord): number {
   if (LITTLE.has(w.word.toLowerCase())) return 0
   // A capital in the middle of a clause is a name; after punctuation it may only start what somebody says.
```

- [ ] **Step 4: Write** `src/shared/memory.ts`

```ts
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
```

- [ ] **Step 5:** Run `npm test -- tests/shared` and `npm run typecheck`. Everything passes.
- [ ] **Step 6:** Commit: `feat(memory verses): the list, when verses come back, and which words to hide`.

### Task 2: Keeping the list, and the cards

**Files:** Create `src/main/memoryExport/cards.ts`, `cardsPdf.ts`, `cardsDocx.ts`, `exportCards.ts`; modify `src/main/userDb.ts`; test `tests/main/memoryExport.test.ts`.

**Interfaces — Consumes:** Task 1; `saveFile` and `SaveFileDeps` from `src/main/lessonExport/exportLesson.ts`. **Produces:** `cardRows(cards)`, `cardsPdf(rows)`, `cardsDocx(rows)`, `exportCards(request, bible, deps)`, `UserDb.getMemory()`, `UserDb.setMemory(raw)`.

- [ ] **Step 1: Write the failing test** `tests/main/memoryExport.test.ts`

```ts
import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { CARD, cardRows, MARGIN } from '../../src/main/memoryExport/cards'
import { cardsDocx } from '../../src/main/memoryExport/cardsDocx'
import { cardsPdf } from '../../src/main/memoryExport/cardsPdf'
import { exportCards } from '../../src/main/memoryExport/exportCards'
import { UserDb } from '../../src/main/userDb'
import { PAGE } from '../../src/shared/exportLayout'
import type { MemoryVerse } from '../../src/shared/memory'
import { spanLabel } from '../../src/shared/parser'
import type { VerseSpan } from '../../src/shared/types'
import { pdfText } from '../helpers/pdfText'

const bible = BibleDb.open(resolve(__dirname, '../../resources/bible.db'))
afterAll(() => bible.close())
const span = (bookId: number, startChapter: number, startVerse: number, endVerse = startVerse): VerseSpan => ({ bookId, startChapter, startVerse, endChapter: startChapter, endVerse })
const card = (s: VerseSpan) => ({ reference: spanLabel(s), text: bible.getVerses(s).map(v => v.text).join(' ') })
const plain = (s: string) => s.replace(/\s+/g, '')
const wordText = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replace(/<[^>]+>/g, '')
const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)!.length
const SHORT = [span(1, 1, 1), span(19, 23, 1), span(19, 119, 11), span(20, 3, 5, 6), span(43, 3, 16), span(45, 5, 8), span(45, 8, 28), span(49, 2, 8, 9)]
const LONG = span(46, 13, 1, 12)

describe('the cards', () => {
  it('are eight to a page, each with its text and reference once', async () => {
    const cards = SHORT.map(card)
    const rows = cardRows(cards)
    expect(rows.map(r => r.length)).toEqual([2, 2, 2, 2])
    const all = plain(cards.map(c => c.text + c.reference).join(''))
    const pdf = await cardsPdf(rows, false)
    expect(pages(pdf)).toBe(1)
    expect(plain(pdfText(pdf).join(''))).toBe(all)
    expect(plain(wordText(await cardsDocx(rows)))).toBe(all)
    expect(pages(await cardsPdf(cardRows([...cards, cards[0]]), false))).toBe(2)
  })
  it('give a long passage the whole width, in its place', async () => {
    const cards = [card(SHORT[0]), card(LONG), card(SHORT[1]), card(SHORT[2])]
    const rows = cardRows(cards)
    expect(rows.map(r => r.map(c => c.wide))).toEqual([[false], [true], [false, false]])
    expect(plain(pdfText(await cardsPdf(rows, false)).join(''))).toBe(plain(cards.map(c => c.text + c.reference).join('')))
  })
  it('keep their size in Word, with no box where there is no card', async () => {
    const xml = strFromU8(unzipSync(new Uint8Array(await cardsDocx(cardRows([card(SHORT[4])]))))['word/document.xml'])
    // Word ignores any other name for an exact height, and spreads the lines out of the card.
    expect(new Set([...xml.matchAll(/lineRule="(\w+)"/g)].map(m => m[1]))).toEqual(new Set(['exact']))
    expect(xml).not.toContain('"single"')
    expect(xml.match(/"dashed"/g)).toHaveLength(5)
  })
  it('hold the longest passages of the Bible: small text is never under 9 points, and no card is taller than a page', () => {
    const verses = [...bible.allVerses()]
    const longest = verses.map((_, i) => verses.slice(i, i + 12)).filter(p => p[0][0] === p.at(-1)![0])
      .map(p => ({ reference: 'x', text: p.map(v => v[3]).join(' ') })).sort((a, b) => b.text.length - a.text.length)[0]
    expect(cardRows([longest])[0][0].height).toBeLessThan(PAGE.height - 2 * MARGIN)
    for (const s of [...SHORT, LONG, span(17, 8, 9)]) {
      const [[c]] = cardRows([card(s)])
      expect(c.size).toBeGreaterThanOrEqual(9)
      if (!c.wide) expect(c.height).toBe(CARD.height)
    }
  })
  it('are saved as a file, or say what is wrong', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cards-'))
    const deps = { askPath: async (name: string) => join(dir, name), openPath: async () => '' }
    for (const format of ['pdf', 'docx'] as const) {
      expect(await exportCards({ verses: SHORT, format, open: false }, bible, deps)).toEqual({ kind: 'saved', fileName: `Memory verses.${format}`, openError: null })
      expect(readFileSync(join(dir, `Memory verses.${format}`)).length).toBeGreaterThan(2000)
    }
    expect(await exportCards({ verses: [span(43, 3, 99)], format: 'pdf', open: false }, bible, deps)).toMatchObject({ kind: 'error' })
  })
})

describe('the list in the database', () => {
  it('is kept, and one that cannot be read is put aside before a new one is written', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'memory-')), 'user.db')
    const list: MemoryVerse[] = [{ ...span(43, 3, 16), stage: 2, due: '2027-01-08' }]
    let db = UserDb.open(path)
    expect(db.getMemory()).toEqual([])
    db.setMemory(list)
    db.close()
    db = UserDb.open(path)
    expect(db.getMemory()).toEqual(list)
    expect(() => db.setMemory([{ bookId: 1 }])).toThrow()
    expect(db.getMemory()).toEqual(list)
    db.close()
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = '[{broken' WHERE key = 'memoryVerses'").run()
    raw.close()
    db = UserDb.open(path)
    expect(db.getMemory()).toEqual([])
    db.setMemory(list)
    db.close()
    const after = new Database(path, { readonly: true })
    expect(after.prepare("SELECT value FROM settings WHERE key = 'memoryVerses.damaged'").get()).toEqual({ value: '[{broken' })
    after.close()
  })
})
```

- [ ] **Step 2:** Run it. Expected: it fails, the modules are not found.
- [ ] **Step 3: Size and arrange the cards** in `src/main/memoryExport/cards.ts`

```ts
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'

export interface Card {
  text: string
  reference: string
}
/** A card with the size of its text. A wide one takes the whole width of the page. */
export interface SizedCard extends Card {
  size: number
  wide: boolean
  height: number
}

/** In points. Four rows leave a little room on the page, which Word needs for the paragraph after the table. */
export const MARGIN = 36
export const CARD = { width: (PAGE.width - 2 * MARGIN) / 2, height: 176, padX: 16, padY: 16 }
export const WIDE = { width: PAGE.width - 2 * MARGIN, size: 11 }
export const LINE = 1.2
export const REFERENCE = { size: 11, height: 20 }
const LARGEST = 15
const SMALLEST = 9

/** The lines the text breaks into; the pages are drawn from these. */
export function breakLines(pdf: PDFKit.PDFDocument, text: string, size: number, width: number): string[] {
  pdf.font('Times-Roman').fontSize(size)
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && pdf.widthOfString(longer) <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** The largest text that fits an ordinary card, or a wide card as tall as it needs. */
export function sizeCard(pdf: PDFKit.PDFDocument, card: Card): SizedCard {
  const room = CARD.height - 2 * CARD.padY - REFERENCE.height
  for (let size = LARGEST; size >= SMALLEST; size--) {
    const lines = breakLines(pdf, card.text, size, CARD.width - 2 * CARD.padX).length
    if (lines * size * LINE <= room) return { ...card, size, wide: false, height: CARD.height }
  }
  const lines = breakLines(pdf, card.text, WIDE.size, WIDE.width - 2 * CARD.padX).length
  return { ...card, size: WIDE.size, wide: true, height: Math.max(CARD.height, lines * WIDE.size * LINE + REFERENCE.height + 2 * CARD.padY) }
}

/** The cards row by row, in order: two ordinary ones, or a wide one. */
export function cardRows(cards: Card[]): SizedCard[][] {
  const pdf = new PDFDocument({ autoFirstPage: false })
  const rows: SizedCard[][] = []
  for (const card of cards.map(c => sizeCard(pdf, c))) {
    const last = rows.at(-1)
    if (!card.wide && last?.length === 1 && !last[0].wide) last.push(card)
    else rows.push([card])
  }
  return rows
}
```

- [ ] **Step 4: The PDF**, `src/main/memoryExport/cardsPdf.ts`

```ts
import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import { breakLines, CARD, LINE, MARGIN, REFERENCE, WIDE, type SizedCard } from './cards'

/** Cards to cut out, on Letter pages. */
export async function cardsPdf(rows: SizedCard[][], compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: 0, compress, info: { Title: 'Memory verses' } })
  const done = buffer(pdf)
  let y = MARGIN
  for (const row of rows) {
    const { height } = row[0]
    if (y > MARGIN && y + height > PAGE.height - MARGIN) {
      pdf.addPage()
      y = MARGIN
    }
    row.forEach((card, i) => {
      const x = MARGIN + i * CARD.width
      const width = card.wide ? WIDE.width : CARD.width
      pdf.rect(x, y, width, height).lineWidth(0.5).dash(3, { space: 3 }).stroke('#888888').undash()
      const lines = breakLines(pdf, card.text, card.size, width - 2 * CARD.padX)
      const line = card.size * LINE
      let at = y + (height - lines.length * line - REFERENCE.height) / 2
      pdf.fillColor('black')
      for (const text of lines) {
        pdf.text(text, x + CARD.padX, at, { width: width - 2 * CARD.padX, align: 'center', lineBreak: false })
        at += line
      }
      pdf.font('Times-Bold').fontSize(REFERENCE.size).text(card.reference, x + CARD.padX, at + 7, { width: width - 2 * CARD.padX, align: 'center', lineBreak: false })
    })
    y += height
  }
  pdf.end()
  return done
}
```

- [ ] **Step 5: The Word document**, `src/main/memoryExport/cardsDocx.ts`

```ts
import { AlignmentType, BorderStyle, Document, HeightRule, LineRuleType, Packer, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from 'docx'
import { PAGE } from '../../shared/exportLayout'
import { CARD, LINE, MARGIN, REFERENCE, WIDE, type SizedCard } from './cards'

/** Points to twentieths of a point. */
const tw = (points: number) => Math.round(points * 20)
const CUT = { style: BorderStyle.DASHED, size: 4, color: '888888' }
const BORDERS = { top: CUT, bottom: CUT, left: CUT, right: CUT }
const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' }
const FONT = 'Times New Roman'

const cell = (card: SizedCard) =>
  new TableCell({
    columnSpan: card.wide ? 2 : 1,
    width: { size: tw(card.wide ? WIDE.width : CARD.width), type: WidthType.DXA },
    borders: BORDERS,
    // Room above and below is left to the centering, so a line that breaks differently in Word still fits.
    margins: { top: 0, bottom: 0, left: tw(CARD.padX), right: tw(CARD.padX) },
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: tw(card.size * LINE), lineRule: LineRuleType.EXACT },
        children: [new TextRun({ text: card.text, font: FONT, size: card.size * 2 })],
      }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 }, children: [new TextRun({ text: card.reference, bold: true, font: FONT, size: REFERENCE.size * 2 })] }),
    ],
  })

/** The same cards as the PDF, as a Word table that can be edited. */
export async function cardsDocx(rows: SizedCard[][]): Promise<Buffer> {
  const table = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: tw(WIDE.width), type: WidthType.DXA },
    // Only the cards have lines around them, not the space beside an odd one.
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    columnWidths: [tw(CARD.width), tw(CARD.width)],
    rows: rows.map(
      row =>
        new TableRow({
          cantSplit: true,
          height: { value: tw(row[0].height), rule: row[0].wide ? HeightRule.ATLEAST : HeightRule.EXACT },
          children: [
            ...row.map(cell),
            ...(row.length === 1 && !row[0].wide
              ? [new TableCell({ width: { size: tw(CARD.width), type: WidthType.DXA }, borders: { top: NONE, bottom: NONE, right: NONE, left: CUT }, children: [new Paragraph('')] })]
              : []),
          ],
        }),
    ),
  })
  return Packer.toBuffer(
    new Document({
      title: 'Memory verses',
      sections: [
        {
          properties: { page: { size: { width: tw(PAGE.width), height: tw(PAGE.height) }, margin: { top: tw(MARGIN), bottom: tw(MARGIN), left: tw(MARGIN), right: tw(MARGIN), header: 0, footer: 0 } } },
          // Word needs a paragraph after a table: one point high, so it never starts a page of its own.
          children: [table, new Paragraph({ spacing: { line: 20, lineRule: LineRuleType.EXACT }, children: [new TextRun({ text: '', size: 2 })] })],
        },
      ],
    }),
  )
}
```

- [ ] **Step 6: Saving it**, `src/main/memoryExport/exportCards.ts`

```ts
import type { LessonExportResult } from '../../shared/lessonExport'
import type { CardsRequest } from '../../shared/memory'
import { spanLabel } from '../../shared/parser'
import type { BibleDb } from '../bibleDb'
import { saveFile, type SaveFileDeps } from '../lessonExport/exportLesson'
import { cardRows } from './cards'
import { cardsDocx } from './cardsDocx'
import { cardsPdf } from './cardsPdf'

/** Asks where to save the cards, writes them (whole or not at all), then opens them if asked. */
export const exportCards = (request: CardsRequest, bible: Pick<BibleDb, 'getVerses'>, deps: SaveFileDeps): Promise<LessonExportResult> =>
  saveFile(
    'Memory verses',
    request,
    () => {
      const cards = request.verses.map(s => ({ reference: spanLabel(s), text: bible.getVerses(s).map(v => v.text).join(' ') }))
      if (cards.some(c => !c.text)) throw new Error('One of the verses is not in the Bible.')
      const rows = cardRows(cards)
      return request.format === 'pdf' ? cardsPdf(rows) : cardsDocx(rows)
    },
    deps,
  )
```

- [ ] **Step 7: Keep the list**

```diff
--- a/src/main/userDb.ts
+++ b/src/main/userDb.ts
@@ -6,4 +6,5 @@
 import { FOLDED_AT_FIRST, type PanelName } from '../shared/panels'
 import { emptyPopouts, normalizePopouts, type PopoutBounds, type PopoutPanel, type PopoutState } from '../shared/popouts'
+import { normalizeMemory, type MemoryVerse } from '../shared/memory'
 import { normalizePlan, type ReadingPlan } from '../shared/readingPlan'
 import { DEFAULT_SEARCH_PREFS, normalizeSearchPrefs, type SearchPrefs } from '../shared/search'
@@ -45,4 +46,12 @@
 `
 
+function readMemory(text: string): MemoryVerse[] | null {
+  try {
+    return normalizeMemory(JSON.parse(text))
+  } catch {
+    return null
+  }
+}
+
 function connect(path: string): Database.Database {
   let db: Database.Database | undefined
@@ -426,4 +435,27 @@
   }
 
+  /** The verses being learned; none when what was kept cannot be read. */
+  getMemory(): MemoryVerse[] {
+    const text = this.memoryText()
+    return (text !== null && readMemory(text)) || []
+  }
+
+  setMemory(raw: unknown): void {
+    const list = normalizeMemory(raw)
+    if (!list) throw new Error('Not a list of memory verses')
+    const before = this.memoryText()
+    const put = this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
+    this.db.transaction(() => {
+      // A list that cannot be read is put aside, not lost.
+      if (before !== null && !readMemory(before)) put.run('memoryVerses.damaged', before)
+      put.run('memoryVerses', JSON.stringify(list))
+    })()
+  }
+
+  private memoryText(): string | null {
+    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('memoryVerses') as { value: string } | undefined
+    return row?.value ?? null
+  }
+
   close(): void {
     this.db.close()
```

- [ ] **Step 8:** Run `npm test -- tests/main` and `npm run typecheck`. Everything passes.
- [ ] **Step 9:** Commit: `feat(memory verses): keep the list, and save cards as Word or PDF`.

### Task 3: Blanks on the display

**Files:** Modify `src/shared/types.ts`, `src/shared/presenting.ts`, `src/renderer/src/control/usePresenting.ts`, `src/renderer/src/control/PreviewPanel.tsx`, `src/renderer/src/verse/{VerseView.tsx,DisplayLayout.tsx,verse.css}`, `src/renderer/src/display/DisplayScreen.tsx`; tests `tests/renderer/usePresentingPractice.test.tsx` and `tests/renderer/VerseView.test.tsx`.

**Interfaces — Produces:** `Shown.hidden?: string[]` and `DisplayState.hidden?: string[]` (word ids from `wordId`); `Presenting.practice(shown)` and `Presenting.finishPractice()`.

- [ ] **Step 1: Write the failing tests** `tests/renderer/usePresentingPractice.test.tsx`

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePresenting } from '../../src/renderer/src/control/usePresenting'
import type { Shown } from '../../src/shared/presenting'
import type { DisplayState } from '../../src/shared/types'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook } from '../helpers/renderHook'

const passage = (verse: number): Shown => ({
  passages: [{ bookId: 43, startChapter: 3, startVerse: verse, endChapter: 3, endVerse: verse, label: `John 3:${verse}`, whole: false, inputStart: 0, inputEnd: 0 }],
  groups: [{ label: `John 3:${verse}`, verses: [] }],
  strongs: null,
  map: null,
})
const PRACTICE: Shown = { ...passage(16), hidden: ['43.3.16/3'] }
const MAP: Shown = { passages: [], groups: [], strongs: null, map: { id: 'm', title: 'Map', credit: '', view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } } as Shown['map'] }

let api: ReturnType<typeof fakeControlApi>
beforeEach(() => {
  api = fakeControlApi()
})
const sent = () => (api.present.mock.calls as unknown as [DisplayState][]).at(-1)![0]
const setUp = (first: Shown, follow: boolean) => {
  const now = { next: first }
  const state = { follow, setFollow: () => {} }
  const h = renderHook(() => usePresenting(now.next, state))
  act(() => h.current.start())
  return { h, now }
}

describe('practice on the display', () => {
  it('nothing else gets through until it is finished', () => {
    const { h } = setUp(passage(1), false)
    act(() => h.current.markReading('43.3.16'))
    act(() => h.current.practice(PRACTICE))
    expect(sent()).toMatchObject({ groups: PRACTICE.groups, hidden: PRACTICE.hidden })
    expect(sent().reading).toBeUndefined()
    expect(h.current.reading).toBeNull()
    api.present.mockClear()
    act(() => {
      h.current.send()
      h.current.showNow(passage(2))
      h.current.showReading(passage(3))
      h.current.markReading('43.3.17')
    })
    expect(api.present).not.toHaveBeenCalled()
    act(() => h.current.finishPractice())
    expect(sent()).toMatchObject({ groups: passage(1).groups, reading: '43.3.17' })
    act(() => h.current.showNow(passage(2)))
    expect(sent().groups).toEqual(passage(2).groups)
  })
  it('puts back a map, and nothing at all', () => {
    for (const before of [MAP, { passages: [], groups: [], strongs: null, map: null }]) {
      const { h } = setUp(before, false)
      act(() => h.current.practice(PRACTICE))
      act(() => h.current.finishPractice())
      expect(sent()).toEqual({ groups: before.groups, strongs: null, map: before.map, blank: false })
      api.present.mockClear()
      act(() => h.current.finishPractice())
      expect(api.present).not.toHaveBeenCalled()
    }
  })
  it('Follow waits, then shows what was chosen meanwhile', () => {
    const { h, now } = setUp(passage(1), true)
    act(() => h.current.practice(PRACTICE))
    api.present.mockClear()
    now.next = passage(5)
    act(() => h.current.practice({ ...PRACTICE, hidden: [] })) // draws again with the new selection
    act(() => h.current.toggleBlank())
    expect(sent().groups).toEqual(PRACTICE.groups)
    act(() => h.current.finishPractice())
    expect(sent()).toMatchObject({ groups: passage(5).groups, blank: false })
  })
})
```

```diff
--- a/tests/renderer/VerseView.test.tsx
+++ b/tests/renderer/VerseView.test.tsx
@@ -28,4 +28,19 @@
   })
 
+  it('draws hidden words as blanks that give no color away, over the edge of a highlight too', () => {
+    const blanked = [{ ...groups[0], verses: [{ ...groups[0].verses[0], highlights: [{ id: 1, start: 4, end: 9, color: '#00ff00' }] }] }]
+    const draw = (hidden?: string[]) => renderToStaticMarkup(<VerseView groups={blanked} styles={DEFAULT_STYLES} blank={false} hidden={hidden} />)
+    const out = draw(['41.3.3/3', '41.3.3/4'])
+    // "saith" is half highlighted: a blank in two pieces, both in the ordinary color.
+    expect([...out.matchAll(/<span class="verse-blank" style="text-decoration-color:([^"]+)">([^<]*)</g)].map(m => [m[2], m[1]])).toEqual([
+      ['sa', DEFAULT_STYLES.verse.color], ['ith', DEFAULT_STYLES.verse.color], ['Stand', DEFAULT_STYLES.verse.color],
+    ])
+    // The words are cut the same at every step, so no line can move; the text itself is whole.
+    const cuts = (html: string) => html.replace(/ class="verse-blank" style="[^"]*"/g, '')
+    expect(cuts(out)).toBe(cuts(draw([])))
+    expect(out.replace(/<[^>]+>/g, '')).toContain(TEXT)
+    expect(draw()).not.toContain('verse-blank')
+  })
+
   it('applies sizes multiplied by scale and the font stack', () => {
     const out = html(groups, { ...DEFAULT_STYLES, scale: 2 })
```

- [ ] **Step 2:** Run both. Expected: the new tests fail (`practice` is not a function; no `verse-blank`).
- [ ] **Step 3: What the display is told**

```diff
--- a/src/shared/types.ts
+++ b/src/shared/types.ts
@@ -120,4 +120,6 @@
   /** The verse the audio is reading ("43.3.16"), to stand out from the others; left out when there is none. */
   reading?: string
+  /** Practicing by heart: the words drawn as blanks ("43.3.16/5"); left out at other times. */
+  hidden?: string[]
 }
 
```

```diff
--- a/src/shared/presenting.ts
+++ b/src/shared/presenting.ts
@@ -9,4 +9,6 @@
   /** A map instead of verses, or null. */
   map: DisplayMap | null
+  /** While practicing by heart: the words to draw as blanks. */
+  hidden?: string[]
 }
 
@@ -31,5 +33,5 @@
 export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null })
 
-export const toDisplayState = ({ groups, strongs, map }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
+export const toDisplayState = ({ groups, strongs, map, hidden }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
   groups,
   strongs,
@@ -37,4 +39,5 @@
   map,
   ...(reading !== null && { reading }),
+  ...(hidden && { hidden }),
 })
 
```

- [ ] **Step 4: Hold the display while practicing**

```diff
--- a/src/renderer/src/control/usePresenting.ts
+++ b/src/renderer/src/control/usePresenting.ts
@@ -31,4 +31,8 @@
   setFollow(on: boolean): void
   toggleBlank(): void
+  /** Practicing by heart with the class: shows a passage with blanks. Nothing else reaches the display until finishPractice. */
+  practice(shown: Shown): void
+  /** Puts back what practice took the place of. */
+  finishPractice(): void
   /** Reloads the verses already on the display, e.g. after a highlight. Never sends anything new. */
   refresh(): Promise<void>
@@ -49,4 +53,6 @@
   /** While the audio's chapter is on the display: the selection it was put over. */
   const under = useRef<string | null>(null)
+  /** While practicing with the class: what the display had before, and the selection then. */
+  const held = useRef<{ shown: Shown; blank: boolean; next: Shown } | null>(null)
   // Counts the times presenting was started, to tell a late failure of an old start from the current one.
   const starts = useRef(0)
@@ -56,5 +62,5 @@
     setShown(now)
     setBlank(isBlank)
-    window.bible.control.present(toDisplayState(now, isBlank, readingRef.current))
+    window.bible.control.present(toDisplayState(now, isBlank, held.current ? null : readingRef.current))
   }, [])
 
@@ -62,4 +68,5 @@
     live.current = { presenting: false, blank: false, shown: NOTHING_SHOWN }
     under.current = null
+    held.current = null
     setPresenting(false)
     setBlank(false)
@@ -84,5 +91,5 @@
     const go = () => {
       followTimer.current = null
-      if (!followRef.current || !live.current.presenting) return
+      if (!followRef.current || !live.current.presenting || held.current) return
       lastFollow.current = Date.now()
       // Only a Strong's entry is new: it joins the chapter being read.
@@ -110,5 +117,5 @@
     blank,
     shown,
-    reading,
+    reading: held.current ? null : reading,
     changed: wouldChange(shown, next),
     start: () => {
@@ -130,13 +137,15 @@
     },
     send: () => {
+      if (held.current) return
       under.current = null
       if (live.current.presenting) put(next, live.current.blank)
     },
     showNow: shown => {
+      if (held.current) return
       under.current = null
       if (live.current.presenting) put(shown, live.current.blank)
     },
     showReading: shown => {
-      if (!live.current.presenting) return
+      if (!live.current.presenting || held.current) return
       under.current = textKey(nextRef.current)
       put(shown, live.current.blank)
@@ -146,5 +155,19 @@
       readingRef.current = verse
       setReading(verse)
-      if (live.current.presenting) put(live.current.shown, live.current.blank)
+      if (live.current.presenting && !held.current) put(live.current.shown, live.current.blank)
+    },
+    practice: shown => {
+      if (!live.current.presenting) return
+      const begins = !held.current
+      held.current ??= { shown: live.current.shown, blank: live.current.blank, next: nextRef.current }
+      put(shown, begins ? false : live.current.blank)
+    },
+    finishPractice: () => {
+      const before = held.current
+      if (!before) return
+      held.current = null
+      // Follow missed what was chosen meanwhile (in a section's own window).
+      const missed = followRef.current && wouldChange(before.next, nextRef.current)
+      put(missed ? nextRef.current : before.shown, before.blank)
     },
     setFollow,
```

- [ ] **Step 5: Draw the blanks**

```diff
--- a/src/renderer/src/verse/VerseView.tsx
+++ b/src/renderer/src/verse/VerseView.tsx
@@ -1,3 +1,5 @@
-import type { CSSProperties } from 'react'
+import type { CSSProperties, ReactNode } from 'react'
+import { verseWords } from '../../../shared/handout'
+import { wordId } from '../../../shared/memory'
 import { buildSegments, type Segment } from '../../../shared/segments'
 import { fontStack, type Styles } from '../../../shared/styles'
@@ -11,4 +13,6 @@
   /** The verse the audio is reading ("43.3.16"): the others are dimmed, if it is among them. */
   reading?: string | null
+  /** Practicing by heart: the words drawn as blanks ("43.3.16/5"). */
+  hidden?: string[]
 }
 
@@ -21,5 +25,34 @@
 const keyOf = (v: VerseData) => `${v.bookId}.${v.chapter}.${v.verse}`
 
-function Verse({ v, styles, showChapter, read }: { v: VerseData; styles: Styles; showChapter: boolean; read: boolean }) {
+/** The segment's text with every word on its own, so the line is as wide whether a word is hidden or not. */
+function PracticeWords({ v, seg, hidden, color }: { v: VerseData; seg: Segment; hidden: ReadonlySet<string>; color: string }) {
+  const parts: ReactNode[] = []
+  let at = seg.start
+  for (const w of verseWords(v.text)) {
+    const start = Math.max(w.start, seg.start)
+    const end = Math.min(w.end, seg.end)
+    if (start >= end) continue
+    const blank = hidden.has(wordId(keyOf(v), w.at))
+    parts.push(v.text.slice(at, start))
+    parts.push(
+      <span key={w.at} className={blank ? 'verse-blank' : undefined} style={blank ? { textDecorationColor: color } : undefined}>
+        {v.text.slice(start, end)}
+      </span>,
+    )
+    at = end
+  }
+  parts.push(v.text.slice(at, seg.end))
+  return parts
+}
+
+interface VerseProps {
+  v: VerseData
+  styles: Styles
+  showChapter: boolean
+  read: boolean
+  hidden: ReadonlySet<string> | null
+}
+
+function Verse({ v, styles, showChapter, read, hidden }: VerseProps) {
   return (
     <span className={read ? 'verse is-reading' : 'verse'}>
@@ -32,5 +65,5 @@
         {buildSegments(v.text, v.redLetter, v.highlights).map(seg => (
           <span key={seg.start} data-offset={seg.start} style={segmentStyle(seg, styles)}>
-            {seg.text}
+            {hidden ? <PracticeWords v={v} seg={seg} hidden={hidden} color={styles.verse.color} /> : seg.text}
           </span>
         ))}
@@ -40,5 +73,6 @@
 }
 
-export function VerseView({ groups, styles, blank, reading = null }: Props) {
+export function VerseView({ groups, styles, blank, reading = null, hidden }: Props) {
+  const blanks = hidden ? new Set(hidden) : null
   const marking = reading !== null && groups.some(g => g.verses.some(v => keyOf(v) === reading))
   const scale = styles.scale
@@ -70,4 +104,5 @@
                   styles={styles}
                   read={keyOf(v) === reading}
+                  hidden={blanks}
                   showChapter={i > 0 && v.chapter !== g.verses[i - 1].chapter}
                 />
```

```diff
--- a/src/renderer/src/verse/verse.css
+++ b/src/renderer/src/verse/verse.css
@@ -37,4 +37,13 @@
 }
 
+/* Practicing by heart: the word is there but not seen, so its blank is exactly as wide. */
+.verse-blank {
+  color: transparent;
+  text-decoration-line: underline;
+  text-decoration-thickness: 0.06em;
+  text-decoration-skip-ink: none;
+  text-underline-offset: 0.12em;
+}
+
 .verse-num {
   font-size: 0.55em;
```

```diff
--- a/src/renderer/src/verse/DisplayLayout.tsx
+++ b/src/renderer/src/verse/DisplayLayout.tsx
@@ -18,4 +18,6 @@
   /** The verse the audio is reading, or null. */
   reading?: string | null
+  /** Practicing by heart: the words drawn as blanks. */
+  hidden?: string[]
   /** The scrolling verses element (scroll commands, scroll reports, the tint). */
   versesRef?: Ref<HTMLDivElement>
@@ -56,5 +58,5 @@
 
 /** What the projector shows (and the preview mirrors): the verses, and optionally a Strong's band under them; the logo (or only the background, if the user chose that) when there are none, or while blank; a map instead of the verses when one is sent. */
-export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, versesRef }: Props) {
+export function DisplayLayout({ groups, styles, blank, strongs, map, reading = null, hidden, versesRef }: Props) {
   const showBand = strongs !== null && !blank && !map && groups.length > 0
   const empty = blank || (!map && groups.length === 0)
@@ -71,5 +73,5 @@
           <MapDisplay key={map.id} map={map} styles={styles} />
         ) : (
-          <VerseView groups={groups} styles={styles} blank={false} reading={reading} />
+          <VerseView groups={groups} styles={styles} blank={false} reading={reading} hidden={hidden} />
         )}
       </div>
```

```diff
--- a/src/renderer/src/display/DisplayScreen.tsx
+++ b/src/renderer/src/display/DisplayScreen.tsx
@@ -104,5 +104,5 @@
     <div className="display" style={{ background: styles.background }}>
       <div className="display__content" style={loaded ? undefined : { visibility: 'hidden' }}>
-        <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} versesRef={scroller} />
+        <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} reading={state.reading} hidden={state.hidden} versesRef={scroller} />
       </div>
     </div>
```

```diff
--- a/src/renderer/src/control/PreviewPanel.tsx
+++ b/src/renderer/src/control/PreviewPanel.tsx
@@ -31,4 +31,6 @@
   /** The verse the audio is reading, marked on the display. */
   reading: string | null
+  /** Practicing by heart with the class: the words drawn as blanks there. */
+  hidden?: string[]
 }
 
@@ -49,4 +51,5 @@
   map,
   reading,
+  hidden,
 }: Props) {
   const outer = useRef<HTMLDivElement>(null)
@@ -140,5 +143,5 @@
             style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
           >
-            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} versesRef={versesEl} />
+            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} reading={reading} hidden={hidden} versesRef={versesEl} />
           </div>
         </div>
```

- [ ] **Step 6:** Run `npm test -- tests/renderer` and `npm run typecheck`. Everything passes.
- [ ] **Step 7:** Commit: `feat(memory verses): blanks on the display while the class practices`.

### Task 4: The Memory tab, practicing and printing

**Files:** Create in `src/renderer/src/control/`: `useToday.ts`, `useMemory.ts`, `MemoryPanel.tsx`, `PracticeWindow.tsx`, `useFileSave.ts`, `CardsPrintDialog.tsx`, `memory.css`. Modify `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, and in the same folder `usePlan.ts`, `PlanPrintDialog.tsx`, `ListTabs.tsx`, `control.css`, `PreviewMenu.tsx`, `ReadingPane.tsx`, `ControlScreen.tsx`. Tests: `tests/renderer/MemoryStudy.test.tsx`, `AudioDisplay.test.tsx`, `LessonStudy.test.tsx`, `tests/helpers/fakeControlApi.ts`.

**Interfaces — Consumes:** Tasks 1 to 3. **Produces:** `useMemory(): MemoryControl`, `useToday()`, `useFileSave(onSave, onClose)`, and the api calls `getMemory`, `setMemory`, `exportCards`.

- [ ] **Step 1: Write the failing test** `tests/renderer/MemoryStudy.test.tsx`

```tsx
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { MemoryVerse } from '../../src/shared/memory'
import type { DisplayState } from '../../src/shared/types'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2027, 0, 5, 9))
})
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

const verse = (chapter: number, v: number, stage: number, due: string): MemoryVerse => ({ bookId: 43, startChapter: chapter, startVerse: v, endChapter: chapter, endVerse: v, stage, due })
/** Two due today, one later. */
const LIST = [verse(3, 16, 1, '2027-01-05'), verse(3, 17, 0, '2027-01-04'), verse(4, 1, 2, '2027-01-10')]
const open = async (list: MemoryVerse[] = LIST, more: Partial<ControlApi> = {}) => {
  const api = await openStudyWindow({ getMemory: async () => list, ...more })
  if (!button('Memory')) await click(find('section[aria-label="Lists"] .section__head button'))
  await click(button('Memory'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => api.setMemory.mock.calls.at(-1)![0]
const sent = (api: Api) => (api.present.mock.calls as unknown as [DisplayState][]).at(-1)![0]
const labels = () => all('.memory-verse > .link-btn').map(b => b.textContent)
const practice = () => find('.practice')
const hiddenWords = () => all('.practice__text .is-hidden')
const words = () => all('.practice__text span')
const isOff = (label: string) => (button(label) as HTMLButtonElement).disabled

describe('the Memory tab', () => {
  it('lists what is due, the longest overdue first, then what comes later', async () => {
    await open()
    expect(labels()).toEqual(['John 3:17', 'John 3:16', 'John 4:1'])
    expect(find('.memory')!.textContent).toContain('in 5 days')
  })
  it('adds the selected verses, and says so when one is there already', async () => {
    const api = await open([])
    expect(isOff('Add these verses')).toBe(true)
    expect(isOff('Print cards…')).toBe(true)
    await show('jn 3:16, 3:18')
    await click(button('Add these verses'))
    expect(kept(api)).toEqual([verse(3, 16, 0, '2027-01-05'), verse(3, 18, 0, '2027-01-05')])
    expect(find('.reading-pane')!.textContent).toContain('Added to your memory verses: John 3:16, John 3:18.')
    api.setMemory.mockClear()
    await click(button('Add these verses'))
    expect(api.setMemory).not.toHaveBeenCalled()
    expect(find('.reading-pane')!.textContent).toContain('John 3:16 is already in your list.')
  })
  it('adds a right-clicked verse, or the selected passage it is in', async () => {
    const api = await open([])
    const add = async (key: string) => {
      await settle(() => find(`.reading [data-verse-key="${key}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })))
      await click(all('[role="menuitem"]').find(b => b.textContent === 'Add to memory verses'))
    }
    await show('jn 3:2-3')
    await add('43.3.1')
    expect(kept(api)).toEqual([verse(3, 1, 0, '2027-01-05')])
    await add('43.3.3')
    expect(kept(api)[1]).toMatchObject({ startVerse: 2, endVerse: 3 })
  })
  it('removes a verse, and Undo brings it back until something else changes', async () => {
    const api = await open()
    await click(find('[aria-label="Remove John 3:16"]'))
    expect(labels()).toEqual(['John 3:17', 'John 4:1'])
    await click(button('Undo'))
    expect(kept(api)).toEqual(LIST)
    expect(button('Undo')).toBeUndefined()
  })
  it('opens a verse for the user alone', async () => {
    const api = await open()
    await click(button('Present ▶'))
    api.present.mockClear()
    await click(button('John 4:1'))
    await settle()
    expect(title()).toBe('John 4')
    expect(api.present).not.toHaveBeenCalled()
    expect(api.addRecent).not.toHaveBeenCalled()
  })
  it('never writes over a list it could not read, and says when one could not be saved', async () => {
    let works = false
    const api = await open(LIST, { getMemory: async () => (works ? LIST : Promise.reject(new Error('busy'))) })
    expect(find('[role="tablist"] ~ [role="alert"]')!.textContent).toContain("couldn't be read")
    await show('jn 3:18')
    await settle(() => find('.reading [data-verse-key="43.3.18"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })))
    await click(all('[role="menuitem"]').find(b => b.textContent === 'Add to memory verses'))
    expect(api.setMemory).not.toHaveBeenCalled()
    works = true
    await click(button('Retry'))
    expect(labels()).toHaveLength(3)
    api.setMemory.mockRejectedValueOnce(new Error('full'))
    await click(find('[aria-label="Remove John 3:16"]'))
    expect(find('.memory [role="alert"]')!.textContent).toContain("Couldn't save your memory verses.")
    await click(button('Undo'))
    expect(find('.memory [role="alert"]')).toBeNull()
  })
  it('makes tomorrow today at midnight', async () => {
    await open([verse(3, 16, 1, '2027-01-06')])
    expect(find('.memory')!.textContent).toContain('tomorrow')
    vi.setSystemTime(new Date(2027, 0, 6, 0, 0, 1))
    await settle(() => vi.advanceTimersByTime(31_000))
    expect(isOff('Practice due verses')).toBe(false)
  })
})

describe('practicing alone', () => {
  it('hides more words each time, with buttons and keys, and goes back', async () => {
    await open()
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(practice()!.textContent).toContain('John 3:16')
    expect(document.activeElement).toBe(practice())
    expect(hiddenWords()).toHaveLength(0)
    const text = find('.practice__text')!.textContent
    await click(button('Hide more'))
    const first = hiddenWords().length
    expect(first).toBeGreaterThan(0)
    await press('PageDown')
    expect(hiddenWords().length).toBeGreaterThan(first)
    await press('ArrowLeft')
    expect(hiddenWords()).toHaveLength(first)
    for (let i = 0; i < 9; i++) await press('ArrowRight')
    expect(hiddenWords()).toHaveLength(words().length)
    expect(isOff('Hide more')).toBe(true)
    expect(find('.practice__text')!.textContent).toBe(text)
    await click(button('Show all'))
    expect(hiddenWords()).toHaveLength(0)
  })
  it('goes through the due verses, keeps each answer, and says when it is done', async () => {
    const api = await open()
    await click(button('Practice due verses'))
    expect(practice()!.textContent).toContain('Verse 1 of 2')
    await click(button('Hide more'))
    await click(button('Not yet'))
    expect(kept(api)[1]).toMatchObject({ stage: 0, due: '2027-01-06' })
    expect(find('.practice h2')!.textContent).toBe('John 3:16')
    expect(hiddenWords()).toHaveLength(0)
    await click(button('I knew it'))
    expect(kept(api)[0]).toMatchObject({ stage: 2, due: '2027-01-08' })
    expect(kept(api)[1]).toMatchObject({ stage: 0, due: '2027-01-06' })
    expect(practice()!.textContent).toContain('Done for today')
    await click(button('Close'))
    expect(practice()).toBeNull()
  })
  it('closes after one verse; Esc closes without an answer; nothing reaches the display', async () => {
    const api = await open()
    await show('jn 3:18')
    await click(button('Present ▶'))
    api.present.mockClear()
    api.scroll.mockClear()
    await click(find('[aria-label="Practice John 3:16"]'))
    for (const key of ['PageDown', 'ArrowRight', 'b', 'n', 'Escape']) await press(key)
    expect(practice()).toBeNull()
    expect(api.setMemory).not.toHaveBeenCalled()
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('I knew it'))
    expect(practice()).toBeNull()
    expect(api.present).not.toHaveBeenCalled()
    expect(api.scroll).not.toHaveBeenCalled()
  })
  it('offers to try again when the verse cannot be opened', async () => {
    const api = await open()
    api.loadGroups.mockRejectedValueOnce(new Error('no'))
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(practice()!.textContent).toContain("Couldn't open the verse.")
    expect(isOff('I knew it')).toBe(true)
    await click(button('Retry'))
    expect(words().length).toBeGreaterThan(0)
  })
})

describe('practicing with the class', () => {
  const begin = async (more: Partial<ControlApi> = {}) => {
    const api = await open(LIST, more)
    await show('jn 4:2')
    await click(button('Present ▶'))
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('Practice with the class'))
    return api
  }
  it('needs the display', async () => {
    await open()
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(isOff('Practice with the class')).toBe(true)
    expect(practice()!.textContent).toContain('Click Present first')
  })
  it('shows the passage with blanks, while the user sees every word', async () => {
    const api = await begin()
    expect(sent(api)).toMatchObject({ groups: [{ label: 'John 3:16' }], hidden: [], strongs: null, map: null, blank: false })
    await press('PageDown')
    const { hidden, groups } = sent(api)
    expect(hidden!.length).toBeGreaterThan(0)
    expect(groups).toHaveLength(1)
    expect(hiddenWords()).toHaveLength(0)
    expect(all('.practice__text .is-marked')).toHaveLength(hidden!.length)
    await press('ArrowLeft')
    expect(sent(api).hidden).toEqual([])
    expect(button('I knew it')).toBeUndefined()
    await press('ArrowDown')
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'lineDown' })
    await press('b')
    expect(sent(api)).toMatchObject({ blank: true, groups: [{ label: 'John 3:16' }] })
    await press('ArrowRight')
    expect(sent(api).blank).toBe(true)
  })
  it('puts back what was there: Finish, Esc, and closing; the schedule does not change', async () => {
    const api = await begin()
    await click(button('Finish'))
    expect(sent(api)).toMatchObject({ groups: [{ label: 'John 4:2' }], blank: false })
    expect(sent(api).hidden).toBeUndefined()
    await click(button('Practice with the class'))
    await press('Escape')
    expect(sent(api).groups[0].label).toBe('John 4:2')
    expect(practice()).not.toBeNull()
    await press('Escape')
    expect(practice()).toBeNull()
    expect(api.setMemory).not.toHaveBeenCalled()
  })
  it('puts back a blank screen', async () => {
    const api = await open()
    await show('jn 4:2')
    await click(button('Present ▶'))
    await click(button('Blank'))
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('Practice with the class'))
    expect(sent(api).blank).toBe(false)
    await click(button('Finish'))
    expect(sent(api)).toMatchObject({ blank: true, groups: [{ label: 'John 4:2' }] })
  })
  it('ends when presenting ends', async () => {
    const ended = new Set<() => void>()
    const api = await begin({ onPresentingEnded: cb => (ended.add(cb), () => ended.delete(cb)) })
    api.present.mockClear()
    await settle(() => ended.forEach(cb => cb()))
    expect(button('Finish')).toBeUndefined()
    expect(button('I knew it')).toBeDefined()
    await press('ArrowRight')
    await press('Escape')
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('printing cards', () => {
  it('saves the ticked verses', async () => {
    const exportCards = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Memory verses.pdf', openError: null }))
    await open(LIST, { exportCards })
    await click(button('Print cards…'))
    expect(all('.cards-print__verses label').map(l => l.textContent)).toEqual(['John 3:16', 'John 3:17', 'John 4:1'])
    await click(button('Select none'))
    expect(isOff('Save…')).toBe(true)
    await click(button('Select all'))
    await click(all('.cards-print__verses input')[1])
    await click(button('Save…'))
    expect((exportCards.mock.calls as unknown[][])[0][0]).toEqual({ verses: [LIST[0], LIST[2]], format: 'pdf', open: true })
    expect(find('.cards-print [role="status"]')!.textContent).toBe('Saved: Memory verses.pdf')
    await press('Escape')
    expect(find('.cards-print')).toBeNull()
  })
})
```

```diff
--- a/tests/renderer/AudioDisplay.test.tsx
+++ b/tests/renderer/AudioDisplay.test.tsx
@@ -4,4 +4,5 @@
 import { LIBRIVOX_CHAPTERS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
 import type { ChapterRef } from '../../src/shared/chapters'
+import type { MemoryVerse } from '../../src/shared/memory'
 import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
 import type { DisplayState } from '../../src/shared/types'
@@ -33,8 +34,9 @@
 
 /** Genesis 1 open and presenting, Follow audio ticked, with a verse every ten seconds. */
-async function open(o: { followAudio?: boolean; starts?: number[] | null; autoContinue?: boolean } = {}) {
+async function open(o: { followAudio?: boolean; memory?: MemoryVerse[]; starts?: number[] | null; autoContinue?: boolean } = {}) {
   const starts = o.starts === undefined ? Array.from({ length: 31 }, (_, i) => 0.5 + i * 10) : o.starts
   const state = { ...READY, prefs: { ...READY.prefs, autoContinue: o.autoContinue ?? false } }
   const api = await openStudyWindow({
+    getMemory: async () => o.memory ?? [],
     getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, followAudio: o.followAudio ?? true }),
     getAudioState: async () => state,
@@ -63,4 +65,22 @@
   })
 
+  it('is quiet while the class practices by heart, and the chapter comes back after', async () => {
+    const { last, labels } = await open({ memory: [{ bookId: 1, startChapter: 1, startVerse: 2, endChapter: 1, endVerse: 2, stage: 0, due: '2026-01-01' }] })
+    await click(button('Present ▶'))
+    await play()
+    await settle()
+    await at(12)
+    if (!button('Memory')) await click(find('section[aria-label="Lists"] .section__head button'))
+    await click(button('Memory'))
+    await click(find('[aria-label="Practice Genesis 1:2"]'))
+    await click(button('Practice with the class'))
+    expect(find('.audio-bar button[aria-label="Play"]')).not.toBeNull()
+    expect(labels()).toEqual(['Genesis 1:2'])
+    expect(last().reading).toBeUndefined()
+    await click(button('Finish'))
+    expect(labels()).toEqual(['Genesis 1'])
+    expect(last().reading).toBe('1.1.2')
+  })
+
   it('shows the chapter being read with its verse marked; the mark stays on pause and goes at the end', async () => {
     const { last, labels } = await open()
```

```diff
--- a/tests/renderer/LessonStudy.test.tsx
+++ b/tests/renderer/LessonStudy.test.tsx
@@ -31,5 +31,5 @@
     await openStudyWindow({ ...OPEN, getLesson: vi.fn(async () => KEPT) })
     const tabs = all('.list-tab').map(t => t.textContent)
-    expect(tabs).toEqual(['Lesson', 'Recent', 'Plan'])
+    expect(tabs).toEqual(['Lesson', 'Recent', 'Plan', 'Memory'])
     expect(find('.lesson')!.textContent).toContain('Psalms')
     expect(find('.lesson')!.textContent).toContain('Psalms 23')
```

```diff
--- a/tests/helpers/fakeControlApi.ts
+++ b/tests/helpers/fakeControlApi.ts
@@ -7,4 +7,5 @@
 import type { ArticleText, DictionaryRow } from '../../src/shared/dictionary'
 import { readingDates, type MadePlan, type PlanChoices, type PlanPrintRequest, type ReadingPlan } from '../../src/shared/readingPlan'
+import type { CardsRequest, MemoryVerse } from '../../src/shared/memory'
 import type { SearchHit } from '../../src/shared/search'
 import type { KeptLesson, LessonFileResult, SaveLessonResult } from '../../src/shared/lesson'
@@ -124,4 +125,7 @@
     setPlan: vi.fn(async (_: ReadingPlan) => {}),
     exportPlan: vi.fn(async (_: PlanPrintRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
+    getMemory: vi.fn(async (): Promise<MemoryVerse[]> => []),
+    setMemory: vi.fn(async (_: MemoryVerse[]) => {}),
+    exportCards: vi.fn(async (_: CardsRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
     getLesson: vi.fn(async (): Promise<KeptLesson | null> => null),
     setLesson: vi.fn(async () => {}),
```

- [ ] **Step 2:** Run the three. Expected: the new tests fail, there is no Memory tab.
- [ ] **Step 3: The calls to the main process**

```diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -59,4 +59,7 @@
   setPlan: 'plan:set',
   exportPlan: 'plan:export',
+  getMemory: 'memory:get',
+  setMemory: 'memory:set',
+  exportCards: 'memory:cards',
   removeRecent: 'recent:remove',
   clearRecent: 'recent:clear',
```

```diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -9,4 +9,5 @@
 import type { HandoutRequest, LessonExportRequest, LessonExportResult } from './lessonExport'
 import type { MapEntry } from './maps'
+import type { CardsRequest, MemoryVerse } from './memory'
 import type { BringInResult, VerseNote } from './notes'
 import type { OpenLinkResult, ResourceLink } from './resourceLinks'
@@ -127,4 +128,9 @@
   /** Saves a plan as a file to print. */
   exportPlan(request: PlanPrintRequest): Promise<LessonExportResult>
+  /** The verses being learned by heart. */
+  getMemory(): Promise<MemoryVerse[]>
+  setMemory(list: MemoryVerse[]): Promise<void>
+  /** Saves memory verses as cards to print and cut out. */
+  exportCards(request: CardsRequest): Promise<LessonExportResult>
   listFonts(): Promise<string[]>
   getDisplayInfo(): Promise<DisplayInfo>
```

```diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -73,4 +73,7 @@
     setPlan: plan => ipcRenderer.invoke(IPC.setPlan, plan),
     exportPlan: request => ipcRenderer.invoke(IPC.exportPlan, request),
+    getMemory: () => ipcRenderer.invoke(IPC.getMemory),
+    setMemory: list => ipcRenderer.invoke(IPC.setMemory, list),
+    exportCards: request => ipcRenderer.invoke(IPC.exportCards, request),
     listFonts: () => ipcRenderer.invoke(IPC.listFonts),
     getDisplayInfo: () => ipcRenderer.invoke(IPC.getDisplayInfo),
```

```diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -40,4 +40,6 @@
 import { chapterWords, makePlan, normalizeChoices, normalizePlanPrint, type ChapterWords } from '../shared/readingPlan'
 import { exportPlan } from './planExport/exportPlan'
+import { normalizeCards } from '../shared/memory'
+import { exportCards } from './memoryExport/exportCards'
 import type { UserDb } from './userDb'
 
@@ -141,4 +143,10 @@
     return request ? exportPlan(request, documentDeps('Save reading plan')) : { kind: 'error', message: 'There is no plan to print.' }
   })
+  ipcMain.handle(IPC.getMemory, () => ctx.user.getMemory())
+  ipcMain.handle(IPC.setMemory, (_e, raw: unknown) => ctx.user.setMemory(raw))
+  ipcMain.handle(IPC.exportCards, async (_e, raw: unknown): Promise<LessonExportResult> => {
+    const request = normalizeCards(raw)
+    return request ? exportCards(request, ctx.bible, documentDeps('Save memory verse cards')) : { kind: 'error', message: 'There are no verses to print.' }
+  })
 
   ipcMain.handle(IPC.verseCounts, () => ctx.bible.verseCounts())
```

- [ ] **Step 4: Share today's date with the reading plan**: `src/renderer/src/control/useToday.ts`

```ts
import { useEffect, useState } from 'react'
import { localDate } from '../../../shared/readingPlan'

/** Today's date, also after midnight without a restart. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate(new Date())), 30_000)
    return () => clearInterval(timer)
  }, [])
  return today
}
```

```diff
--- a/src/renderer/src/control/usePlan.ts
+++ b/src/renderer/src/control/usePlan.ts
@@ -1,4 +1,5 @@
 import { useEffect, useState } from 'react'
-import { localDate, moveUnread, tick, type ReadingPlan } from '../../../shared/readingPlan'
+import { moveUnread, tick, type ReadingPlan } from '../../../shared/readingPlan'
+import { useToday } from './useToday'
 
 export interface PlanControl {
@@ -15,14 +16,4 @@
 }
 
-/** Today's date, also after midnight without a restart. */
-function useToday(): string {
-  const [today, setToday] = useState(() => localDate(new Date()))
-  useEffect(() => {
-    const timer = setInterval(() => setToday(localDate(new Date())), 30_000)
-    return () => clearInterval(timer)
-  }, [])
-  return today
-}
-
 /** The reading plan being followed. Every change is kept at once. */
 export function usePlan(): PlanControl {
```

- [ ] **Step 5: The list**, `src/renderer/src/control/useMemory.ts`

```ts
import { useCallback, useEffect, useState } from 'react'
import { addMemory, answerMemory, removeMemory, type MemoryVerse } from '../../../shared/memory'
import type { BibleIndex, VerseSpan } from '../../../shared/types'
import { useToday } from './useToday'

export interface MemoryControl {
  /** undefined until it has been read. */
  list: MemoryVerse[] | undefined
  today: string
  /** The list could not be read, so nothing is written over it, or the last change is not in the database. */
  failed: 'read' | 'save' | null
  retry(): void
  /** Adds passages and says what happened. */
  add(spans: VerseSpan[], index: BibleIndex): string
  answer(span: VerseSpan, knew: boolean): void
  remove(span: VerseSpan): void
  /** Takes the last removal back; null once something else has changed. */
  undo: (() => void) | null
}

/** The verses being learned by heart. Every change is kept at once. */
export function useMemory(): MemoryControl {
  const today = useToday()
  const [list, setList] = useState<MemoryVerse[]>()
  const [before, setBefore] = useState<MemoryVerse[] | null>(null)
  const [failed, setFailed] = useState<MemoryControl['failed']>(null)

  const read = useCallback(() => {
    setFailed(null)
    window.bible.control.getMemory().then(setList, () => setFailed('read'))
  }, [])
  useEffect(read, [read])

  const keep = (next: MemoryVerse[], undo: MemoryVerse[] | null = null) => {
    setList(next)
    setBefore(undo)
    window.bible.control.setMemory(next).then(
      () => setFailed(null),
      () => setFailed('save'),
    )
  }
  return {
    list,
    today,
    failed,
    retry: read,
    add: (spans, index) => {
      if (!list) return "Your memory verses couldn't be read."
      const added = addMemory(list, spans, index, today)
      if (added.list !== list) keep(added.list)
      return added.message
    },
    answer: (span, knew) => list && keep(answerMemory(list, span, knew, today)),
    remove: span => list && keep(removeMemory(list, span), list),
    undo: before && (() => keep(before)),
  }
}
```

- [ ] **Step 6: The tab**, `src/renderer/src/control/MemoryPanel.tsx`

```tsx
import { dueLater, dueNow, dueText, type MemoryVerse } from '../../../shared/memory'
import { spanLabel } from '../../../shared/parser'
import type { VerseSpan } from '../../../shared/types'
import type { MemoryControl } from './useMemory'
import './memory.css'

interface Props {
  control: MemoryControl
  /** Adds the selected passages; null when none are selected. */
  onAdd: (() => void) | null
  onOpen(span: VerseSpan): void
  onPractice(verses: MemoryVerse[]): void
  onPrint(): void
}

/** The Memory tab: the verses being learned by heart, and when each comes back. */
export function MemoryPanel({ control, onAdd, onOpen, onPractice, onPrint }: Props) {
  const { list, today, failed } = control
  if (!list)
    return failed ? (
      <p className="error-text" role="alert">
        Your memory verses couldn&apos;t be read.{' '}
        <button type="button" className="link-btn" onClick={control.retry}>
          Retry
        </button>
      </p>
    ) : (
      <p className="muted">Loading…</p>
    )
  const now = dueNow(list, today)
  const later = dueLater(list, today)
  const rows = (verses: MemoryVerse[], due: boolean) => (
    <ul>
      {verses.map(v => {
        const label = spanLabel(v)
        return (
          <li key={label} className="memory-verse">
            <button type="button" className="link-btn" onClick={() => onOpen(v)}>
              {label}
            </button>
            {!due && <span className="muted">{dueText(v.due, today)}</span>}
            <button type="button" className="btn btn--small" aria-label={`Practice ${label}`} onClick={() => onPractice([v])}>
              Practice
            </button>
            <button type="button" className="icon-btn" title={`Remove ${label}`} aria-label={`Remove ${label}`} onClick={() => control.remove(v)}>
              ×
            </button>
          </li>
        )
      })}
    </ul>
  )
  return (
    <section className="list memory" aria-label="Memory verses">
      {failed && (
        <p className="error-text" role="alert">
          Couldn&apos;t save your memory verses.
        </p>
      )}
      <div className="button-row">
        <button type="button" className="btn btn--small btn--primary" disabled={now.length === 0} onClick={() => onPractice(now)}>
          Practice due verses
        </button>
        <button type="button" className="btn btn--small" disabled={!onAdd} title="Add the selected verses to this list" onClick={onAdd ?? undefined}>
          Add these verses
        </button>
        <button type="button" className="btn btn--small" disabled={list.length === 0} onClick={onPrint}>
          Print cards…
        </button>
      </div>
      {control.undo && (
        <p className="muted" role="status">
          Removed.{' '}
          <button type="button" className="link-btn" onClick={control.undo}>
            Undo
          </button>
        </p>
      )}
      {list.length === 0 ? (
        <p className="muted">Select a verse, then click Add these verses. You can also right-click a verse.</p>
      ) : (
        <>
          <h4>Due today</h4>
          {now.length > 0 ? rows(now, true) : <p className="muted">Nothing is due today.</p>}
          {later.length > 0 && (
            <>
              <h4>Later</h4>
              {rows(later, false)}
            </>
          )}
        </>
      )}
    </section>
  )
}
```

- [ ] **Step 7: Practicing**, `src/renderer/src/control/PracticeWindow.tsx`

```tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { hidingSteps, wordId, type MemoryVerse } from '../../../shared/memory'
import { verseWords } from '../../../shared/handout'
import { spanLabel } from '../../../shared/parser'
import type { DisplayGroup, RefGroup, VerseSpan } from '../../../shared/types'
import type { Presenting } from './usePresenting'
import './memory.css'

interface Props {
  /** The verses to go through, one after the other. */
  verses: MemoryVerse[]
  presenting: Presenting
  onAnswer(span: VerseSpan, knew: boolean): void
  /** Practice with the class begins: the audio must be quiet. */
  onClass(): void
  onClose(): void
}

const passage = (s: VerseSpan): RefGroup => ({
  bookId: s.bookId, startChapter: s.startChapter, startVerse: s.startVerse, endChapter: s.endChapter, endVerse: s.endVerse,
  label: spanLabel(s), whole: false, inputStart: 0, inputEnd: 0,
})

/** The passage with some words hidden, or only marked as hidden from the class. */
function PracticeText({ group, hidden, marked }: { group: DisplayGroup; hidden: ReadonlySet<string>; marked: boolean }) {
  const chapters = group.verses[0]?.chapter !== group.verses.at(-1)?.chapter
  return (
    <div className="practice__text">
      {group.verses.map(v => {
        const key = `${v.bookId}.${v.chapter}.${v.verse}`
        let at = 0
        const parts = verseWords(v.text).flatMap(w => {
          const before = v.text.slice(at, w.start)
          at = w.end
          return [
            before,
            <span key={w.at} className={hidden.has(wordId(key, w.at)) ? (marked ? 'is-marked' : 'is-hidden') : undefined}>
              {w.word}
            </span>,
          ]
        })
        return (
          <p key={key}>
            {group.verses.length > 1 && <sup>{chapters ? `${v.chapter}:${v.verse}` : v.verse}</sup>} {parts}
            {v.text.slice(at)}
          </p>
        )
      })}
    </div>
  )
}

/** Practicing by heart: a few more words are hidden at each step, for the user alone or on the display for the class. */
export function PracticeWindow({ verses, presenting, onAnswer, onClass, onClose }: Props) {
  const [nth, setNth] = useState(0)
  const [step, setStep] = useState(0)
  const [groups, setGroups] = useState<DisplayGroup[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [withClass, setWithClass] = useState(false)
  const verse = verses[nth] as MemoryVerse | undefined

  // The keys must come here, not to the button behind this window, nor to a list in its own window.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!document.hasFocus()) window.focus()
    panel.current?.focus()
  }, [])

  useEffect(() => {
    if (!verse) return
    let live = true
    setGroups(null)
    setFailed(false)
    setStep(0)
    window.bible.control.loadGroups([passage(verse)]).then(
      g => live && (g[0]?.verses.length > 0 ? setGroups(g) : setFailed(true)),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [verse, tries])

  const steps = useMemo(
    () => (groups ? hidingSteps(groups[0].verses.map(v => ({ key: `${v.bookId}.${v.chapter}.${v.verse}`, text: v.text }))) : []),
    [groups],
  )
  const hidden = useMemo(() => steps.slice(0, step).flat(), [steps, step])

  const show = useRef(presenting)
  show.current = presenting
  useEffect(() => {
    if (withClass && groups && verse) show.current.practice({ passages: [passage(verse)], groups, strongs: null, map: null, hidden })
  }, [withClass, hidden])
  useEffect(() => {
    if (!presenting.presenting) setWithClass(false)
  }, [presenting.presenting])
  // However this window closes, the display gets back what it had.
  useEffect(() => () => show.current.finishPractice(), [])

  const begin = () => {
    onClass()
    setStep(0)
    setWithClass(true)
  }
  const finish = () => {
    setWithClass(false)
    setStep(0)
    presenting.finishPractice()
  }
  const more = () => setStep(s => Math.min(s + 1, steps.length))
  const back = () => setStep(s => Math.max(s - 1, 0))
  const answer = (knew: boolean) => {
    if (!verse) return
    onAnswer(verse, knew)
    if (verses.length === 1) onClose()
    else setNth(n => n + 1)
  }

  // Runs before the study window's own key handler: no key may clear or scroll the display, or step the lesson, from here.
  const latest = useRef<(key: string) => boolean>(() => false)
  latest.current = key => {
    if (key === 'Escape') withClass ? finish() : onClose()
    else if (key === 'ArrowRight' || key === 'PageDown') more()
    else if (key === 'ArrowLeft' || key === 'PageUp') back()
    else if (key === 'ArrowDown' && withClass) window.bible.control.scroll({ kind: 'lineDown' })
    else if (key === 'ArrowUp' && withClass) window.bible.control.scroll({ kind: 'lineUp' })
    else if (key.toLowerCase() === 'b' && withClass) presenting.toggleBlank()
    else return false
    return true
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || !latest.current(e.key)) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const button = (label: string, onClick: () => void, o: { primary?: boolean; off?: boolean; title?: string } = {}) => (
    <button type="button" className={o.primary ? 'btn btn--primary' : 'btn'} disabled={o.off} title={o.title} onClick={onClick}>
      {label}
    </button>
  )
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Practice">
      <div className="help-panel practice" ref={panel} tabIndex={-1}>
        {!verse ? (
          <>
            <h2>Done for today</h2>
            <p>You have gone through every verse that was due.</p>
            <div className="button-row">{button('Close', onClose, { primary: true })}</div>
          </>
        ) : (
          <>
            <div className="practice__head">
              <h2>{spanLabel(verse)}</h2>
              {verses.length > 1 && <span className="muted">{`Verse ${nth + 1} of ${verses.length}`}</span>}
              {withClass && <strong className="practice__class">The class is practicing</strong>}
            </div>
            {failed ? (
              <p className="error-text" role="alert">
                Couldn&apos;t open the verse.{' '}
                <button type="button" className="link-btn" onClick={() => setTries(n => n + 1)}>
                  Retry
                </button>
              </p>
            ) : groups ? (
              <PracticeText group={groups[0]} hidden={new Set(hidden)} marked={withClass} />
            ) : (
              <p className="muted">Loading…</p>
            )}
            {withClass && <p className="muted">You see every word. The class sees a blank for each marked one. Up and Down arrow scroll the display.</p>}
            <div className="button-row">
              {button('Go back', back, { off: step === 0, title: 'Left arrow or Page Up' })}
              {button('Hide more', more, { primary: true, off: step >= steps.length, title: 'Right arrow or Page Down' })}
              {button('Show all', () => setStep(0), { off: step === 0 })}
              <span className="muted" role="status">{`Step ${step} of ${steps.length}`}</span>
            </div>
            <div className="button-row practice__foot">
              {withClass ? (
                <>
                  {button(presenting.blank ? 'Unblank' : 'Blank', presenting.toggleBlank, { title: 'Hide the display, or bring it back (B)' })}
                  {button('Finish', finish, { title: 'Put back what was on the display (Esc)' })}
                </>
              ) : (
                <>
                  {button('I knew it', () => answer(true), { off: !groups })}
                  {button('Not yet', () => answer(false), { off: !groups })}
                  {button('Practice with the class', begin, {
                    off: !presenting.presenting || !groups,
                    title: presenting.presenting ? 'Show this passage on the display' : 'Click Present first',
                  })}
                  {!presenting.presenting && <span className="muted">Click Present first to practice with the class.</span>}
                  <span className="practice__close">{button('Close', onClose)}</span>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 8: Saving a file from a window**, shared with Print plan: `src/renderer/src/control/useFileSave.ts`

```ts
import { useEffect, useRef, useState } from 'react'
import type { LessonExportResult } from '../../../shared/lessonExport'

/** For a window that saves a file: whether it is busy, what came of it, and Esc to close when it is not. */
export function useFileSave(onSave: () => Promise<LessonExportResult>, onClose: () => void) {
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
  return { busy, status, save }
}
```

```diff
--- a/src/renderer/src/control/PlanPrintDialog.tsx
+++ b/src/renderer/src/control/PlanPrintDialog.tsx
@@ -1,5 +1,5 @@
-import { useEffect, useRef, useState } from 'react'
 import type { LessonExportResult } from '../../../shared/lessonExport'
 import { PLAN_TITLE_MAX, type PlanPrintRequest } from '../../../shared/readingPlan'
+import { useFileSave } from './useFileSave'
 
 export type PlanPrintPrefs = Omit<PlanPrintRequest, 'plan' | 'title'>
@@ -16,34 +16,5 @@
 /** Print plan: saves it as Word or PDF, to print from there. */
 export function PlanPrintDialog({ title, onTitle, prefs, onPrefs, onSave, onClose }: Props) {
-  const [busy, setBusy] = useState(false)
-  const [status, setStatus] = useState<string | null>(null)
-
-  // Runs before the study window's own key handler, so Esc can never clear the display from here.
-  const latest = useRef({ busy, onClose })
-  latest.current = { busy, onClose }
-  useEffect(() => {
-    const onKey = (e: KeyboardEvent) => {
-      if (e.key !== 'Escape') return
-      e.preventDefault()
-      e.stopPropagation()
-      if (!latest.current.busy) latest.current.onClose()
-    }
-    window.addEventListener('keydown', onKey, true)
-    return () => window.removeEventListener('keydown', onKey, true)
-  }, [])
-
-  const save = async () => {
-    setBusy(true)
-    setStatus(null)
-    try {
-      const r = await onSave()
-      if (r.kind === 'saved') setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
-      else if (r.kind === 'error') setStatus(`Could not save: ${r.message}`)
-    } catch (e) {
-      setStatus(`Could not save: ${(e as Error).message}`)
-    } finally {
-      setBusy(false)
-    }
-  }
+  const { busy, status, save } = useFileSave(onSave, onClose)
   const radio = <K extends 'numbers' | 'format'>(key: K, value: PlanPrintPrefs[K], label: string) => (
     <label className="export-choice">
```

- [ ] **Step 9: Print cards**, `src/renderer/src/control/CardsPrintDialog.tsx`

```tsx
import { useState } from 'react'
import type { LessonExportFormat, LessonExportResult } from '../../../shared/lessonExport'
import { inBibleOrder, type CardsRequest, type MemoryVerse } from '../../../shared/memory'
import { spanLabel } from '../../../shared/parser'
import { useFileSave } from './useFileSave'
import './memory.css'

export type CardsFilePrefs = Omit<CardsRequest, 'verses'>

interface Props {
  list: MemoryVerse[]
  prefs: CardsFilePrefs
  onPrefs(prefs: CardsFilePrefs): void
  onSave(verses: MemoryVerse[]): Promise<LessonExportResult>
  onClose(): void
}

/** Print cards: saves the ticked verses as cards to cut out, in Word or PDF, to print from there. */
export function CardsPrintDialog({ list, prefs, onPrefs, onSave, onClose }: Props) {
  const verses = inBibleOrder(list)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const ticked = verses.filter(v => !off.has(spanLabel(v)))
  const { busy, status, save } = useFileSave(() => onSave(ticked), onClose)
  const format = (value: LessonExportFormat, label: string) => (
    <label className="export-choice">
      <input type="radio" name="cards-format" checked={prefs.format === value} onChange={() => onPrefs({ ...prefs, format: value })} />
      {label}
    </label>
  )
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Print cards">
      <div className="help-panel export-panel lesson-export cards-print">
        <h2>Print cards</h2>
        <p className="muted">Saves cards to cut out, eight to a page. A long passage gets a wider card.</p>
        <fieldset disabled={busy}>
          <legend>Verses</legend>
          <div className="button-row">
            <button type="button" className="btn btn--small" onClick={() => setOff(new Set())}>
              Select all
            </button>
            <button type="button" className="btn btn--small" onClick={() => setOff(new Set(verses.map(spanLabel)))}>
              Select none
            </button>
          </div>
          <div className="cards-print__verses">
            {verses.map(spanLabel).map(label => (
              <label key={label} className="export-choice export-choice--block">
                <input
                  type="checkbox"
                  checked={!off.has(label)}
                  onChange={e => setOff(new Set(e.target.checked ? [...off].filter(x => x !== label) : [...off, label]))}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Format</legend>
          {format('docx', 'Word (.docx)')}
          {format('pdf', 'PDF')}
          <label className="export-choice export-choice--block">
            <input type="checkbox" checked={prefs.open} onChange={e => onPrefs({ ...prefs, open: e.target.checked })} />
            Open it when saved
          </label>
        </fieldset>
        <div className="button-row">
          <button type="button" className="btn btn--primary" autoFocus disabled={busy || ticked.length === 0} onClick={() => void save()}>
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

- [ ] **Step 10: Their looks**, `src/renderer/src/control/memory.css`

```css
.memory .button-row {
  margin: 4px 0;
}
.memory h4 {
  margin: 8px 0 2px;
  font-size: 13px;
}
.memory-verse {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 1px 0;
}
.memory-verse .link-btn {
  flex: 1;
  min-width: 0;
}
.memory-verse .muted {
  margin: 0;
  font-size: 12px;
}
.memory .btn--small,
.cards-print .btn--small {
  padding: 1px 8px;
  font-size: 12px;
}
.memory .icon-btn {
  border: none;
  background: none;
  color: var(--muted);
  font: inherit;
  cursor: pointer;
}
.memory .icon-btn:hover {
  color: var(--error);
}
.practice:focus {
  outline: none;
}
.practice__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 14px;
}
.practice__class {
  color: var(--link);
}
.practice__text {
  max-height: 52vh;
  margin: 10px 0;
  overflow-y: auto;
  font: 22px/1.6 Georgia, serif;
}
.practice__text p {
  margin: 0 0 6px;
}
.practice__text sup {
  color: var(--number);
  font-size: 0.6em;
}
/* The word keeps its place, so nothing moves when it goes. */
.practice__text .is-hidden {
  color: transparent;
  text-decoration: underline 2px var(--text);
  text-decoration-skip-ink: none;
  text-underline-offset: 3px;
  user-select: none;
}
.practice__text .is-marked {
  border-radius: 3px;
  background: var(--match);
}
.practice__foot {
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.practice__close {
  margin-left: auto;
}
.cards-print__verses {
  max-height: 34vh;
  overflow-y: auto;
}
```

- [ ] **Step 11: Join it to the study window**

```diff
--- a/src/renderer/src/control/ListTabs.tsx
+++ b/src/renderer/src/control/ListTabs.tsx
@@ -1,3 +1,3 @@
-export type ListTab = 'lesson' | 'recent' | 'plan'
+export type ListTab = 'lesson' | 'recent' | 'plan' | 'memory'
 
 const TABS: { id: ListTab; label: string }[] = [
@@ -5,4 +5,5 @@
   { id: 'recent', label: 'Recent' },
   { id: 'plan', label: 'Plan' },
+  { id: 'memory', label: 'Memory' },
 ]
 
```

```diff
--- a/src/renderer/src/control/control.css
+++ b/src/renderer/src/control/control.css
@@ -825,4 +825,5 @@
 .list-tabs {
   display: flex;
+  flex-wrap: wrap;
   gap: 2px;
   margin-bottom: 8px;
@@ -835,5 +836,5 @@
   background: none;
   border-radius: 4px 4px 0 0;
-  padding: 4px 10px;
+  padding: 4px 9px;
   cursor: pointer;
   font: inherit;
```

```diff
--- a/src/renderer/src/control/PreviewMenu.tsx
+++ b/src/renderer/src/control/PreviewMenu.tsx
@@ -30,4 +30,6 @@
   /** Starts a note on the right-clicked verse; null when no verse was. */
   onAddNote?: (() => void) | null
+  /** Adds the right-clicked verse, or its selected passage, to the memory verses; null when no verse was. */
+  onAddMemory?: (() => void) | null
   /** The dictionary article on the right-clicked word; null when it has none. */
   lookUp?: { heading: string; onLookUp(): void } | null
@@ -50,4 +52,5 @@
   copy,
   onAddNote,
+  onAddMemory,
   lookUp,
 }: Props) {
@@ -110,4 +113,5 @@
         <>
           {item('Add note…', onAddNote, { enabled: true })}
+          {onAddMemory && item('Add to memory verses', onAddMemory, { enabled: true })}
           <div className="context-menu__sep" role="separator" />
         </>
```

```diff
--- a/src/renderer/src/control/ReadingPane.tsx
+++ b/src/renderer/src/control/ReadingPane.tsx
@@ -23,5 +23,5 @@
 const TOOLBAR_HEIGHT = 40
 const MENU_WIDTH = 190
-const MENU_HEIGHT = 340
+const MENU_HEIGHT = 370
 /** The verse-audio items, at most five and a separator. */
 const AUDIO_MENU_HEIGHT = 170
@@ -51,4 +51,6 @@
   /** "Add note…" on a right-clicked verse. */
   onAddNote?(verse: VerseRef): void
+  /** "Add to memory verses" on a right-clicked verse. */
+  onAddMemory?(verse: VerseRef): void
   /** The heading of the dictionary's article on a word, or null. */
   dictionaryWord?(p: VersePoint): string | null
@@ -386,4 +388,5 @@
           onClear={props.onClear}
           onAddNote={menu.verse && props.onAddNote ? () => props.onAddNote!(menu.verse!) : null}
+          onAddMemory={menu.verse && props.onAddMemory ? () => props.onAddMemory!(menu.verse!) : null}
           lookUp={heading && menu.point ? { heading, onLookUp: () => props.onDictionary?.(menu.point!) } : null}
           verseAudio={menu.verse ? (props.verseAudioMenu?.(menu.verse) ?? null) : null}
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -50,4 +50,9 @@
 import { PlanPrintDialog, type PlanPrintPrefs } from './PlanPrintDialog'
 import { usePlan } from './usePlan'
+import type { MemoryVerse } from '../../../shared/memory'
+import { CardsPrintDialog, type CardsFilePrefs } from './CardsPrintDialog'
+import { MemoryPanel } from './MemoryPanel'
+import { PracticeWindow } from './PracticeWindow'
+import { useMemory } from './useMemory'
 import { LessonExportDialog } from './LessonExportDialog'
 import { LessonList } from './LessonList'
@@ -184,4 +189,9 @@
   const [printPlan, setPrintPlan] = useState<ReadingPlan | null>(null)
   const [planPrint, setPlanPrint] = useState<PlanPrintPrefs>({ numbers: false, format: 'pdf', open: true })
+  const memory = useMemory()
+  /** The verses being practiced, while that window is open. */
+  const [practicing, setPracticing] = useState<MemoryVerse[] | null>(null)
+  const [cardsOpen, setCardsOpen] = useState(false)
+  const [cardFiles, setCardFiles] = useState<CardsFilePrefs>({ format: 'pdf', open: true })
   const [handoutFiles, setHandoutFiles] = useState({ format: DEFAULT_LESSON_EXPORT_PREFS.format, open: DEFAULT_LESSON_EXPORT_PREFS.open })
   const [styleOpen, setStyleOpen] = useState(false)
@@ -454,12 +464,13 @@
   }
 
-  /** Opens a plan's passage for the user alone: nothing goes to the display or into Recent. */
-  const openReading = (p: PlanPassage) => {
+  /** Opens a verse for the user alone: nothing goes to the display or into Recent. */
+  const openForUser = ({ verse, ...chapter }: VerseRef) => {
     byHand()
     toText()
     updatePrefs({ view: 'chapter' })
-    const chapter = { bookId: p.bookId, chapter: p.from }
-    reading.open(chapter, { ...chapter, verse: p.verses?.[0] ?? 1 })
+    reading.open(chapter, { ...chapter, verse })
   }
+  const openReading = (p: PlanPassage) => openForUser({ bookId: p.bookId, chapter: p.from, verse: p.verses?.[0] ?? 1 })
+  const addToMemory = (spans: VerseSpan[]) => index && notify(memory.add(spans, index))
   const goToPassage = (p: RefGroup) => {
     if (prefs.view === 'chapter') openAt(p)
@@ -886,5 +897,5 @@
   const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
-  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || styleOpen || audioOpen || settingsOpen
+  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen
   // Esc first drops dragged words (and their toolbar); only the next Esc clears.
   const dropWords = () => {
@@ -1048,4 +1059,12 @@
         ) : listTab === 'plan' ? (
           <PlanPanel control={plan} onOpen={openReading} onPrint={setPrintPlan} />
+        ) : listTab === 'memory' ? (
+          <MemoryPanel
+            control={memory}
+            onAdd={selection.passages.length > 0 ? () => addToMemory(selection.passages) : null}
+            onOpen={s => openForUser({ bookId: s.bookId, chapter: s.startChapter, verse: s.startVerse })}
+            onPractice={setPracticing}
+            onPrint={() => setCardsOpen(true)}
+          />
         ) : (
           <RecentList
@@ -1067,4 +1086,5 @@
           map={presenting.shown.map}
           reading={presenting.reading}
+          hidden={presenting.shown.hidden}
           styles={styles}
           blank={presenting.blank}
@@ -1296,4 +1316,5 @@
             onNote={showNotes}
             onAddNote={addNote}
+            onAddMemory={v => addToMemory([passageFor(selection.passages, v)])}
             dictionaryWord={p => dictionary.find(keysOf(p))}
             onDictionary={p => {
@@ -1453,4 +1474,22 @@
           />
         )}
+        {practicing && (
+          <PracticeWindow
+            verses={practicing}
+            presenting={presenting}
+            onAnswer={memory.answer}
+            onClass={() => player.status === 'playing' && togglePlay()}
+            onClose={() => setPracticing(null)}
+          />
+        )}
+        {cardsOpen && memory.list && (
+          <CardsPrintDialog
+            list={memory.list}
+            prefs={cardFiles}
+            onPrefs={setCardFiles}
+            onSave={verses => api().exportCards({ verses, ...cardFiles })}
+            onClose={() => setCardsOpen(false)}
+          />
+        )}
         {settingsOpen && (
           <SettingsDialog
```

- [ ] **Step 12:** Run `npm test` and `npm run typecheck`. Everything passes.
- [ ] **Step 13:** Commit: `feat(memory verses): the Memory tab, practicing and printing cards`.

### Task 5: The real app

**Files:** Create `e2e/memory-verses.spec.ts`; modify `e2e/lessons.spec.ts`.

- [ ] **Step 1: Write the test** `e2e/memory-verses.spec.ts`

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* Memory verses, driving the real app built by `npm run e2e`, with the real Bible and the real display window. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await standIns.stubOpenPath(app)
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const lists = () => page.locator('section[aria-label="Lists"]')
const memory = () => page.locator('.memory')
const practice = () => page.getByRole('dialog', { name: 'Practice' })
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const JOHN = 'For God so loved the world'

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('verses are added by the button and by right-click', async () => {
  const head = lists().getByRole('button', { name: /^\W*Lists$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await lists().getByRole('tab', { name: 'Memory' }).click()
  await picture(page, 'empty')
  await show('jn 3:16; ps 23')
  await button('Add these verses').click()
  await expect(memory()).toContainText('Psalms 23:1-6')
  await page.locator('.reading [data-verse-key="43.3.17"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add to memory verses' }).click()
  await expect(memory().locator('.memory-verse')).toHaveCount(3)
  await picture(page, 'list')
  await expect(button('Practice due verses')).toBeInViewport({ ratio: 1 })
  await expect(memory().locator('.memory-verse').first()).toBeInViewport({ ratio: 1 })
})

test('practicing alone hides words without moving the text, and the answer is kept over a restart', async () => {
  await button('Practice John 3:16').click()
  const text = practice().locator('.practice__text')
  await expect(text).toContainText(JOHN)
  const places = () => text.locator('span').evaluateAll(all => all.map(e => JSON.stringify(e.getBoundingClientRect())))
  const before = await places()
  await picture(page, 'alone-0')
  for (let i = 0; i < 2; i++) await button('Hide more').click()
  await picture(page, 'alone-2')
  expect(await places()).toEqual(before)
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(practice().getByRole('status')).toHaveText('Step 5 of 5')
  await expect(text.locator('.is-hidden')).toHaveCount(before.length)
  await practice().getByRole('button', { name: 'I knew it' }).click()
  await expect(practice()).toHaveCount(0)
  await expect(memory().locator('.memory-verse', { hasText: 'John 3:16' })).toContainText('tomorrow')
  await app.close()
  await launch()
  await lists().getByRole('tab', { name: 'Memory' }).click()
  await expect(memory().locator('.memory-verse', { hasText: 'John 3:16' })).toContainText('tomorrow')
})

test('the class sees blanks, the lines stay still, and Finish puts back what was there', async () => {
  await show('jn 11:35')
  const opened = app.waitForEvent('window')
  await button('Present ▶').click()
  const display = await opened
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await button('Practice Psalms 23:1-6').click()
  await button('Practice with the class').click()
  const verses = display.locator('.verse-view')
  await expect(verses).toContainText('The LORD is my shepherd')
  await expect(verses).not.toContainText('Jesus wept.')
  await expect(display.locator('.verse-heading')).toHaveText('Psalms 23:1-6')
  const places = () => display.locator('.verse-text').evaluateAll(all => all.flatMap(e => [...e.querySelectorAll('span span')].map(w => JSON.stringify(w.getBoundingClientRect()))))
  const before = await places()
  expect(before.length).toBeGreaterThan(100)
  const blanks = display.locator('.verse-blank')
  for (const key of ['ArrowRight', 'PageDown']) await page.keyboard.press(key)
  await expect(practice().getByRole('status')).toHaveText('Step 2 of 5')
  await expect(blanks).toHaveCount(await practice().locator('.is-marked').count())
  expect(await blanks.first().evaluate(e => getComputedStyle(e).color)).toBe('rgba(0, 0, 0, 0)')
  expect(await places()).toEqual(before)
  await picture(page, 'class-mine')
  await picture(display, 'class-display')
  await page.keyboard.press('PageUp')
  await expect(practice().getByRole('status')).toHaveText('Step 1 of 5')
  await button('Finish').click()
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await expect(display.locator('.verse-blank')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(practice()).toHaveCount(0)
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await button('Stop').click()
})

test('cards are saved as Word and PDF', async () => {
  await button('Print cards…').click()
  const dialog = page.getByRole('dialog', { name: 'Print cards' })
  await picture(page, 'print')
  for (const [label, ext] of [['Word (.docx)', 'docx'], ['PDF', 'pdf']]) {
    const path = join(work, `cards.${ext}`)
    await standIns.stubDialogs(app, { save: path })
    await dialog.getByLabel(label).check()
    await dialog.getByRole('button', { name: 'Save…' }).click()
    await expect(dialog.getByRole('status')).toHaveText(`Saved: cards.${ext}`)
    expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe(`Memory verses.${ext}`)
  }
  const word = strFromU8(unzipSync(new Uint8Array(readFileSync(join(work, 'cards.docx'))))['word/document.xml'])
  for (const text of [JOHN, 'John 3:16', 'John 3:17', 'Psalms 23:1-6']) expect(word).toContain(text)
  expect(readFileSync(join(work, 'cards.pdf')).subarray(0, 5).toString()).toBe('%PDF-')
  await page.keyboard.press('Escape')
  await button('Dark').click()
  await button('Practice Psalms 23:1-6').click()
  await expect(practice()).toContainText('The LORD is my shepherd')
  await page.keyboard.press('ArrowRight')
  await expect(practice().getByRole('status')).toHaveText('Step 1 of 5')
  await picture(page, 'dark')
})
```

```diff
--- a/e2e/lessons.spec.ts
+++ b/e2e/lessons.spec.ts
@@ -288,6 +288,6 @@
   test('A1-A6', async () => {
     await test.step('A1 open Lists in the Find column if folded', openLists)
-    await test.step('A2 tabs are Lesson, Recent and Plan; no Imported tab', async () => {
-      await expect(lists().getByRole('tab')).toHaveText(['Lesson', 'Recent', 'Plan'])
+    await test.step('A2 tabs are Lesson, Recent, Plan and Memory; no Imported tab', async () => {
+      await expect(lists().getByRole('tab')).toHaveText(['Lesson', 'Recent', 'Plan', 'Memory'])
     })
     await test.step('A3 Lesson tab shows "Imported list" with the old lines, numbered', async () => {
```

- [ ] **Step 2:** `npx electron-vite build`, then `npx playwright test e2e/memory-verses.spec.ts`. All 4 pass. Look at every picture it takes: the tab, practicing alone, both sides of class practice, printing, and dark.
- [ ] **Step 3: Prove the tests can fail.** Break each of these, see tests fail, and put it back: in `usePresenting.ts` let `showNow` through while practicing; in `verse.css` give `.verse-blank` `display: inline-block; width: 2em`; in `memory.ts` make `notYet` keep the stage; in `cardsDocx.ts` use `LineRuleType.EXACTLY`.
- [ ] **Step 4:** Open saved cards in Microsoft Word, in a hidden instance of its own, and look at them: eight cards on one page, one page only.
- [ ] **Step 5:** Commit: `test(memory verses): memory verses in the real app`.

### Task 6: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the failing test**, and see it fail

```diff
--- a/tests/renderer/HelpPanel.test.tsx
+++ b/tests/renderer/HelpPanel.test.tsx
@@ -250,4 +250,9 @@
   })
 
+  it('explains memory verses', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['Memory verses', 'Add these verses', 'Hide more', 'I knew it', 'Practice with the class', 'Print cards…']) expect(out).toContain(text)
+  })
+
   it('explains the yearly reading plan', () => {
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
```

- [ ] **Step 2: The help, the README and the release notes** (`date` is the day the installer is built)

```diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -307,4 +307,29 @@
         </p>
 
+        <h3>Memory verses</h3>
+        <p>
+          The <strong>Memory</strong> tab in Lists keeps the verses you want to learn by heart. You can practice alone or with the class.
+        </p>
+        <ul>
+          <li>
+            Select a verse or a passage of up to 12 verses, then click <strong>Add these verses</strong>. You can also right-click a
+            verse and choose <strong>Add to memory verses</strong>.
+          </li>
+          <li>
+            Click <strong>Practice</strong>, then <strong>Hide more</strong> to take away a few more words each time. Left and Right
+            arrow, or a clicker&apos;s Page Up and Page Down, go back and hide more.
+          </li>
+          <li>
+            Say the verse, check it, then click <strong>I knew it</strong> or <strong>Not yet</strong>. A verse you know comes back after
+            1 day, then 3 days, 1 week, 2 weeks, 1 month, 2 months and 4 months. One you do not know comes back tomorrow.
+          </li>
+          <li>
+            <strong>Practice with the class</strong> puts the passage on the display while you are presenting. The class sees the
+            blanks; you see every word. Up and Down arrow scroll the display. <strong>Finish</strong> puts back what was there before.
+          </li>
+          <li>
+            <strong>Print cards…</strong> saves the verses you tick as cards to cut out, as Word or PDF.
+          </li>
+        </ul>
         <h3>Yearly reading plan</h3>
         <p>
```

```diff
--- a/README.md
+++ b/README.md
@@ -28,4 +28,5 @@
 - Lessons: the **Lesson** tab in Lists holds a lesson, a list of passages and maps with private notes. Build it with **Add to lesson** while you read, save it as a `.txt` file (`Lesson: <title>`, then one reference or `map: <map name>` per line, with `> ` notes), and step through it with **N** / **P** or a clicker's Page Down / Page Up while presenting. **Export…** saves a lesson as a Word document or a PDF, with or without your notes. **Handout…** makes a page to print for the class from the lesson, with blanks to fill in (click the words, or **Suggest blanks**), your questions and a word list, and a separate answer sheet, as Word or PDF. They are kept in the lesson file as `#handout` lines. Old verse lists open as lessons. **Recent** keeps the references you typed and showed; click a line to open it, **Ctrl+click** and **Shift+click** select several, right-click (or **Delete**) deletes, and **Clear list** empties it (it asks first).
 - Yearly reading plan: the **Plan** tab in Lists takes you through the Bible in a year, with the Old and New Testament together or straight through, from any start day and with a free day each week if you want one. Tick off each day, move the unread days on if you fall behind, and print the plan as Word or PDF for the class.
+- Memory verses: the **Memory** tab in Lists keeps verses to learn by heart. Practice hides a few more words at each step, for you alone or on the display for the class, and verses you know come back less and less often. **Print cards…** saves them as cards to cut out, as Word or PDF.
 
 ### Studying
```

```diff
--- a/src/shared/releaseNotes.ts
+++ b/src/shared/releaseNotes.ts
@@ -9,4 +9,13 @@
 export const RELEASE_NOTES: ReleaseNote[] = [
   {
+    version: '0.1.37',
+    date: '2026-12-26',
+    changes: [
+      'Memory verses: the new Memory tab in Lists keeps the verses you want to learn by heart. Practice hides a few more words each time, and verses you know come back less and less often.',
+      'Practice with the class: the display shows the passage with blanks while you see every word.',
+      'Print your memory verses as cards to cut out, as Word or PDF.',
+    ],
+  },
+  {
     version: '0.1.36',
     date: '2026-12-26',
```

- [ ] **Step 3: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `memory-verses reading-plan handouts study-order dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes.
- [ ] **Step 4:** Commit: `docs(memory verses): help, README and release notes`.
- [ ] **Step 5:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
