# Bible Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Export the whole Bible, chosen books or typed passages to PDF (standard or large print, optionally with Strong's numbers) or plain text, from a new Export window.

**Architecture:** Pure code in `src/shared` decides what to export and lays out pages as positioned text. A worker thread reads `bible.db`, draws those pages with PDFKit and streams them to a temporary file, which the main process renames into place when complete. The window talks to the main process over IPC and never handles file paths.

**Tech Stack:** Electron 44, electron-vite 5, React 19, TypeScript, better-sqlite3, PDFKit 0.21, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-14-export-bible-design.md`

**Provenance:** The code here was prototyped outside the repo on 2026-12-14. Its full test suite and type check passed, and the worker ran from a packed `app.asar`. The Export window has only been tested with jsdom, and the installed app has not been built yet; Task 7 covers both. Whole-Bible results on this machine:

| Export | Time | Pages | File size |
|---|---|---|---|
| Standard | 3 s | 761 | 3.5 MB |
| Standard + Strong's | 7 s | 966 | 10 MB |
| Large print | 3 s | 2,988 | 5 MB |
| Large print + Strong's | 8 s | 3,843 | 12 MB |

## Global Constraints

- Branch: `feature/export-bible`. Leave the untracked `.idea/` and `commands.txt` alone; add files by name, never `git add .`.
- Only new dependencies: `pdfkit` (`^0.21.0`, runtime) and `@types/pdfkit` (`^0.17.7`, dev).
- PDF is US Letter (612 × 792 pt) with 54 pt margins and built-in Times fonts; nothing is embedded.
- Jesus' words are `#c00000`; Strong's numbers are `#555555`.
- Output text is UTF-8 with CRLF line endings.
- Esc and the other global shortcuts must never affect the display while the Export window is open.
- An existing file must stay untouched until the new one is complete.
- Run tests with `npm test`, or one file with `npm test -- <path>`. Type check with `npm run typecheck`. Vitest must run in Electron's Node, which `npm test` does.
- Do not run `npm run dist`: it bumps the version. Releases are the user's call.
- End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/exportSelection.ts` | Request types, book sets, validation, file names, size warning |
| `src/shared/exportLayout.ts` | Verses to pages of positioned text |
| `src/main/export/pdfWriter.ts` | Draws laid-out pages with PDFKit; measures text |
| `src/main/export/textWriter.ts` | Plain text for one book or passage |
| `src/main/export/runExport.ts` | Reads the database and writes one export to a file |
| `src/main/export/exportWorker.ts` | Thin worker-thread wrapper around `runExport` |
| `src/main/export/exportJob.ts` | One job at a time, cancel, temporary file, rename |
| `src/renderer/src/control/ExportPanel.tsx` | The Export window |

`runExport.ts` is split from the spec's `exportWorker.ts` so it can be tested without a thread.

---

### Task 1: What to export

**Files:**
- Create: `src/shared/exportSelection.ts`
- Test: `tests/shared/exportSelection.test.ts`

**Interfaces:**
- Consumes: `BOOKS`, `bookById` from `src/shared/books.ts`; `BibleIndex`, `VerseSpan` from `src/shared/types.ts`; `createIndex` from `src/shared/bibleIndex.ts` (tests).
- Produces: types `ExportFormat`, `ExportSize`, `ExportPassage`, `ExportSelection`, `ExportRequest`, `ExportProgress`; `BOOK_SETS`; `countVerses(selection, index): number`; `needsSizeWarning(request, index): boolean`; `suggestedFileName(request): string`; `normalizeExportRequest(raw: unknown, index): ExportRequest | null`.

- [ ] **Step 1: Write the failing test**

`tests/shared/exportSelection.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import { createIndex } from '../../src/shared/bibleIndex'
import { BOOKS } from '../../src/shared/books'
import {
  BOOK_SETS,
  countVerses,
  needsSizeWarning,
  normalizeExportRequest,
  suggestedFileName,
  type ExportRequest,
} from '../../src/shared/exportSelection'

// Every chapter has 10 verses.
const index = createIndex(Object.fromEntries(BOOKS.map(b => [b.id, Array<number>(b.chapters).fill(10)])))
const books = (bookIds: number[], rest: Partial<ExportRequest> = {}): ExportRequest => ({
  selection: { kind: 'books', bookIds },
  format: 'pdf',
  size: 'standard',
  strongs: false,
  ...rest,
})
const john = { label: 'John 3:2-5:4', bookId: 43, startChapter: 3, startVerse: 2, endChapter: 5, endVerse: 4 }
const passages = (...list: object[]) => ({ ...books([]), selection: { kind: 'passages', passages: list } })

describe('BOOK_SETS', () => {
  it('has the whole Bible, both testaments and the Gospels', () => {
    expect(BOOK_SETS.map(s => [s.label, s.bookIds.length, s.bookIds[0]])).toEqual([
      ['Whole Bible', 66, 1],
      ['Old Testament', 39, 1],
      ['New Testament', 27, 40],
      ['Gospels', 4, 40],
    ])
  })
})

describe('countVerses', () => {
  it('counts books and passages that cross chapters', () => {
    expect(countVerses({ kind: 'books', bookIds: [1, 8] }, index)).toBe(540)
    expect(countVerses({ kind: 'passages', passages: [john] }, index)).toBe(9 + 10 + 4)
    expect(countVerses({ kind: 'passages', passages: [{ ...john, endChapter: 3 }] }, index)).toBe(3)
  })
})

describe('needsSizeWarning', () => {
  it('warns only for a large print PDF of a lot of verses', () => {
    const all = BOOK_SETS[0].bookIds
    expect(needsSizeWarning(books(all, { size: 'large' }), index)).toBe(true)
    expect(needsSizeWarning(books(all), index)).toBe(false)
    expect(needsSizeWarning(books(all, { size: 'large', format: 'text' }), index)).toBe(false)
    expect(needsSizeWarning(books([1], { size: 'large' }), index)).toBe(false)
  })
})

describe('suggestedFileName', () => {
  it('names sets, single books, other books and passages', () => {
    expect(BOOK_SETS.map(s => suggestedFileName(books(s.bookIds)))).toEqual([
      'KJV Bible.pdf',
      'KJV Old Testament.pdf',
      'KJV New Testament.pdf',
      'KJV Gospels.pdf',
    ])
    expect(suggestedFileName(books([1]))).toBe('KJV Genesis.pdf')
    expect(suggestedFileName(books([1, 2]))).toBe('KJV selected books.pdf')
    expect(suggestedFileName(passages(john) as ExportRequest)).toBe('KJV passages.pdf')
  })

  it("adds large print and Strong's to PDFs only", () => {
    const options = { size: 'large', strongs: true } as const
    expect(suggestedFileName(books([1], options))).toBe("KJV Genesis - Large print - Strong's.pdf")
    expect(suggestedFileName(books([1], { ...options, format: 'text' }))).toBe('KJV Genesis.txt')
  })
})

describe('normalizeExportRequest', () => {
  it('puts books in Bible order without repeats', () => {
    expect(normalizeExportRequest(books([43, 1, 43]), index)?.selection).toEqual({ kind: 'books', bookIds: [1, 43] })
  })

  it('keeps passages in the order given, repeats included', () => {
    const request = passages(john, { ...john, label: 'again' }, john)
    expect(normalizeExportRequest(request, index)).toEqual(request)
  })

  it('rejects requests that make no sense', () => {
    for (const bad of [
      null,
      'all',
      {},
      books([]),
      books([0]),
      books([1, 67]),
      { ...books([1]), format: 'docx' },
      { ...books([1]), size: 'huge' },
      passages(),
      passages({ ...john, bookId: 99 }),
      passages({ ...john, startVerse: 11 }),
      passages({ ...john, endVerse: 1.5 }),
      passages({ ...john, endChapter: 2 }),
      passages({ ...john, label: '' }),
    ]) {
      expect(normalizeExportRequest(bad, index)).toBeNull()
    }
  })
})
````

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- tests/shared/exportSelection.test.ts`
Expected: FAIL, cannot find `../../src/shared/exportSelection`.

- [ ] **Step 3: Implement**

`src/shared/exportSelection.ts`:

````ts
import { BOOKS, bookById } from './books'
import type { BibleIndex, VerseSpan } from './types'

export type ExportFormat = 'pdf' | 'text'
export type ExportSize = 'standard' | 'large'

export interface ExportPassage extends VerseSpan {
  label: string
}

export type ExportSelection =
  | { kind: 'books'; bookIds: number[] }
  | { kind: 'passages'; passages: ExportPassage[] }

export interface ExportRequest {
  selection: ExportSelection
  format: ExportFormat
  /** PDF only. */
  size: ExportSize
  /** Print Strong's numbers after the words. PDF only. */
  strongs: boolean
}

export interface ExportProgress {
  /** Verses written so far. */
  done: number
  total: number
}

const ids = (from: number, to: number) => BOOKS.filter(b => b.id >= from && b.id <= to).map(b => b.id)

export const BOOK_SETS: { label: string; fileName: string; bookIds: number[] }[] = [
  { label: 'Whole Bible', fileName: 'KJV Bible', bookIds: ids(1, 66) },
  { label: 'Old Testament', fileName: 'KJV Old Testament', bookIds: ids(1, 39) },
  { label: 'New Testament', fileName: 'KJV New Testament', bookIds: ids(40, 66) },
  { label: 'Gospels', fileName: 'KJV Gospels', bookIds: ids(40, 43) },
]

/** A large print PDF of more verses than this gets a size warning. */
export const LARGE_PRINT_WARNING_VERSES = 7500

function bookVerses(bookId: number, index: BibleIndex): number {
  let n = 0
  for (let c = 1; c <= bookById(bookId).chapters; c++) n += index.verseCount(bookId, c)
  return n
}

function passageVerses(p: VerseSpan, index: BibleIndex): number {
  if (p.startChapter === p.endChapter) return p.endVerse - p.startVerse + 1
  let n = index.verseCount(p.bookId, p.startChapter) - p.startVerse + 1 + p.endVerse
  for (let c = p.startChapter + 1; c < p.endChapter; c++) n += index.verseCount(p.bookId, c)
  return n
}

export function countVerses(selection: ExportSelection, index: BibleIndex): number {
  return selection.kind === 'books'
    ? selection.bookIds.reduce((n, id) => n + bookVerses(id, index), 0)
    : selection.passages.reduce((n, p) => n + passageVerses(p, index), 0)
}

export function needsSizeWarning(request: ExportRequest, index: BibleIndex): boolean {
  return (
    request.format === 'pdf' &&
    request.size === 'large' &&
    countVerses(request.selection, index) > LARGE_PRINT_WARNING_VERSES
  )
}

/** The suggested file name, without its folder. */
export function suggestedFileName(request: ExportRequest): string {
  const { selection, format, size, strongs } = request
  let name = 'KJV passages'
  if (selection.kind === 'books') {
    const key = selection.bookIds.join()
    name =
      BOOK_SETS.find(s => s.bookIds.join() === key)?.fileName ??
      (selection.bookIds.length === 1 ? `KJV ${bookById(selection.bookIds[0]).name}` : 'KJV selected books')
  }
  if (format === 'text') return `${name}.txt`
  return `${name}${size === 'large' ? ' - Large print' : ''}${strongs ? " - Strong's" : ''}.pdf`
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function normalizePassage(raw: unknown, index: BibleIndex): ExportPassage | null {
  if (!isRecord(raw)) return null
  const { label, bookId, startChapter, startVerse, endChapter, endVerse } = raw as unknown as ExportPassage
  if (typeof label !== 'string' || label.length === 0 || label.length > 100) return null
  if (![bookId, startChapter, startVerse, endChapter, endVerse].every(n => Number.isInteger(n) && n >= 1)) return null
  if (startVerse > index.verseCount(bookId, startChapter) || endVerse > index.verseCount(bookId, endChapter)) return null
  if (endChapter < startChapter || (endChapter === startChapter && endVerse < startVerse)) return null
  return { label, bookId, startChapter, startVerse, endChapter, endVerse }
}

/** Checks a request from the window: books in Bible order without repeats, or null when it makes no sense. */
export function normalizeExportRequest(raw: unknown, index: BibleIndex): ExportRequest | null {
  if (!isRecord(raw) || !isRecord(raw.selection)) return null
  if (raw.format !== 'pdf' && raw.format !== 'text') return null
  if (raw.size !== 'standard' && raw.size !== 'large') return null
  const options = { format: raw.format, size: raw.size, strongs: raw.strongs === true } as const
  const sel = raw.selection
  if (sel.kind === 'books' && Array.isArray(sel.bookIds)) {
    const wanted = new Set<unknown>(sel.bookIds)
    const bookIds = BOOKS.filter(b => wanted.has(b.id)).map(b => b.id)
    if (bookIds.length === 0 || bookIds.length !== wanted.size) return null
    return { selection: { kind: 'books', bookIds }, ...options }
  }
  if (sel.kind === 'passages' && Array.isArray(sel.passages) && sel.passages.length > 0) {
    const passages: ExportPassage[] = []
    for (const p of sel.passages) {
      const ok = normalizePassage(p, index)
      if (!ok) return null
      passages.push(ok)
    }
    return { selection: { kind: 'passages', passages }, ...options }
  }
  return null
}
````

- [ ] **Step 4: Run the test and type check**

Run: `npm test -- tests/shared/exportSelection.test.ts && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/shared/exportSelection.ts tests/shared/exportSelection.test.ts
git commit -m "feat: export requests, book sets and file names" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: Page layout

**Files:**
- Create: `src/shared/exportLayout.ts`
- Test: `tests/shared/exportLayout.test.ts`

**Interfaces:**
- Consumes: `ExportSize` from Task 1; `BibleVerse`, `StrongsSpan` from `src/shared/types.ts`.
- Produces: `layoutPages(sections: Iterable<LayoutSection>, size: ExportSize, strongs: boolean, measure: Measure): Generator<LaidOutPage>`; types `FontName`, `Measure`, `LayoutSection`, `TextRun`, `PageBookmark`, `LaidOutPage`, `PageStyle`; constants `PAGE`, `PAGE_STYLES`, `BLACK`, `RED`, `GRAY`; `printedStrongs(text, spans)`.

Positions are in points from the top left, and a run's `y` is its text baseline. A "word" is anything between spaces, plus any Strong's numbers inside it, and lines break only between words.

- [ ] **Step 1: Write the failing test**

`tests/shared/exportLayout.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import {
  BLACK,
  GRAY,
  layoutPages,
  PAGE,
  PAGE_STYLES,
  printedStrongs,
  RED,
  type LaidOutPage,
  type LayoutSection,
  type Measure,
} from '../../src/shared/exportLayout'
import type { ExportSize } from '../../src/shared/exportSelection'
import type { BibleVerse } from '../../src/shared/types'

// Every character is half as wide as its type size.
const measure: Measure = (text, _font, size) => (text.length * size) / 2

const verse = (chapter: number, n: number, text: string, rest: Partial<BibleVerse> = {}): BibleVerse => ({
  bookId: 43,
  chapter,
  verse: n,
  text,
  redLetter: [],
  ...rest,
})
const WORDS = 'and it came to pass in those days that he went out '
const many = (chapter: number, count: number) =>
  Array.from({ length: count }, (_, i) => verse(chapter, i + 1, WORDS.repeat(4).trim()))
const book = (verses: BibleVerse[], title = 'John', bookId = 43): LayoutSection => ({ kind: 'book', title, bookId, verses })
const passage = (title: string, verses: BibleVerse[]): LayoutSection => ({
  kind: 'passage',
  title,
  bookId: verses[0].bookId,
  verses,
})
const lay = (sections: LayoutSection[], size: ExportSize = 'standard', strongs = false): LaidOutPage[] => [
  ...layoutPages(sections, size, strongs, measure),
]

/** The page's lines of verse text, in reading order. */
function lines(page: LaidOutPage, size: ExportSize = 'standard') {
  const { heading, title } = PAGE_STYLES[size]
  const out: { x: number; endX: number; y: number; text: string }[] = []
  for (const r of page.runs) {
    if (r.size === heading || r.size === title) continue
    const endX = r.x + measure(r.text, r.font, r.size)
    const prev = out[out.length - 1]
    if (prev && Math.abs(prev.endX - r.x) < 0.01) {
      prev.text += r.text
      prev.endX = endX
    } else {
      out.push({ x: r.x, endX, y: r.y, text: r.text })
    }
  }
  return out
}
const runOf = (page: LaidOutPage, text: string) => page.runs.find(r => r.text === text)

describe('layoutPages', () => {
  it.each(['standard', 'large'] as const)('prints every word once, in order, inside the margins (%s)', size => {
    const verses = [...many(1, 40), ...many(2, 40)]
    const pages = lay([book(verses)], size)
    const printed = pages.flatMap(p => lines(p, size)).map(l => l.text).join(' ')
    expect(printed).toBe(verses.map(v => `${v.verse} ${v.text}`).join(' '))
    for (const r of pages.flatMap(p => p.runs)) {
      expect(r.x).toBeGreaterThanOrEqual(PAGE.margin)
      expect(r.x + measure(r.text, r.font, r.size)).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 0.01)
      expect(r.y).toBeLessThanOrEqual(PAGE.height - PAGE.margin)
    }
    expect(pages.map(p => p.number)).toEqual(pages.map((_, i) => i + 1))
    expect(pages[pages.length - 1].versesDone).toBe(80)
  })

  it('fills the left column, then the right, then a new page', () => {
    const pages = lay([book(many(1, 60))])
    expect([...new Set(lines(pages[0]).map(l => l.x))]).toEqual([54, 54 + 243 + 18])
    expect(pages.length).toBeGreaterThan(1)
    const large = lay([book(many(1, 10))], 'large').flatMap(p => lines(p, 'large'))
    expect(large.every(l => l.x === 54)).toBe(true)
  })

  it('starts each book on a new page under its title', () => {
    const acts = book([verse(1, 1, 'The former', { bookId: 44 })], 'Acts', 44)
    const pages = lay([book([verse(1, 1, 'In the beginning')]), acts])
    expect(pages.map(p => p.heading)).toEqual(['JOHN 1', 'ACTS 1'])
    expect(runOf(pages[1], 'Acts')?.size).toBe(20)
    expect(runOf(pages[1], 'Chapter 1')?.size).toBe(12)
  })

  it('calls chapters of Psalms "Psalm"', () => {
    const page = lay([book([verse(23, 1, 'The LORD is my shepherd', { bookId: 19 })], 'Psalms', 19)])[0]
    expect(runOf(page, 'Psalm 23')).toBeDefined()
    expect(page.heading).toBe('PSALMS 23')
  })

  it('names the chapters on the page, or the first and last book', () => {
    const j3 = passage('John 3:16', [verse(3, 16, 'For God')])
    const j5 = passage('John 5:1', [verse(5, 1, 'After this')])
    const r8 = passage('Romans 8:1', [verse(8, 1, 'There is', { bookId: 45 })])
    expect(lay([j3])[0].heading).toBe('JOHN 3')
    expect(lay([j3, j5])[0].heading).toBe('JOHN 3–5')
    expect(lay([j3, r8])[0].heading).toBe('JOHN 3 – ROMANS 8')
    expect(lay([r8, j3])[0].heading).toBe('ROMANS 8 – JOHN 3')
  })

  it('runs passages on without a page break and numbers later chapters in full', () => {
    const pages = lay([
      passage('John 3:36-4:2', [verse(3, 36, 'He that'), verse(4, 1, 'When'), verse(4, 2, 'Though')]),
      passage('John 1:1', [verse(1, 1, 'In the')]),
    ])
    expect(pages).toHaveLength(1)
    expect(lines(pages[0]).map(l => l.text)).toEqual(['36 He that', '4:1 When', '2 Though', '1 In the'])
    expect(runOf(pages[0], 'John 1:1')).toBeDefined()
  })

  it('never leaves a heading at the bottom of a column', () => {
    for (let n = 1; n <= 120; n++) {
      const short = Array.from({ length: n }, (_, i) => verse(1, i + 1, 'x'))
      const page = lay([book([...short, verse(2, 1, 'next')])]).find(p => runOf(p, 'Chapter 2'))!
      const below = runOf(page, ' next')
      expect(below).toBeDefined()
      expect(below!.y).toBeGreaterThan(runOf(page, 'Chapter 2')!.y)
    }
  })

  it('bookmarks books with their chapters, and passages, on the page where they start', () => {
    const pages = lay([book([...many(1, 60), ...many(2, 1)])])
    expect(pages[0].bookmarks).toEqual([
      { title: 'John', level: 0, y: 54 },
      { title: 'Chapter 1', level: 1, y: 86 },
    ])
    const second = pages.find(p => runOf(p, 'Chapter 2'))!
    expect(second.bookmarks.map(b => b.title)).toEqual(['Chapter 2'])
    expect(second.bookmarks[0].y).toBeLessThan(runOf(second, 'Chapter 2')!.y)
    expect(lay([passage('John 3:16', [verse(3, 16, 'For')])])[0].bookmarks).toEqual([
      { title: 'John 3:16', level: 0, y: 54 },
    ])
  })

  it("prints Jesus' words in red, also across line breaks", () => {
    const text = `he said, ${WORDS.repeat(3).trim()}`
    const page = lay([passage('John 1:1', [verse(1, 1, text, { redLetter: [{ start: 9, end: text.length }] })])])[0]
    const red = page.runs.filter(r => r.color === RED)
    expect(new Set(red.map(r => r.y)).size).toBeGreaterThan(1)
    expect(red.map(r => r.text.trim()).join(' ')).toBe(text.slice(9))
    expect(runOf(page, ' he said,')?.color).toBe(BLACK)
  })

  it('reads sections only as they are needed', () => {
    let read = 0
    function* sections() {
      while (read < 5) {
        read++
        yield book(many(1, 60))
      }
    }
    layoutPages(sections(), 'standard', false, measure).next()
    expect(read).toBe(1)
  })
})

describe("Strong's numbers", () => {
  const text = 'God so loved the world, that'
  const strongs = [
    { start: 0, end: 3, id: 'G2316' },
    { start: 13, end: 16, id: 'G2889' },
    { start: 17, end: 22, id: 'G2889' },
  ]

  it('keeps only the last of neighboring words that share a number', () => {
    expect(printedStrongs(text, strongs).map(s => s.end)).toEqual([3, 22])
    const apart = [
      { start: 0, end: 3, id: 'H776' },
      { start: 5, end: 8, id: 'H776' },
    ]
    expect(printedStrongs('one, two', apart)).toHaveLength(2)
  })

  it('prints them raised and gray after the word and before its punctuation', () => {
    const section = passage('John 3:16', [verse(3, 16, text, { strongs, redLetter: [{ start: 0, end: text.length }] })])
    const page = lay([section], 'standard', true)[0]
    expect(lines(page).map(l => l.text)).toEqual(['16 GodG2316 so loved the worldG2889, that'])
    const tag = runOf(page, 'G2889')!
    expect([tag.color, tag.size]).toEqual([GRAY, 6])
    expect(tag.y).toBeLessThan(page.runs.find(r => r.text.startsWith(' so'))!.y)
    expect(lines(lay([section])[0]).map(l => l.text)).toEqual([`16 ${text}`])
  })

  it('never splits a number from its word', () => {
    const long = WORDS.repeat(6).trim()
    const tags = [...long.matchAll(/\w+/g)].map((m, i) => ({ start: m.index, end: m.index + m[0].length, id: `H${100 + i}` }))
    const page = lay([passage('John 1:1', [verse(1, 1, long, { strongs: tags })])], 'standard', true)[0]
    const all = lines(page).map(l => l.text)
    expect(all.length).toBeGreaterThan(3)
    for (const line of all) {
      expect(line).toMatch(/[a-z]H\d+$/)
      expect(line).not.toMatch(/^H\d/)
    }
  })
})
````

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- tests/shared/exportLayout.test.ts`
Expected: FAIL, cannot find `../../src/shared/exportLayout`.

- [ ] **Step 3: Implement**

`src/shared/exportLayout.ts`:

````ts
import { bookById } from './books'
import type { ExportSize } from './exportSelection'
import type { BibleVerse, StrongsSpan } from './types'

// Page layout for PDF export. Everything is in points (1/72 inch) from the top left corner of the page, and
// knows nothing about PDF files: the caller supplies measure() and draws the pages.

export type FontName = 'roman' | 'bold'
export type Measure = (text: string, font: FontName, size: number) => number

export interface LayoutSection {
  /** A book starts a new page and has chapter headings; a passage has its label as its only heading. */
  kind: 'book' | 'passage'
  title: string
  bookId: number
  verses: BibleVerse[]
}

export interface TextRun {
  x: number
  /** The text's baseline. */
  y: number
  text: string
  font: FontName
  size: number
  color: string
}

export interface PageBookmark {
  title: string
  /** 0 for a book or passage, 1 for a chapter inside the book before it. */
  level: 0 | 1
  /** The top of the heading it points to. */
  y: number
}

export interface LaidOutPage {
  number: number
  heading: string
  runs: TextRun[]
  bookmarks: PageBookmark[]
  /** Verses finished by the end of this page, counting from the start of the export. */
  versesDone: number
}

export interface PageStyle {
  columns: number
  verse: number
  linePitch: number
  verseNumber: number
  strongs: number
  heading: number
  title: number
  pageText: number
}

export const PAGE = { width: 612, height: 792, margin: 54, gutter: 18 } as const

export const PAGE_STYLES: Record<ExportSize, PageStyle> = {
  standard: { columns: 2, verse: 9.5, linePitch: 11.5, verseNumber: 7.5, strongs: 6, heading: 12, title: 20, pageText: 9 },
  large: { columns: 1, verse: 18, linePitch: 25, verseNumber: 18, strongs: 12, heading: 24, title: 32, pageText: 14 },
}

export const BLACK = '#000000'
export const RED = '#c00000'
export const GRAY = '#555555'

interface Piece {
  text: string
  font: FontName
  size: number
  color: string
  /** How far above the baseline the text sits. */
  rise: number
}

/** Pieces with no space between them; a line never breaks inside one. */
type Word = Piece[]

interface PageRef {
  bookId: number
  chapter: number
}

/** When neighboring words share a Strong's number, keeps only the last of them. */
export function printedStrongs(text: string, spans: StrongsSpan[]): StrongsSpan[] {
  return spans.filter((s, i) => {
    const next = spans[i + 1]
    return !(next && next.id === s.id && /^\s*$/.test(text.slice(s.end, next.start)))
  })
}

function verseWords(v: BibleVerse, number: string, style: PageStyle, strongs: boolean): Word[] {
  const plain = { font: 'roman', size: style.verse, rise: 0 } as const
  const tags = strongs ? printedStrongs(v.text, v.strongs ?? []) : []
  const words: Word[] = [[{ text: number, font: 'bold', size: style.verseNumber, color: BLACK, rise: 0 }]]
  for (const m of v.text.matchAll(/\S+/g)) {
    const start = m.index
    const end = start + m[0].length
    const cuts = new Set([start, end])
    for (const s of [...v.redLetter, ...tags]) {
      if (s.start > start && s.start < end) cuts.add(s.start)
      if (s.end > start && s.end < end) cuts.add(s.end)
    }
    const at = [...cuts].sort((a, b) => a - b)
    const word: Word = []
    for (let i = 0; i + 1 < at.length; i++) {
      const red = v.redLetter.some(r => r.start <= at[i] && r.end >= at[i + 1])
      word.push({ ...plain, text: v.text.slice(at[i], at[i + 1]), color: red ? RED : BLACK })
      for (const t of tags) {
        if (t.end === at[i + 1]) {
          word.push({ text: t.id, font: 'roman', size: style.strongs, color: GRAY, rise: style.verse * 0.3 })
        }
      }
    }
    words.push(word)
  }
  return words
}

const sameLook = (a: Piece, b: Piece) =>
  a.font === b.font && a.size === b.size && a.color === b.color && a.rise === b.rise

/** Joins a line's words, with spaces between them, into as few pieces as possible. */
function joinLine(words: Word[], space: Omit<Piece, 'text' | 'color'>): Piece[] {
  const out: Piece[] = []
  const add = (p: Piece) => {
    const last = out[out.length - 1]
    if (last && sameLook(last, p)) last.text += p.text
    else out.push({ ...p })
  }
  words.forEach((word, i) => {
    // The space takes the next word's color so a run of red words stays in one piece.
    if (i > 0) add({ ...space, text: ' ', color: word[0].color })
    word.forEach(add)
  })
  return out
}

function pageHeading(first: PageRef, last: PageRef): string {
  const name = (r: PageRef) => bookById(r.bookId).name.toUpperCase()
  if (first.bookId !== last.bookId) return `${name(first)} ${first.chapter} – ${name(last)} ${last.chapter}`
  if (first.chapter !== last.chapter) return `${name(first)} ${first.chapter}–${last.chapter}`
  return `${name(first)} ${first.chapter}`
}

/** Lays sections out page by page. Sections may be read lazily: only the current one is held. */
export function* layoutPages(
  sections: Iterable<LayoutSection>,
  size: ExportSize,
  strongs: boolean,
  measure: Measure,
): Generator<LaidOutPage> {
  const style = PAGE_STYLES[size]
  const { margin, gutter } = PAGE
  const bodyWidth = PAGE.width - 2 * margin
  const bottom = PAGE.height - margin
  const columnWidth = (bodyWidth - gutter * (style.columns - 1)) / style.columns
  const space = { font: 'roman', size: style.verse, rise: 0 } as const
  const spaceWidth = measure(' ', 'roman', style.verse)
  const headingPitch = style.heading * 1.25
  const headingGap = style.heading * 0.35

  let pageNumber = 0
  let versesDone = 0
  let runs: TextRun[] = []
  let bookmarks: PageBookmark[] = []
  let first: PageRef | null = null
  let last: PageRef | null = null
  let column = 0
  let columnTop: number = margin
  let y: number = margin

  const finishPage = (): LaidOutPage => {
    const heading = first && last ? pageHeading(first, last) : ''
    const page = { number: ++pageNumber, heading, runs, bookmarks, versesDone }
    runs = []
    bookmarks = []
    first = last = null
    column = 0
    columnTop = y = margin
    return page
  }

  /** Moves to the next column, or finishes the page, when fewer than `height` points are left. */
  function* ensure(height: number): Generator<LaidOutPage> {
    if (y + height <= bottom + 0.01) return
    if (column + 1 < style.columns) {
      column++
      y = columnTop
    } else {
      yield finishPage()
    }
  }

  const columnX = () => margin + column * (columnWidth + gutter)

  const addCentered = (text: string, textSize: number, baseline: number, x: number, width: number) =>
    runs.push({
      x: x + (width - measure(text, 'bold', textSize)) / 2,
      y: baseline,
      text,
      font: 'bold',
      size: textSize,
      color: BLACK,
    })

  /** A heading in the column, kept with the first line of the verse after it. */
  function* addHeading(text: string, level: 0 | 1): Generator<LaidOutPage> {
    const before = y > columnTop ? headingGap * 2 : 0
    yield* ensure(before + headingPitch + headingGap + style.linePitch)
    if (y > columnTop) y += before
    bookmarks.push({ title: text, level, y })
    addCentered(text, style.heading, y + style.heading, columnX(), columnWidth)
    y += headingPitch + headingGap
  }

  function* addVerse(v: BibleVerse, number: string): Generator<LaidOutPage> {
    const words = verseWords(v, number, style, strongs)
    let i = 0
    while (i < words.length) {
      const line: Word[] = []
      let width = 0
      while (i < words.length) {
        const w = words[i].reduce((sum, p) => sum + measure(p.text, p.font, p.size), 0)
        const next = line.length === 0 ? w : width + spaceWidth + w
        if (line.length > 0 && next > columnWidth) break
        line.push(words[i++])
        width = next
      }
      yield* ensure(style.linePitch)
      let x = columnX()
      for (const p of joinLine(line, space)) {
        runs.push({ x, y: y + style.verse - p.rise, text: p.text, font: p.font, size: p.size, color: p.color })
        x += measure(p.text, p.font, p.size)
      }
      y += style.linePitch
      last = { bookId: v.bookId, chapter: v.chapter }
      first ??= last
    }
    versesDone++
  }

  for (const section of sections) {
    if (section.kind === 'book') {
      if (runs.length > 0) yield finishPage()
      bookmarks.push({ title: section.title, level: 0, y })
      addCentered(section.title, style.title, y + style.title, margin, bodyWidth)
      columnTop = y = y + style.title * 1.6
    } else {
      yield* addHeading(section.title, 0)
    }
    let chapter = section.kind === 'book' ? 0 : section.verses[0]?.chapter
    for (const v of section.verses) {
      let number = `${v.verse}`
      if (v.chapter !== chapter) {
        chapter = v.chapter
        if (section.kind === 'book') {
          const title = `${section.title === 'Psalms' ? 'Psalm' : 'Chapter'} ${chapter}`
          yield* addHeading(title, 1)
        } else {
          number = `${chapter}:${v.verse}`
        }
      }
      yield* addVerse(v, number)
    }
  }
  if (runs.length > 0) yield finishPage()
}
````

- [ ] **Step 4: Run the test and type check**

Run: `npm test -- tests/shared/exportLayout.test.ts && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/shared/exportLayout.ts tests/shared/exportLayout.test.ts
git commit -m "feat: page layout for Bible export" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: PDF and text writers

**Files:**
- Modify: `package.json`, `package-lock.json` (through npm)
- Create: `src/main/export/pdfWriter.ts`, `src/main/export/textWriter.ts`, `tests/helpers/pdfText.ts`
- Test: `tests/main/exportWriters.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces; `toVerseText(groups: DisplayGroup[]): string` from `src/shared/exportVerses.ts`.
- Produces: `class PdfWriter { constructor(title: string, size: ExportSize, compress?: boolean); readonly doc; readonly measure: Measure; addPage(page: LaidOutPage): void; end(): void }`; `sectionText(section: LayoutSection): string`; test helper `pdfText(pdf: Buffer): string[]`.

- [ ] **Step 1: Install PDFKit**

Run: `npm install pdfkit@^0.21.0 && npm install -D @types/pdfkit@^0.17.7`
Expected: both added to `package.json`. This also rebuilds better-sqlite3; close the app first if it is running.

- [ ] **Step 2: Write the failing test and its helper**

`tests/helpers/pdfText.ts`:

````ts
// WinAnsi characters that differ from Latin-1.
const WIN_ANSI: Record<number, string> = { 0x92: '’', 0x96: '–', 0x97: '—' }

/** The text drawn by an uncompressed PDFKit file, one string for each drawing operation. */
export function pdfText(pdf: Buffer): string[] {
  return [...pdf.toString('latin1').matchAll(/\[([^\]]*)\] TJ/g)].map(([, ops]) =>
    [...ops.matchAll(/<([0-9a-f]*)>/g)]
      .map(([, hex]) => [...Buffer.from(hex, 'hex')].map(c => WIN_ANSI[c] ?? String.fromCharCode(c)).join(''))
      .join(''),
  )
}
````

`tests/main/exportWriters.test.ts`:

````ts
import { buffer } from 'node:stream/consumers'
import { describe, expect, it } from 'vitest'
import { PdfWriter } from '../../src/main/export/pdfWriter'
import { sectionText } from '../../src/main/export/textWriter'
import { layoutPages, type LayoutSection } from '../../src/shared/exportLayout'
import type { BibleVerse } from '../../src/shared/types'
import { pdfText } from '../helpers/pdfText'

const v = (chapter: number, verse: number, text: string, redLetter: BibleVerse['redLetter'] = []): BibleVerse => ({
  bookId: 43,
  chapter,
  verse,
  text,
  redLetter,
})
const JOHN: LayoutSection = {
  kind: 'book',
  title: 'John',
  bookId: 43,
  verses: [v(1, 1, 'In the beginning'), v(1, 2, 'The same'), v(2, 1, 'Woman, what', [{ start: 0, end: 11 }])],
}
const PASSAGE: LayoutSection = { kind: 'passage', title: 'John 1:2-2:1', bookId: 43, verses: JOHN.verses.slice(1) }

async function pdfOf(sections: LayoutSection[]): Promise<Buffer> {
  const writer = new PdfWriter('KJV John', 'standard', false)
  const done = buffer(writer.doc)
  for (const page of layoutPages(sections, 'standard', false, writer.measure)) writer.addPage(page)
  writer.end()
  return done
}

describe('PdfWriter', () => {
  it('draws the page heading, titles, verses and page number', async () => {
    const pdf = await pdfOf([JOHN])
    expect(pdfText(pdf)).toEqual([
      'JOHN 1–2',
      'John',
      'Chapter 1',
      '1',
      ' In the beginning',
      '2',
      ' The same',
      'Chapter 2',
      '1',
      ' Woman, what',
      '1',
    ])
    expect(pdf.toString('latin1').match(/\/Type \/Page\n/g)).toHaveLength(1)
  })

  it('uses red and adds bookmarks', async () => {
    const raw = (await pdfOf([JOHN, PASSAGE])).toString('latin1')
    expect(raw).toMatch(/0\.75\d* 0 0 scn/)
    for (const title of ['John', 'Chapter 1', 'Chapter 2', 'John 1:2-2:1']) {
      expect(raw).toContain(`/Title (${title})`)
    }
    expect(raw).toContain('(KJV John)')
    expect(raw).toMatch(/\/Dest \[\d+ 0 R \/XYZ 0 738 0\]/)
  })

  it('prints the apostrophe and dashes the Bible text uses', async () => {
    const pdf = await pdfOf([{ ...PASSAGE, verses: [v(1, 1, 'God’s word—yea')] }])
    expect(pdfText(pdf)).toContain(' God’s word—yea')
  })
})

describe('sectionText', () => {
  it('writes a book with a block for each chapter', () => {
    expect(sectionText(JOHN)).toBe(
      'John\r\n\r\nJohn 1\r\n1 In the beginning\r\n2 The same\r\n\r\nJohn 2\r\n1 Woman, what\r\n',
    )
  })

  it('writes a passage like "Save verse text…"', () => {
    expect(sectionText(PASSAGE)).toBe('John 1:2-2:1\r\n2 The same\r\n2:1 Woman, what\r\n')
  })
})
````

- [ ] **Step 3: Run it to make sure it fails**

Run: `npm test -- tests/main/exportWriters.test.ts`
Expected: FAIL, cannot find `../../src/main/export/pdfWriter`.

- [ ] **Step 4: Implement**

`src/main/export/pdfWriter.ts`:

````ts
import PDFDocument from 'pdfkit'
import { BLACK, PAGE, PAGE_STYLES, type FontName, type LaidOutPage, type Measure } from '../../shared/exportLayout'
import type { ExportSize } from '../../shared/exportSelection'

// These fonts are part of every PDF reader, so nothing is embedded. They cover ASCII, ’, – and —.
const FONTS: Record<FontName, string> = { roman: 'Times-Roman', bold: 'Times-Bold' }

export class PdfWriter {
  readonly doc: PDFKit.PDFDocument
  private readonly widths = new Map<string, number>()
  private parent: PDFKit.PDFOutline | null = null

  constructor(title: string, private readonly size: ExportSize, compress = true) {
    this.doc = new PDFDocument({
      size: [PAGE.width, PAGE.height],
      margin: 0,
      autoFirstPage: false,
      compress,
      info: { Title: title },
    })
  }

  readonly measure: Measure = (text, font, size) => {
    // Words repeat constantly, so remembering their widths saves most of the work. Joined lines rarely repeat.
    const key = text.length <= 20 ? `${font}|${size}|${text}` : null
    const known = key === null ? undefined : this.widths.get(key)
    if (known !== undefined) return known
    const width = this.doc.font(FONTS[font]).fontSize(size).widthOfString(text)
    if (key !== null) this.widths.set(key, width)
    return width
  }

  private centered(text: string, baseline: number): void {
    const { pageText } = PAGE_STYLES[this.size]
    const x = (PAGE.width - this.measure(text, 'roman', pageText)) / 2
    this.draw(text, x, baseline, 'roman', pageText, BLACK)
  }

  private draw(text: string, x: number, y: number, font: FontName, size: number, color: string): void {
    this.doc.font(FONTS[font]).fontSize(size).fillColor(color).text(text, x, y, { lineBreak: false, baseline: 'alphabetic' })
  }

  addPage(page: LaidOutPage): void {
    this.doc.addPage()
    for (const b of page.bookmarks) {
      // Goes to the heading without changing the reader's zoom. PDFKit measures "left" from the right edge.
      // (@types/pdfkit only lists "expanded", hence the type.)
      const target: object = { top: b.y, left: PAGE.width, zoom: 0, fit: false }
      if (b.level === 0) this.parent = this.doc.outline.addItem(b.title, target)
      else this.parent?.addItem(b.title, target)
    }
    this.centered(page.heading, PAGE.margin - 14)
    for (const r of page.runs) this.draw(r.text, r.x, r.y, r.font, r.size, r.color)
    this.centered(`${page.number}`, PAGE.height - PAGE.margin + 26)
  }

  end(): void {
    this.doc.end()
  }
}
````

`src/main/export/textWriter.ts`:

````ts
import { toVerseText } from '../../shared/exportVerses'
import type { LayoutSection } from '../../shared/exportLayout'
import type { BibleVerse, DisplayGroup } from '../../shared/types'

const group = (label: string, verses: BibleVerse[]): DisplayGroup => ({
  label,
  verses: verses.map(v => ({ ...v, highlights: [] })),
})

/** One book or passage as plain text, in the same format as "Save verse text…". */
export function sectionText(section: LayoutSection): string {
  if (section.kind === 'passage') return toVerseText([group(section.title, section.verses)])
  const chapters = new Map<number, BibleVerse[]>()
  for (const v of section.verses) {
    const list = chapters.get(v.chapter)
    if (list) list.push(v)
    else chapters.set(v.chapter, [v])
  }
  const groups = [...chapters].map(([chapter, verses]) => group(`${section.title} ${chapter}`, verses))
  return `${section.title}\r\n\r\n${toVerseText(groups)}`
}
````

- [ ] **Step 5: Run the test and type check**

Run: `npm test -- tests/main/exportWriters.test.ts && npm run typecheck`
Expected: PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/main/export/pdfWriter.ts src/main/export/textWriter.ts tests/helpers/pdfText.ts tests/main/exportWriters.test.ts
git commit -m "feat: PDF and plain-text writers for export" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: Run an export

**Files:**
- Create: `src/main/export/runExport.ts`
- Test: `tests/main/runExport.test.ts`, `tests/data/exportWholeBible.test.ts`

**Interfaces:**
- Consumes: Tasks 1-3; `BibleDb.open(path)`, `.getVerses(span)`, `.verseCounts()`, `.allVerses()`, `.close()`; `makeFixtureBible()`, `JOHN_3_16` from `tests/helpers/fixtureBible.ts`.
- Produces: `runExport(options: RunExportOptions): Promise<boolean>` (false means canceled) with `{ dbPath, request, outPath, onProgress, isCanceled }`; `readSections(bible, request): Generator<LayoutSection>`.

`runExport` pauses after every page so a cancel message can arrive, and closes the file before it settles so Windows lets the caller delete it.

- [ ] **Step 1: Write the failing tests**

`tests/main/runExport.test.ts`:

````ts
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runExport } from '../../src/main/export/runExport'
import type { ExportProgress, ExportRequest } from '../../src/shared/exportSelection'
import { JOHN_3_16, makeFixtureBible } from '../helpers/fixtureBible'

const passage = { label: 'John 3:16-17', bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 17 }
const request = (format: 'pdf' | 'text'): ExportRequest => ({
  selection: { kind: 'passages', passages: [passage, { ...passage, label: 'John 3:16', endVerse: 16 }] },
  format,
  size: 'standard',
  strongs: false,
})
const outFile = () => join(mkdtempSync(join(tmpdir(), 'export-')), 'out.tmp')

describe('runExport', () => {
  it('writes plain text with a blank line between passages', async () => {
    const outPath = outFile()
    const progress: ExportProgress[] = []
    const done = await runExport({
      dbPath: makeFixtureBible(),
      request: request('text'),
      outPath,
      onProgress: p => progress.push(p),
      isCanceled: () => false,
    })
    expect(done).toBe(true)
    expect(readFileSync(outPath, 'utf8')).toBe(
      [
        'John 3:16-17',
        `16 ${JOHN_3_16}`,
        '17 For God sent not his Son into the world to condemn the world.',
        '',
        'John 3:16',
        `16 ${JOHN_3_16}`,
        '',
      ].join('\r\n'),
    )
    expect(progress).toEqual([
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ])
  })

  it('writes a complete PDF', async () => {
    const outPath = outFile()
    const options = { dbPath: makeFixtureBible(), request: request('pdf'), outPath, onProgress: () => {} }
    expect(await runExport({ ...options, isCanceled: () => false })).toBe(true)
    const pdf = readFileSync(outPath, 'latin1')
    expect(pdf.startsWith('%PDF-')).toBe(true)
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true)
  })

  it.each(['pdf', 'text'] as const)('stops when canceled and lets go of the file (%s)', async format => {
    const outPath = outFile()
    const options = { dbPath: makeFixtureBible(), request: request(format), outPath, onProgress: () => {} }
    expect(await runExport({ ...options, isCanceled: () => true })).toBe(false)
    rmSync(outPath)
    expect(existsSync(outPath)).toBe(false)
  })

  it('rejects when the file cannot be written', async () => {
    const outPath = join(outFile(), 'no such folder', 'out.tmp')
    const options = { dbPath: makeFixtureBible(), request: request('pdf'), outPath, onProgress: () => {} }
    await expect(runExport({ ...options, isCanceled: () => false })).rejects.toThrow(/ENOENT/)
  })
})
````

`tests/data/exportWholeBible.test.ts`:

````ts
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { PdfWriter } from '../../src/main/export/pdfWriter'
import { readSections } from '../../src/main/export/runExport'
import { GRAY, layoutPages, PAGE, PAGE_STYLES } from '../../src/shared/exportLayout'
import { BOOK_SETS, type ExportRequest } from '../../src/shared/exportSelection'

const DB = join(process.cwd(), 'resources', 'bible.db')

describe.skipIf(!existsSync(DB))('exporting the whole Bible', () => {
  it.each([
    ['standard', false],
    ['standard', true],
    ['large', false],
  ] as const)(
    "prints every verse in order, inside the margins (%s, Strong's: %s)",
    (size, strongs) => {
      const request: ExportRequest = {
        selection: { kind: 'books', bookIds: BOOK_SETS[0].bookIds },
        format: 'pdf',
        size,
        strongs,
      }
      const { heading, title } = PAGE_STYLES[size]
      const { measure } = new PdfWriter('test', size)
      const bible = BibleDb.open(DB)
      const printed: string[] = []
      let widest = 0
      let versesDone = 0
      for (const page of layoutPages(readSections(bible, request), size, strongs, measure)) {
        versesDone = page.versesDone
        for (const r of page.runs) {
          widest = Math.max(widest, r.x + measure(r.text, r.font, r.size))
          if (r.size !== heading && r.size !== title && r.color !== GRAY) printed.push(r.text)
        }
      }
      const expected = bible.allVerses().map(([, , verse, text]) => `${verse}${text}`)
      bible.close()
      expect(versesDone).toBe(31102)
      // Compared as a boolean: a failure would otherwise print the whole Bible.
      const squash = (parts: string[]) => parts.join('').replace(/\s+/g, '')
      expect(squash(printed) === squash(expected)).toBe(true)
      expect(widest).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 1)
    },
    60_000,
  )
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/main/runExport.test.ts tests/data/exportWholeBible.test.ts`
Expected: FAIL, cannot find `../../src/main/export/runExport`.

- [ ] **Step 3: Implement**

`src/main/export/runExport.ts`:

````ts
import { createWriteStream } from 'node:fs'
import { finished } from 'node:stream/promises'
import { once } from 'node:events'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { createIndex } from '../../shared/bibleIndex'
import { bookById } from '../../shared/books'
import { layoutPages, type LayoutSection } from '../../shared/exportLayout'
import { countVerses, suggestedFileName, type ExportProgress, type ExportRequest } from '../../shared/exportSelection'
import { BibleDb } from '../bibleDb'
import { PdfWriter } from './pdfWriter'
import { sectionText } from './textWriter'

export interface RunExportOptions {
  dbPath: string
  request: ExportRequest
  outPath: string
  onProgress(progress: ExportProgress): void
  isCanceled(): boolean
}

/** Reads one book or passage at a time, so the whole Bible is never in memory at once. */
export function* readSections(bible: BibleDb, request: ExportRequest): Generator<LayoutSection> {
  const { selection } = request
  if (selection.kind === 'passages') {
    for (const p of selection.passages) {
      yield { kind: 'passage', title: p.label, bookId: p.bookId, verses: bible.getVerses(p) }
    }
    return
  }
  for (const bookId of selection.bookIds) {
    const { name, chapters } = bookById(bookId)
    const verses = bible.getVerses({ bookId, startChapter: 1, startVerse: 1, endChapter: chapters, endVerse: 999 })
    yield { kind: 'book', title: name, bookId, verses }
  }
}

/** Writes the export to outPath. Resolves false when canceled; the caller deletes the unfinished file. */
export async function runExport({ dbPath, request, outPath, onProgress, isCanceled }: RunExportOptions): Promise<boolean> {
  const bible = BibleDb.open(dbPath)
  const out = createWriteStream(outPath, { flags: 'wx' })
  const closed = finished(out)
  closed.catch(() => {}) // reported by the awaits below
  let pdf: PdfWriter | null = null
  try {
    await once(out, 'open')
    const total = countVerses(request.selection, createIndex(bible.verseCounts()))
    // Lets cancel messages in, and waits for the disk when it falls behind.
    const pause = async () => {
      if (out.errored) throw out.errored
      await (out.writableNeedDrain ? Promise.race([once(out, 'drain'), closed]) : nextTurn())
    }
    const sections = readSections(bible, request)
    if (request.format === 'text') {
      let done = 0
      for (const section of sections) {
        if (isCanceled()) return false
        out.write((done > 0 ? '\r\n' : '') + sectionText(section))
        done += section.verses.length
        onProgress({ done, total })
        await pause()
      }
      out.end()
    } else {
      pdf = new PdfWriter(suggestedFileName(request).replace(/\.pdf$/, ''), request.size)
      pdf.doc.pipe(out)
      for (const page of layoutPages(sections, request.size, request.strongs, pdf.measure)) {
        if (isCanceled()) return false
        pdf.addPage(page)
        onProgress({ done: page.versesDone, total })
        await pause()
      }
      pdf.end()
    }
    await closed
    return true
  } finally {
    bible.close()
    if (!out.closed) {
      pdf?.doc.unpipe(out)
      out.destroy()
      await once(out, 'close')
    }
  }
}
````

- [ ] **Step 4: Run the tests and type check**

Run: `npm test -- tests/main/runExport.test.ts tests/data/exportWholeBible.test.ts && npm run typecheck`
Expected: PASS (the whole-Bible tests take a few seconds), no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/main/export/runExport.ts tests/main/runExport.test.ts tests/data/exportWholeBible.test.ts
git commit -m "feat: export books and passages to a file" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Background job and IPC

**Files:**
- Create: `src/main/export/exportJob.ts`, `src/main/export/exportWorker.ts`, `src/main/env.d.ts`
- Modify: `src/main/index.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`
- Test: `tests/main/exportJob.test.ts`

**Interfaces:**
- Consumes: `runExport` from Task 4; `normalizeExportRequest`, `suggestedFileName` from Task 1; `SaveResult` from `src/shared/types.ts`.
- Produces: `class ExportJobs { constructor(dbPath, startWorker); readonly running: boolean; run(request, filePath, onProgress): Promise<SaveResult>; cancel(): Promise<void> }`. On `window.bible.control`: `exportBible(request: ExportRequest): Promise<SaveResult>`, `cancelExport(): Promise<void>`, `onExportProgress(cb: (progress: ExportProgress) => void): Unsubscribe`.

- [ ] **Step 1: Write the failing test**

`tests/main/exportJob.test.ts`:

````ts
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ExportJobs, type ExportWorkerData, type ExportWorkerMessage } from '../../src/main/export/exportJob'
import type { ExportRequest } from '../../src/shared/exportSelection'

const REQUEST: ExportRequest = {
  selection: { kind: 'books', bookIds: [1] },
  format: 'pdf',
  size: 'standard',
  strongs: false,
}

class FakeWorker extends EventEmitter {
  terminate = vi.fn(() => this.emit('exit'))
  postMessage = vi.fn((_message: 'cancel') => this.finish({ kind: 'canceled' }))

  constructor(readonly data: ExportWorkerData) {
    super()
    writeFileSync(data.outPath, 'new')
  }

  finish(message: ExportWorkerMessage): void {
    this.emit('message', message)
    this.emit('exit')
  }
}

let dir: string
let file: string
let worker: FakeWorker
let jobs: ExportJobs

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'job-'))
  file = join(dir, 'KJV Genesis.pdf')
  jobs = new ExportJobs('bible.db', data => (worker = new FakeWorker(data)))
})

describe('ExportJobs', () => {
  it('reports progress and puts the finished file in place', async () => {
    writeFileSync(file, 'old')
    const onProgress = vi.fn()
    const result = jobs.run(REQUEST, file, onProgress)
    expect(worker.data).toMatchObject({ dbPath: 'bible.db', request: REQUEST })
    worker.emit('message', { kind: 'progress', progress: { done: 1, total: 2 } })
    expect(onProgress).toHaveBeenCalledWith({ done: 1, total: 2 })
    expect(readFileSync(file, 'utf8')).toBe('old')
    worker.finish({ kind: 'done' })
    expect(await result).toEqual({ kind: 'saved', fileName: 'KJV Genesis.pdf' })
    expect(readFileSync(file, 'utf8')).toBe('new')
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
    expect(jobs.running).toBe(false)
  })

  it('keeps the old file and removes the unfinished one when canceled', async () => {
    writeFileSync(file, 'old')
    const result = jobs.run(REQUEST, file, () => {})
    await jobs.cancel()
    expect(jobs.running).toBe(false)
    expect(await result).toEqual({ kind: 'canceled' })
    expect(readFileSync(file, 'utf8')).toBe('old')
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
  })

  it('stays canceled when the worker finishes first', async () => {
    const result = jobs.run(REQUEST, file, () => {})
    worker.postMessage.mockImplementation(() => worker.finish({ kind: 'done' }))
    await jobs.cancel()
    expect(await result).toEqual({ kind: 'canceled' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('stops a worker that does not answer a cancel', async () => {
    vi.useFakeTimers()
    try {
      const result = jobs.run(REQUEST, file, () => {})
      worker.postMessage.mockImplementation(() => {})
      const canceled = jobs.cancel()
      vi.advanceTimersByTime(5000)
      expect(worker.terminate).toHaveBeenCalled()
      await canceled
      expect(await result).toEqual({ kind: 'canceled' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports failures and crashes, and cleans up', async () => {
    const failed = jobs.run(REQUEST, file, () => {})
    worker.finish({ kind: 'error', message: 'disk full' })
    expect(await failed).toEqual({ kind: 'error', message: 'disk full' })

    const crashed = jobs.run(REQUEST, file, () => {})
    worker.emit('error', new Error('boom'))
    worker.emit('exit')
    expect(await crashed).toEqual({ kind: 'error', message: 'boom' })

    const vanished = jobs.run(REQUEST, file, () => {})
    worker.emit('exit')
    expect(await vanished).toEqual({ kind: 'error', message: 'The export stopped unexpectedly.' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('refuses a second export while one is running', async () => {
    const first = jobs.run(REQUEST, file, () => {})
    expect(await jobs.run(REQUEST, file, () => {})).toEqual({ kind: 'error', message: 'An export is already running.' })
    worker.finish({ kind: 'done' })
    expect((await first).kind).toBe('saved')
  })

  it('says the file is in use when it cannot be replaced', async () => {
    // Windows refuses to rename over a folder with the same EPERM it gives for a file another program has open.
    mkdirSync(file)
    const result = jobs.run(REQUEST, file, () => {})
    worker.finish({ kind: 'done' })
    expect(await result).toEqual({
      kind: 'error',
      message: 'The file is in use. Close it and try again, or choose another name.',
    })
    expect(readdirSync(dir)).toEqual(['KJV Genesis.pdf'])
  })

  it('does nothing when there is nothing to cancel', async () => {
    await expect(jobs.cancel()).resolves.toBeUndefined()
  })
})
````

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm test -- tests/main/exportJob.test.ts`
Expected: FAIL, cannot find `../../src/main/export/exportJob`.

- [ ] **Step 3: Implement the job and the worker**

`src/main/export/exportJob.ts`:

````ts
import { randomUUID } from 'node:crypto'
import { rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { ExportProgress, ExportRequest } from '../../shared/exportSelection'
import type { SaveResult } from '../../shared/types'

export interface ExportWorkerData {
  dbPath: string
  request: ExportRequest
  outPath: string
}

/** Sent by the worker. Exactly one message other than progress is sent, just before it exits. */
export type ExportWorkerMessage =
  | { kind: 'progress'; progress: ExportProgress }
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** The parts of a worker_threads Worker used here. Any message sent to it means "cancel". */
export interface ExportWorker {
  on(event: 'message', cb: (message: ExportWorkerMessage) => void): unknown
  on(event: 'error', cb: (error: Error) => void): unknown
  on(event: 'exit', cb: () => void): unknown
  postMessage(message: 'cancel'): void
  terminate(): unknown
}

interface Job {
  canceled: boolean
  worker: ExportWorker | null
  finished: Promise<SaveResult>
}

const CANCEL_TIMEOUT_MS = 5000
const IN_USE = 'The file is in use. Close it and try again, or choose another name.'

/** Runs one export at a time in a worker, and puts the file in place only when it is complete. */
export class ExportJobs {
  private job: Job | null = null

  constructor(
    private readonly dbPath: string,
    private readonly startWorker: (data: ExportWorkerData) => ExportWorker,
  ) {}

  get running(): boolean {
    return this.job !== null
  }

  run(request: ExportRequest, filePath: string, onProgress: (p: ExportProgress) => void): Promise<SaveResult> {
    if (this.job) return Promise.resolve({ kind: 'error', message: 'An export is already running.' })
    const job: Job = { canceled: false, worker: null, finished: Promise.resolve({ kind: 'canceled' }) }
    this.job = job
    job.finished = this.export(job, request, filePath, onProgress).finally(() => {
      this.job = null
    })
    return job.finished
  }

  /** Cancels the running export, if any, and resolves once it has been cleaned up. */
  async cancel(): Promise<void> {
    const job = this.job
    if (!job) return
    job.canceled = true
    job.worker?.postMessage('cancel')
    const timer = setTimeout(() => job.worker?.terminate(), CANCEL_TIMEOUT_MS)
    await job.finished
    clearTimeout(timer)
  }

  private async export(
    job: Job,
    request: ExportRequest,
    filePath: string,
    onProgress: (p: ExportProgress) => void,
  ): Promise<SaveResult> {
    const outPath = join(dirname(filePath), `.bible-export-${randomUUID()}.tmp`)
    try {
      const result = await this.work(job, { dbPath: this.dbPath, request, outPath }, onProgress)
      if (job.canceled || result.kind === 'canceled') return { kind: 'canceled' }
      if (result.kind === 'error') return result
      try {
        await rename(outPath, filePath)
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? ''
        const inUse = ['EPERM', 'EACCES', 'EBUSY'].includes(code)
        return { kind: 'error', message: inUse ? IN_USE : (e as Error).message }
      }
      return { kind: 'saved', fileName: basename(filePath) }
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    } finally {
      await rm(outPath, { force: true }).catch(() => {})
    }
  }

  /** Resolves when the worker has exited, so it no longer holds the file open. */
  private work(
    job: Job,
    data: ExportWorkerData,
    onProgress: (p: ExportProgress) => void,
  ): Promise<Exclude<ExportWorkerMessage, { kind: 'progress' }>> {
    return new Promise(resolve => {
      let result: Exclude<ExportWorkerMessage, { kind: 'progress' }> = {
        kind: 'error',
        message: 'The export stopped unexpectedly.',
      }
      const worker = this.startWorker(data)
      job.worker = worker
      worker.on('message', m => {
        if (m.kind === 'progress') onProgress(m.progress)
        else result = m
      })
      worker.on('error', e => {
        result = { kind: 'error', message: e.message }
      })
      worker.on('exit', () => resolve(result))
    })
  }
}
````

`src/main/export/exportWorker.ts`:

````ts
import { parentPort, workerData } from 'node:worker_threads'
import type { ExportWorkerData, ExportWorkerMessage } from './exportJob'
import { runExport } from './runExport'

const PROGRESS_EVERY_MS = 100

const port = parentPort
if (!port) throw new Error('exportWorker must run in a worker thread')
const send = (message: ExportWorkerMessage) => port.postMessage(message)

let canceled = false
port.on('message', () => {
  canceled = true
})

let lastSent = 0
runExport({
  ...(workerData as ExportWorkerData),
  isCanceled: () => canceled,
  onProgress: progress => {
    const now = Date.now()
    if (now - lastSent < PROGRESS_EVERY_MS) return
    lastSent = now
    send({ kind: 'progress', progress })
  },
})
  .then(
    finished => send({ kind: finished ? 'done' : 'canceled' }),
    (e: Error) => send({ kind: 'error', message: e.message }),
  )
  // The open port would otherwise keep this thread alive.
  .finally(() => port.close())
````

`src/main/env.d.ts`:

````ts
/// <reference types="electron-vite/node" />
````

- [ ] **Step 4: Run the test**

Run: `npm test -- tests/main/exportJob.test.ts`
Expected: PASS.

- [ ] **Step 5: Wire it up**

Apply these changes:

`src/shared/ipc.ts`:

````diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -17,6 +17,8 @@
   importList: 'imported:import',
   saveTextFile: 'file:save-text',
   printHtml: 'file:print-html',
+  exportBible: 'export:run',
+  cancelExport: 'export:cancel',
   listImported: 'imported:list',
   clearImported: 'imported:clear',
   removeImported: 'imported:remove',
@@ -36,4 +38,5 @@
   evtScroll: 'event:scroll',
   evtScrollPos: 'event:scroll-pos',
   evtDisplayInfo: 'event:display-info',
+  evtExportProgress: 'event:export-progress',
 } as const
````

`src/shared/api.ts`:

````diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -1,3 +1,4 @@
+import type { ExportProgress, ExportRequest } from './exportSelection'
 import type { PanelName } from './panels'
 import type { SearchPrefs, VerseRow } from './search'
 import type { Styles } from './styles'
@@ -38,6 +39,8 @@
   importList(): Promise<ImportResult>
   saveTextFile(suggestedName: string, content: string): Promise<SaveResult>
   printHtml(html: string): Promise<PrintResult>
+  exportBible(request: ExportRequest): Promise<SaveResult>
+  cancelExport(): Promise<void>
   listImported(): Promise<string[]>
   clearImported(): Promise<void>
   removeImported(indices: number[]): Promise<void>
@@ -50,6 +53,7 @@
   scroll(cmd: ScrollCommand): void
   onDisplayInfo(cb: (info: DisplayInfo) => void): Unsubscribe
   onScrollPos(cb: (top: number) => void): Unsubscribe
+  onExportProgress(cb: (progress: ExportProgress) => void): Unsubscribe
 }
 
 export interface DisplayApi {
````

`src/preload/index.ts`:

````diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -30,6 +30,8 @@
     importList: () => ipcRenderer.invoke(IPC.importList),
     saveTextFile: (suggestedName, content) => ipcRenderer.invoke(IPC.saveTextFile, suggestedName, content),
     printHtml: html => ipcRenderer.invoke(IPC.printHtml, html),
+    exportBible: request => ipcRenderer.invoke(IPC.exportBible, request),
+    cancelExport: () => ipcRenderer.invoke(IPC.cancelExport),
     listImported: () => ipcRenderer.invoke(IPC.listImported),
     clearImported: () => ipcRenderer.invoke(IPC.clearImported),
     removeImported: indices => ipcRenderer.invoke(IPC.removeImported, indices),
@@ -42,6 +44,7 @@
     scroll: cmd => ipcRenderer.send(IPC.scroll, cmd),
     onDisplayInfo: cb => subscribe(IPC.evtDisplayInfo, cb),
     onScrollPos: cb => subscribe(IPC.evtScrollPos, cb),
+    onExportProgress: cb => subscribe(IPC.evtExportProgress, cb),
   },
   display: {
     ready: () => ipcRenderer.invoke(IPC.displayReady),
````

`src/main/ipc.ts`:

````diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -1,6 +1,8 @@
 import { BrowserWindow as ElectronBrowserWindow, dialog, ipcMain, type BrowserWindow } from 'electron'
 import { basename } from 'node:path'
 import { readFile, writeFile } from 'node:fs/promises'
+import { createIndex } from '../shared/bibleIndex'
+import { normalizeExportRequest, suggestedFileName } from '../shared/exportSelection'
 import { IPC } from '../shared/ipc'
 import { isPanelName } from '../shared/panels'
 import { decodeTextFile, IMPORT_MAX_BYTES, parseImportText } from '../shared/importList'
@@ -17,6 +19,7 @@
   VerseRange,
 } from '../shared/types'
 import type { BibleDb } from './bibleDb'
+import type { ExportJobs } from './export/exportJob'
 import { listFonts } from './fonts'
 import { loadGroups } from './loadGroups'
 import type { UserDb } from './userDb'
@@ -24,6 +27,7 @@
 export interface MainContext {
   bible: BibleDb
   user: UserDb
+  exports: ExportJobs
   getControl(): BrowserWindow | null
   getDisplay(): BrowserWindow | null
   displayInfo(): DisplayInfo
@@ -96,6 +100,26 @@
       return { kind: 'error', message: (e as Error).message }
     }
   })
+  ipcMain.handle(IPC.exportBible, async (_e, raw: unknown): Promise<SaveResult> => {
+    const request = normalizeExportRequest(raw, createIndex(ctx.bible.verseCounts()))
+    if (!request) return { kind: 'error', message: 'Nothing valid was chosen to export.' }
+    const options: Electron.SaveDialogOptions = {
+      title: 'Export',
+      defaultPath: suggestedFileName(request),
+      filters: [
+        request.format === 'pdf'
+          ? { name: 'PDF files', extensions: ['pdf'] }
+          : { name: 'Text files', extensions: ['txt'] },
+      ],
+    }
+    const parent = ctx.getControl()
+    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
+    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
+    return ctx.exports.run(request, pick.filePath, progress =>
+      ctx.getControl()?.webContents.send(IPC.evtExportProgress, progress),
+    )
+  })
+  ipcMain.handle(IPC.cancelExport, () => ctx.exports.cancel())
   ipcMain.handle(IPC.printHtml, async (_e, html: string): Promise<PrintResult> => {
     const win = new ElectronBrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
     try {
````

`src/main/index.ts`:

````diff
--- a/src/main/index.ts
+++ b/src/main/index.ts
@@ -4,6 +4,8 @@
 import type { DisplayInfo } from '../shared/types'
 import { BibleDb } from './bibleDb'
 import { describeMonitors } from './displayPick'
+import { ExportJobs } from './export/exportJob'
+import createExportWorker from './export/exportWorker?nodeWorker'
 import { registerIpc } from './ipc'
 import { UserDb } from './userDb'
 import { createControlWindow, createDisplayWindow, placeDisplayWindow } from './windows'
@@ -85,7 +87,15 @@
       reposition()
     }
 
-    registerIpc({ bible, user, getControl: () => control, getDisplay: () => display, displayInfo, setMonitor })
+    const exports = new ExportJobs(bibleDbPath(), workerData => createExportWorker({ workerData }))
+    // Closing the app cancels an export and deletes its unfinished file before quitting.
+    app.on('before-quit', e => {
+      if (!exports.running) return
+      e.preventDefault()
+      void exports.cancel().then(() => app.quit())
+    })
+
+    registerIpc({ bible, user, exports, getControl: () => control, getDisplay: () => display, displayInfo, setMonitor })
 
     control = createControlWindow()
     display = createDisplayWindow()
````

- [ ] **Step 6: Type check, build and run every test**

Run: `npm run typecheck && npm run build && npm test`
Expected: no type errors, all tests pass, and `out/main/` contains `index.js` and an `exportWorker-*.js` of about 12 KB. A worker file of several hundred KB means PDFKit was bundled in: check that it is under `dependencies`, not `devDependencies`.

- [ ] **Step 7: Commit**

```bash
git add src/main/export/exportJob.ts src/main/export/exportWorker.ts src/main/env.d.ts src/main/index.ts src/main/ipc.ts src/preload/index.ts src/shared/ipc.ts src/shared/api.ts tests/main/exportJob.test.ts
git commit -m "feat: run exports in the background with progress and cancel" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: Export window, Help and README

**Files:**
- Create: `src/renderer/src/control/ExportPanel.tsx`
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`, `src/renderer/src/control/HelpPanel.tsx`, `README.md`
- Test: `tests/renderer/ExportPanel.test.tsx`, `tests/renderer/HelpPanel.test.tsx`

**Interfaces:**
- Consumes: Task 1's types, `BOOK_SETS` and `needsSizeWarning`; Task 5's `exportBible`, `cancelExport` and `onExportProgress`; `parseReferences(input, index): ParseResult`.
- Produces: `<ExportPanel index strongsAvailable onExport onCancel onProgress onClose />`.

Esc is handled in two places. The panel's capture-phase listener marks every Esc as handled, and `ControlScreen` ignores all its shortcuts while the window is open.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/ExportPanel.test.tsx`:

````tsx
// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExportPanel } from '../../src/renderer/src/control/ExportPanel'
import { createIndex } from '../../src/shared/bibleIndex'
import { BOOKS } from '../../src/shared/books'
import type { ExportProgress, ExportRequest } from '../../src/shared/exportSelection'
import type { SaveResult } from '../../src/shared/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const index = createIndex(Object.fromEntries(BOOKS.map(b => [b.id, Array<number>(b.chapters).fill(30)])))

let host: HTMLDivElement
let root: Root
let finish: (r: SaveResult) => void
let sendProgress: (p: ExportProgress) => void
const onExport = vi.fn((_request: ExportRequest) => new Promise<SaveResult>(resolve => (finish = resolve)))
const onCancel = vi.fn()
const onClose = vi.fn()
const onProgress = (cb: (p: ExportProgress) => void) => {
  sendProgress = cb
  return () => {}
}

const show = (props: Partial<ComponentProps<typeof ExportPanel>> = {}) =>
  act(() =>
    root.render(
      <ExportPanel
        index={index}
        strongsAvailable
        onExport={onExport}
        onCancel={onCancel}
        onProgress={onProgress}
        onClose={onClose}
        {...props}
      />,
    ),
  )
const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)!
const field = (text: string) =>
  [...host.querySelectorAll('label')].find(l => l.textContent === text)?.querySelector('input') as HTMLInputElement
const click = (el: HTMLElement) => act(() => el.click())
const type = (text: string) =>
  act(() => {
    const input = host.querySelector<HTMLInputElement>('.export-passages')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pressEsc = () => {
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  act(() => void host.dispatchEvent(e))
  return e
}
const settle = (r: SaveResult) => act(async () => finish(r))
const status = () => host.querySelector('[role=status]')!.textContent

beforeEach(() => {
  vi.clearAllMocks()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ExportPanel', () => {
  it('exports ticked books in Bible order', () => {
    show()
    expect(button('Export…').disabled).toBe(true)
    click(field('John'))
    click(field('Genesis'))
    click(button('Export…'))
    expect(onExport).toHaveBeenCalledWith({
      selection: { kind: 'books', bookIds: [1, 43] },
      format: 'pdf',
      size: 'standard',
      strongs: false,
    })
  })

  it('replaces the ticks with a set, or none', () => {
    show()
    click(field('Genesis'))
    const sets = { 'Whole Bible': 66, 'Old Testament': 39, 'New Testament': 27, Gospels: 4, None: 0 }
    for (const [label, count] of Object.entries(sets)) {
      click(button(label))
      expect(host.querySelectorAll('.export-books input:checked')).toHaveLength(count)
    }
  })

  it('exports typed passages, and only when they are all valid', () => {
    show()
    click(field('Passages'))
    expect(button('Export…').disabled).toBe(true)
    type('jn 3:16, xyz 4')
    expect(host.textContent).toContain('Unknown book "xyz"')
    expect(button('Export…').disabled).toBe(true)
    type('jn 3:16')
    click(button('Export…'))
    expect(onExport.mock.calls[0][0].selection).toEqual({
      kind: 'passages',
      passages: [{ label: 'John 3:16', bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }],
    })
  })

  it('keeps what was entered when switching modes', () => {
    show()
    click(field('Genesis'))
    click(field('Passages'))
    type('ps 23')
    click(field('Books'))
    expect(field('Genesis').checked).toBe(true)
    click(field('Passages'))
    expect(host.querySelector<HTMLInputElement>('.export-passages')!.value).toBe('ps 23')
  })

  it("offers text size and Strong's numbers for PDFs only", () => {
    show()
    click(field('Genesis'))
    click(field('Large print'))
    click(field("Include Strong's numbers"))
    click(button('Export…'))
    expect(onExport.mock.calls[0][0]).toMatchObject({ format: 'pdf', size: 'large', strongs: true })
  })

  it("hides them for plain text, which never has Strong's numbers", () => {
    show()
    click(field('Genesis'))
    click(field("Include Strong's numbers"))
    click(field('Plain text'))
    expect(field('Large print')).toBeUndefined()
    expect(field("Include Strong's numbers")).toBeUndefined()
    click(button('Export…'))
    expect(onExport.mock.calls[0][0]).toMatchObject({ format: 'text', strongs: false })
  })

  it("hides the Strong's option when there is no Strong's data", () => {
    show({ strongsAvailable: false })
    expect(field("Include Strong's numbers")).toBeUndefined()
  })

  it('warns about very large exports', () => {
    show()
    click(button('Whole Bible'))
    expect(host.textContent).not.toContain('thousands of pages')
    click(field('Large print'))
    expect(host.textContent).toContain('Large print of this much text can run to thousands of pages.')
  })

  it('shows progress, then the result', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    act(() => sendProgress({ done: 5, total: 10 }))
    const bar = host.querySelector('progress')!
    expect([bar.value, bar.max]).toEqual([5, 10])
    expect(host.querySelector('fieldset')!.disabled).toBe(true)
    await settle({ kind: 'saved', fileName: 'KJV Genesis.pdf' })
    expect(status()).toBe('Saved: KJV Genesis.pdf')
    expect(host.querySelector('fieldset')!.disabled).toBe(false)

    click(button('Export…'))
    await settle({ kind: 'error', message: 'disk full' })
    expect(status()).toBe('Could not export: disk full')
  })

  it('says so after Cancel, but not after closing the Save dialog', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    await settle({ kind: 'canceled' })
    expect(status()).toBe('')
    click(button('Export…'))
    click(button('Cancel'))
    expect(onCancel).toHaveBeenCalledOnce()
    await settle({ kind: 'canceled' })
    expect(status()).toBe('Export canceled')
  })

  it('closes on Esc only when idle, and always keeps Esc from the rest of the app', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    expect(pressEsc().defaultPrevented).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    expect(host.querySelector<HTMLButtonElement>('[aria-label="Close export"]')!.disabled).toBe(true)
    await settle({ kind: 'canceled' })
    expect(pressEsc().defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
````

`tests/renderer/HelpPanel.test.tsx`:

````diff
--- a/tests/renderer/HelpPanel.test.tsx
+++ b/tests/renderer/HelpPanel.test.tsx
@@ -22,6 +22,13 @@
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
     expect(out).toMatch(/Right-click[^<]*<strong>Clear<\/strong>/)
     expect(out).toContain('<strong>Add to Recent</strong>')
+  })
+
+  it('explains exporting the Bible', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['Exporting the Bible', '<strong>Export…</strong>', 'Large print', 'PDF or plain text']) {
+      expect(out).toContain(text)
+    }
   })
 
   it('explains clearing the Recent list', () => {
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/ExportPanel.test.tsx tests/renderer/HelpPanel.test.tsx`
Expected: FAIL, cannot find `ExportPanel`, and "explains exporting the Bible" fails.

- [ ] **Step 3: Implement the window**

`src/renderer/src/control/ExportPanel.tsx`:

````tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { BOOKS } from '../../../shared/books'
import {
  BOOK_SETS,
  needsSizeWarning,
  type ExportFormat,
  type ExportProgress,
  type ExportRequest,
  type ExportSelection,
  type ExportSize,
} from '../../../shared/exportSelection'
import { parseReferences } from '../../../shared/parser'
import type { BibleIndex, SaveResult } from '../../../shared/types'

interface Props {
  index: BibleIndex
  strongsAvailable: boolean
  onExport(request: ExportRequest): Promise<SaveResult>
  onCancel(): void
  onProgress(cb: (progress: ExportProgress) => void): () => void
  onClose(): void
}

const TESTAMENTS = [
  { label: 'Old Testament', books: BOOKS.slice(0, 39) },
  { label: 'New Testament', books: BOOKS.slice(39) },
]

export function ExportPanel({ index, strongsAvailable, onExport, onCancel, onProgress, onClose }: Props) {
  const [mode, setMode] = useState<ExportSelection['kind']>('books')
  const [bookIds, setBookIds] = useState<number[]>([])
  const [text, setText] = useState('')
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [size, setSize] = useState<ExportSize>('standard')
  const [strongs, setStrongs] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const cancelPressed = useRef(false)

  const parsed = useMemo(() => parseReferences(text, index), [text, index])
  const ready = mode === 'books' ? bookIds.length > 0 : parsed.groups.length > 0 && parsed.errors.length === 0

  const request: ExportRequest = {
    selection:
      mode === 'books'
        ? { kind: 'books', bookIds }
        : {
            kind: 'passages',
            passages: parsed.groups.map(({ label, bookId, startChapter, startVerse, endChapter, endVerse }) => ({
              label,
              bookId,
              startChapter,
              startVerse,
              endChapter,
              endVerse,
            })),
          },
    format,
    size,
    strongs: format === 'pdf' && strongsAvailable && strongs,
  }

  useEffect(() => onProgress(setProgress), [onProgress])

  // Runs before the control window's own key handler, so Esc can never clear the display from here.
  const latest = useRef({ busy, onClose })
  latest.current = { busy, onClose }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (!latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const toggleBook = (id: number) =>
    setBookIds(cur => (cur.includes(id) ? cur.filter(b => b !== id) : [...cur, id].sort((a, b) => a - b)))

  const run = async () => {
    cancelPressed.current = false
    setBusy(true)
    setProgress(null)
    setStatus(null)
    try {
      const result = await onExport(request)
      if (result.kind === 'saved') setStatus(`Saved: ${result.fileName}`)
      else if (result.kind === 'error') setStatus(`Could not export: ${result.message}`)
      else if (cancelPressed.current) setStatus('Export canceled')
    } catch (e) {
      setStatus(`Could not export: ${(e as Error).message}`)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const cancel = () => {
    cancelPressed.current = true
    onCancel()
  }

  const radio = <T extends string>(name: string, value: T, current: T, set: (v: T) => void, label: string) => (
    <label className="export-choice">
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => set(value)} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Export">
      <div className="help-panel export-panel">
        <h2>Export</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close export" disabled={busy} onClick={onClose}>
          ✕
        </button>

        <fieldset disabled={busy}>
          <legend>What to export</legend>
          {radio('export-mode', 'books', mode, setMode, 'Books')}
          {radio('export-mode', 'passages', mode, setMode, 'Passages')}

          {mode === 'books' ? (
            <>
              <div className="button-row export-sets">
                {BOOK_SETS.map(s => (
                  <button key={s.label} type="button" className="btn" onClick={() => setBookIds(s.bookIds)}>
                    {s.label}
                  </button>
                ))}
                <button type="button" className="btn" onClick={() => setBookIds([])}>
                  None
                </button>
              </div>
              <div className="export-books">
                {TESTAMENTS.map(t => (
                  <section key={t.label} aria-label={t.label}>
                    <h3>{t.label}</h3>
                    <div className="export-books__list">
                      {t.books.map(b => (
                        <label key={b.id} className="export-choice">
                          <input type="checkbox" checked={bookIds.includes(b.id)} onChange={() => toggleBook(b.id)} />
                          {b.name}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                className="export-passages"
                aria-label="Passages"
                placeholder="ps 23, jn 3:16-18, rom 8"
                spellCheck={false}
                autoFocus
                value={text}
                onChange={e => setText(e.target.value)}
              />
              {parsed.errors.length > 0 && (
                <ul className="ref-input__errors">
                  {parsed.errors.map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </fieldset>

        <fieldset disabled={busy}>
          <legend>Format</legend>
          {radio('export-format', 'pdf', format, setFormat, 'PDF')}
          {radio('export-format', 'text', format, setFormat, 'Plain text')}
        </fieldset>

        {format === 'pdf' && (
          <fieldset disabled={busy}>
            <legend>Text size</legend>
            {radio('export-size', 'standard', size, setSize, 'Standard')}
            {radio('export-size', 'large', size, setSize, 'Large print')}
            {strongsAvailable && (
              <label className="export-choice export-choice--block">
                <input type="checkbox" checked={strongs} onChange={e => setStrongs(e.target.checked)} />
                Include Strong's numbers
              </label>
            )}
          </fieldset>
        )}

        {ready && needsSizeWarning(request, index) && (
          <p className="export-warning">Large print of this much text can run to thousands of pages.</p>
        )}

        <div className="button-row">
          {busy ? (
            <>
              <progress aria-label="Export progress" max={progress?.total ?? 1} value={progress?.done ?? 0} />
              <button type="button" className="btn" onClick={cancel}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" disabled={!ready} onClick={() => void run()}>
              Export…
            </button>
          )}
          <span role="status">{status}</span>
        </div>
      </div>
    </div>
  )
}
````

`src/renderer/src/control/ControlScreen.tsx`:

````diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -1,4 +1,5 @@
 import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
+import type { ControlApi } from '../../../shared/api'
 import { bookById } from '../../../shared/books'
 import { toVerseList, toVerseText } from '../../../shared/exportVerses'
 import { EMPTY_SELECTION, clickSelection, contextSelection, joinSelected, type ListSelection } from '../../../shared/listSelection'
@@ -11,6 +12,7 @@
 import type { DisplayGroup, DisplayInfo, RefError, RefGroup, VerseRange } from '../../../shared/types'
 import { BrowsePanel } from './BrowsePanel'
 import './control.css'
+import { ExportPanel } from './ExportPanel'
 import { HelpPanel } from './HelpPanel'
 import { ImportedList } from './ImportedList'
 import { keyToAction } from './keys'
@@ -30,6 +32,7 @@
 import { useSearch } from './useSearch'
 
 const api = () => window.bible.control
+const subscribeExportProgress: ControlApi['onExportProgress'] = cb => api().onExportProgress(cb)
 
 export function ControlScreen() {
   const index = useBibleIndex()
@@ -56,6 +59,7 @@
     activeMonitorId: null,
   })
   const [helpOpen, setHelpOpen] = useState(false)
+  const [exportOpen, setExportOpen] = useState(false)
   const [panelCollapsed, setPanelCollapsed] = useState(false)
   const [browseCollapsed, setBrowseCollapsed] = useState(false)
   // Bumped whenever verses are shown some way other than the picker, so the picker jumps to them.
@@ -374,8 +378,8 @@
     [imported, index],
   )
 
-  const latest = useRef({ styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, openSearch })
-  latest.current = { styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, openSearch }
+  const latest = useRef({ styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, exportOpen, openSearch })
+  latest.current = { styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, exportOpen, openSearch }
 
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
@@ -385,6 +389,8 @@
       const inputFocused = !!el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)
       const action = keyToAction({ key: e.key, ctrlKey: e.ctrlKey, inputFocused })
       const cur = latest.current
+      // The Export window handles Esc itself; no other shortcut may reach the display from behind it.
+      if (cur.exportOpen) return
       if (cur.helpOpen) {
         if (action && (action.type === 'clear' || action.type === 'help')) {
           e.preventDefault()
@@ -414,6 +420,9 @@
       <div className="control__bar">
         <button type="button" className="btn help-btn" title="Help (F1)" onClick={() => setHelpOpen(true)}>
           ? Help
+        </button>
+        <button type="button" className="btn help-btn" disabled={!index} onClick={() => setExportOpen(true)}>
+          Export…
         </button>
       </div>
       <div
@@ -544,6 +553,16 @@
           )}
         </SidePanel>
       </div>
+      {exportOpen && index && (
+        <ExportPanel
+          index={index}
+          strongsAvailable={strongsAvailable}
+          onExport={request => api().exportBible(request)}
+          onCancel={() => void api().cancelExport()}
+          onProgress={subscribeExportProgress}
+          onClose={() => setExportOpen(false)}
+        />
+      )}
       {helpOpen && <HelpPanel version={__APP_VERSION__} onClose={() => setHelpOpen(false)} />}
     </div>
   )
````

`src/renderer/src/control/control.css`:

````diff
--- a/src/renderer/src/control/control.css
+++ b/src/renderer/src/control/control.css
@@ -472,6 +472,7 @@
 .control__bar {
   display: flex;
   justify-content: flex-end;
+  gap: 6px;
   padding: 6px 8px 0;
 }
 
@@ -520,6 +521,59 @@
   border-radius: 3px;
   background: #f7f8fa;
   font: 12px Consolas, monospace;
+}
+
+.export-panel fieldset {
+  margin: 0 0 10px;
+  padding: 6px 12px 10px;
+  border: 1px solid var(--border);
+  border-radius: 6px;
+}
+
+.export-choice {
+  display: inline-flex;
+  align-items: center;
+  gap: 5px;
+  margin-right: 16px;
+}
+
+.export-choice--block {
+  display: flex;
+  margin-top: 4px;
+}
+
+.export-sets {
+  flex-wrap: wrap;
+}
+
+.export-books {
+  max-height: 34vh;
+  overflow-y: auto;
+}
+
+.export-books__list {
+  columns: 4 140px;
+}
+
+.export-books__list .export-choice {
+  display: flex;
+  margin-right: 0;
+}
+
+.export-passages {
+  width: 100%;
+  box-sizing: border-box;
+  margin-top: 8px;
+  padding: 6px 8px;
+  font: inherit;
+}
+
+.export-warning {
+  margin: 0 0 10px;
+  padding: 6px 10px;
+  background: #fff4d6;
+  border: 1px solid #e6c65c;
+  border-radius: 4px;
 }
 
 .list-tabs {
````

- [ ] **Step 4: Document it**

`src/renderer/src/control/HelpPanel.tsx`:

````diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -194,6 +194,14 @@
           the Clear button or Esc).
         </p>
 
+        <h3>Exporting the Bible</h3>
+        <p>
+          Click <strong>Export…</strong> at the top to save the whole Bible, any books you tick, or passages you type
+          (<code>ps 23, jn 3:16-18</code>) as a PDF or plain text. PDFs come in <strong>Standard</strong> or{' '}
+          <strong>Large print</strong>, with Jesus' words in red, and can include Strong's numbers after the words.
+          Nothing on the display changes while you export.
+        </p>
+
         <h3>Blank vs Clear</h3>
         <p>Blank hides the verses but keeps them (press B again to bring them back); Clear removes them.</p>
 
````

`README.md`:

````diff
--- a/README.md
+++ b/README.md
@@ -18,6 +18,7 @@
 - Browse: the **Books | Chapters | Verses** column lets you point and click. Click a verse to show it; **Ctrl+click** adds or removes verses (across chapters and books); **Shift+click** selects a range from the last verse clicked; **Ctrl+Shift+click** adds a range. Double-click a chapter to show all of it. Whatever is on screen is highlighted in the picker. The arrow at the top hides or shows the column.
 - Strong's: click a word in the live preview to see its Strong's Hebrew or Greek entry in the panel under the preview; click H/G numbers in an entry to follow them, and **Back** to return. Dragging still selects words for highlighting. Tick **Show on display** on the panel to also show the entry in a band under the verses on the display, with the word tinted.
 - Right-click the live preview to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent** (saves what's on screen to the Recent list), or **Clear** everything from the preview and the display (same as Esc).
+- **Export…** (top right): save the whole Bible, any books you tick, or passages you type (`ps 23, jn 3:16-18`) as a PDF or plain text. PDFs come in **Standard** (two columns) or **Large print** (18 point), with Jesus' words in red, the book and chapter at the top of every page, and bookmarks; tick **Include Strong's numbers** to print them after the words. The display is not affected while you export.
 - **Display on** (right panel): pick which monitor shows the verses; your choice is remembered.
 - **»** at the top of the right panel hides it to give the preview more room; **«** brings it back. Shortcuts and the highlight toolbar still work while it is hidden.
 - **F1** or **? Help**: shows how to use everything.
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass, no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/ExportPanel.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/ExportPanel.test.tsx tests/renderer/HelpPanel.test.tsx
git commit -m "feat: Export window for the whole Bible, books or passages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 7: Check the real app

**Files:** none, unless a check fails. Fix a failure test-first in the task's files that own it.

Ask the user before starting the app: it opens on their second monitor, and only one copy can run at a time.

- [ ] **Step 1: Build an unpacked app without changing the version**

Run: `npm run build && npx electron-builder --win --dir`
Expected: `release/win-unpacked/BibleDisplay.exe`. `release/` is git-ignored, and `git status` shows no change to `package.json`.

- [ ] **Step 2: Export from the packaged app**

Start `release/win-unpacked/BibleDisplay.exe`, show a passage on the display, then click **Export…**.

- Whole Bible, Standard: the progress bar moves, the status says `Saved: KJV Bible.pdf`, and the file has 761 pages. While it runs, the verses stay on the display.
- Whole Bible, Large print with Strong's numbers: the warning shows and the suggested name is `KJV Bible - Large print - Strong's.pdf`. Press **Cancel** partway: it says `Export canceled`, and the folder has no new file and no `.bible-export-*.tmp`.
- Passages `ps 23, jn 3:16-18` as plain text: the file opens correctly in Notepad.
- Export over a PDF that is open in Adobe Acrobat or another reader that locks files: the in-use message appears and the old file still opens.
- Close the app during a Large print export of the whole Bible: it quits, leaving no `.bible-export-*.tmp`.

- [ ] **Step 3: Check the keyboard**

With verses on the display and the Export window open, press Esc: the window closes and the verses stay. Open it again, click a blank part of the window and press B, PgDn and Ctrl +: the display does not change.

- [ ] **Step 4: Check pages by eye**

In the standard PDF look at Genesis 1, Psalm 119, Matthew 5 and Revelation 22. In large print with Strong's numbers look at John 3. Check the page headings, red letters, columns, number placement, and that bookmarks jump to the right chapter without changing the zoom.

- [ ] **Step 5: Report**

Tell the user what passed and what did not, with time, page count and file size for the whole-Bible exports. Then use superpowers:finishing-a-development-branch.
