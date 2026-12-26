# Notes on Verses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Private, plain-text notes on a verse or passage, shown in a Notes section, marked ✎ in the text, and backed up to files.

**Architecture:** Pure logic lives in `src/shared`; a `notes` table in `user.db` is written only by the main process; one hook, `useNotes`, holds the study window's list and the note being written. Saving, deleting and undoing are *synchronous* IPC calls (`sendSync`): each writes one small row, and being synchronous means no save can be overtaken by another or lost as the window closes.

**Tech Stack:** Electron 44, React 19, TypeScript 7, better-sqlite3, Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-verse-notes-design.md`

## Global Constraints

- Plain text only; a note holds up to 20,000 characters and is never rendered as HTML.
- Notes save half a second after typing pauses, and at once on finishing, moving to another verse, folding or popping the section, and closing the app.
- Notes and the ✎ never reach the display, the preview, prints, exports or saved verse text. `VerseView` is not touched.
- "Bring in notes…" never changes or deletes a note.
- The automatic copies: `<userData>\Notes copies\`, one a day, 10 kept, nothing written or removed when there are no notes.
- No new dependencies. Never bump the version by hand; `npm run dist` does it. Building an installer and pushing are not part of this plan.
- Many files use CRLF. Keep each file's own line endings.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- One test file: `npm test -- tests/shared/notes.test.ts`. Types: `npm run typecheck`.

## Files

| File | Task | Purpose |
|---|---|---|
| `src/shared/notes.ts` | 1 | Note type, checks, order, search, file format |
| `src/shared/findReferences.ts` | 2 | References inside text |
| `src/main/notesDb.ts`, `src/main/notesCopies.ts` | 3 | Table; backup files |
| `src/main/notesIpc.ts` | 4 | Requests from the window, checked |
| `src/renderer/src/control/useNotes.ts` | 5 | List, draft, saving, undo |
| `src/renderer/src/control/NotesPanel.tsx`, `notes.css` | 6 | The section |
| `ReadingView`, `ReadingPane`, `PreviewMenu` | 7 | ✎ and "Add note…" |
| `ControlScreen`, `panels.ts`, `popouts.ts`, `userDb.ts` | 8 | Section and wiring |
| `e2e/notes.spec.ts` | 9 | The real app |
| Help, README, release notes | 10 | Words, full checks |

---

### Task 1: Shared note logic

**Files:** Create `src/shared/notes.ts`; test `tests/shared/notes.test.ts`.

**Interfaces — Produces:** `VerseNote`, `NoteText`, `NOTE_MAX`, `NOTES_FILE_MAX_BYTES`, `NOTES_HEADER`, `checkSpan(raw, index): VerseSpan | null`, `cleanNoteText(raw): string | null`, `sortNotes`, `covers(span, verse)`, `notesFor(notes, verse)`, `verseSpan(verse)`, `passageFor(passages, verse)`, `noteCounts(notes): Map<string, number>`, `searchNotes(notes, query)`, `sameNoteKey(note)`, `notesFileText(notes)`, `readNotesText(text, index): NotesFile | null`, `BringInResult`, `broughtInText(result)`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { bookById } from '../../src/shared/books'
import {
  broughtInText, checkSpan, cleanNoteText, covers, NOTE_MAX, noteCounts, notesFileText, notesFor, passageFor,
  readNotesText, sameNoteKey, searchNotes, sortNotes, type VerseNote,
} from '../../src/shared/notes'
import type { BibleIndex, VerseSpan } from '../../src/shared/types'

/** Every chapter has 40 verses. */
const index: BibleIndex = { verseCount: (b, c) => (c <= bookById(b).chapters ? 40 : 0) }
const span = (bookId: number, startChapter: number, startVerse: number, endChapter = startChapter, endVerse = startVerse): VerseSpan => ({
  bookId, startChapter, startVerse, endChapter, endVerse,
})
let id = 0
const note = (s: VerseSpan, text = 'x'): VerseNote => ({ id: ++id, span: s, text, createdAt: '', changedAt: '' })
const at = (chapter: number, verse: number, bookId = 43) => ({ bookId, chapter, verse })

describe('checking', () => {
  it('takes only real passages', () => {
    expect(checkSpan({ ...span(43, 3, 1, 4, 2), extra: 1 }, index)).toEqual(span(43, 3, 1, 4, 2))
    for (const bad of [null, 'John', {}, span(0, 1, 1), span(67, 1, 1), span(43, 22, 1), span(43, 3, 41), span(43, 3, 5, 3, 4), span(43, 4, 1, 3, 1), span(43, 3, 1.5)]) {
      expect(checkSpan(bad, index)).toBeNull()
    }
  })
  it('keeps text as typed with plain line ends, and refuses blank or overlong text', () => {
    expect(cleanNoteText('a\r\n b \rc\n')).toBe('a\n b \nc\n')
    expect(cleanNoteText('x'.repeat(NOTE_MAX))).toHaveLength(NOTE_MAX)
    for (const bad of [' \n ', 5, null, 'x'.repeat(NOTE_MAX + 1)]) expect(cleanNoteText(bad)).toBeNull()
  })
})

describe('which notes', () => {
  it('covers the passage and not its neighbours, over chapters too', () => {
    const s = span(43, 3, 35, 4, 2)
    expect([at(3, 35), at(3, 40), at(4, 1), at(4, 2)].every(v => covers(s, v))).toBe(true)
    expect([at(3, 34), at(4, 3), at(3, 35, 42)].some(v => covers(s, v))).toBe(false)
  })
  it('sorts in Bible order, shorter first, then oldest first', () => {
    const [a, b, c, d] = [note(span(43, 3, 1, 3, 8)), note(span(43, 3, 1)), note(span(43, 3, 1)), note(span(1, 1, 1))]
    expect(sortNotes([a, c, b, d])).toEqual([d, b, c, a])
    expect(notesFor([a, c, b, d], at(3, 1))).toEqual([b, c, a])
    expect(notesFor([a, c, b, d], at(3, 8))).toEqual([a])
  })
  it('uses the selected passage that has the verse, or the verse', () => {
    const selected = [{ ...span(43, 3, 1, 3, 8), whole: false }]
    expect(passageFor(selected, at(3, 5))).toEqual(span(43, 3, 1, 3, 8))
    expect(passageFor(selected, at(3, 9))).toEqual(span(43, 3, 9))
  })
  it('counts notes at the verse where they start', () => {
    expect([...noteCounts([note(span(43, 3, 1, 3, 8)), note(span(43, 3, 1)), note(span(43, 3, 2))])]).toEqual([['43.3.1', 2], ['43.3.2', 1]])
  })
  it('searches the text and the passage, ignoring case', () => {
    const [a, b] = [note(span(43, 3, 16), 'God so LOVED'), note(span(1, 1, 1), 'light')]
    expect(searchNotes([a, b], ' loved ')).toEqual([a])
    expect(searchNotes([a, b], 'genesis')).toEqual([b])
    expect(searchNotes([a, b], '')).toEqual([a, b])
  })
})

describe('the file', () => {
  const texts = ['one\n\nthree', '> quoted\n  indented', 'John 3:16', 'ἀγάπη חֶסֶד', 'ends with a gap\n\nx']
  it('reads back what it wrote', () => {
    const notes = texts.map((t, i) => note(span(43, 3, i + 1, 4, 2), t))
    const file = readNotesText(notesFileText(notes), index)!
    expect(file.unreadable).toEqual([])
    expect(file.notes).toEqual(notes.map(n => ({ span: n.span, text: n.text })))
  })
  it('is easy to read', () => {
    expect(notesFileText([note(span(43, 3, 1, 3, 8), 'a\n\nb')])).toBe('Bible Display notes\n\nJohn 3:1-8\n> a\n>\n> b\n')
  })
  it('reads Windows line ends and names what it cannot read', () => {
    const file = readNotesText('\r\nBible Display notes\r\n\r\nJohn 99:1\r\n> lost\r\n\r\nJohn 3:16\r\n> kept\r\n\r\nJohn 3:17\r\n', index)!
    expect(file.notes).toEqual([{ span: span(43, 3, 16), text: 'kept' }])
    expect(file.unreadable).toEqual(['John 99:1', 'John 3:17'])
  })
  it('refuses another kind of file', () => {
    expect(readNotesText('Lesson: Love\nJohn 3:16\n> hi', index)).toBeNull()
    expect(readNotesText('', index)).toBeNull()
  })
  it('compares notes without spaces at line ends or blank lines at the end', () => {
    const s = span(43, 3, 16)
    expect(sameNoteKey({ span: s, text: 'a  \nb\n\n' })).toBe(sameNoteKey({ span: s, text: 'a\nb' }))
    expect(sameNoteKey({ span: s, text: ' a' })).not.toBe(sameNoteKey({ span: s, text: 'a' }))
  })
  it('says what was brought in', () => {
    expect(broughtInText({ kind: 'ok', added: 12, already: 30, unreadable: [] })).toBe('Added 12 notes. 30 were already here.')
    expect(broughtInText({ kind: 'ok', added: 1, already: 1, unreadable: [] })).toBe('Added 1 note. 1 was already here.')
    expect(broughtInText({ kind: 'ok', added: 0, already: 0, unreadable: ['a', 'b', 'c', 'd'] })).toBe('Added 0 notes. 4 could not be read: a, b, c…')
  })
})
```

- [ ] **Step 2:** `npm test -- tests/shared/notes.test.ts` — expect FAIL: cannot find `src/shared/notes`.

- [ ] **Step 3: Write `src/shared/notes.ts`**

```ts
import { BOOKS } from './books'
import { parseReferences, plural, spanLabel } from './parser'
import type { Passage, VerseRef } from './pickerSelection'
import type { BibleIndex, VerseSpan } from './types'

/** What a note says and the passage it is on. */
export interface NoteText {
  span: VerseSpan
  text: string
}
/** A note the teacher wrote. Private: it never goes to the display or into an export. */
export interface VerseNote extends NoteText {
  id: number
  createdAt: string
  changedAt: string
}

export const NOTE_MAX = 20_000
/** Far more than anyone writes; a backup must never be too large to bring back. */
export const NOTES_FILE_MAX_BYTES = 100 * 1_048_576
export const NOTES_HEADER = 'Bible Display notes'

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1
const point = (chapter: number, verse: number) => chapter * 1000 + verse
const startOf = (s: VerseSpan) => point(s.startChapter, s.startVerse)
const endOf = (s: VerseSpan) => point(s.endChapter, s.endVerse)
const pick = (s: VerseSpan): VerseSpan => ({
  bookId: s.bookId, startChapter: s.startChapter, startVerse: s.startVerse, endChapter: s.endChapter, endVerse: s.endVerse,
})

/** A passage sent over IPC: real verses in one book, in order; otherwise null. */
export function checkSpan(raw: unknown, index: BibleIndex): VerseSpan | null {
  if (typeof raw !== 'object' || raw === null) return null
  const s = raw as VerseSpan
  if (![s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse].every(whole) || s.bookId > BOOKS.length) return null
  if (s.startVerse > index.verseCount(s.bookId, s.startChapter) || s.endVerse > index.verseCount(s.bookId, s.endChapter)) return null
  return endOf(s) < startOf(s) ? null : pick(s)
}

/** The text with plain line ends; null when it is blank, too long or not text. */
export function cleanNoteText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.replace(/\r\n?/g, '\n')
  return text.trim() === '' || text.length > NOTE_MAX ? null : text
}

export const sortNotes = (notes: VerseNote[]): VerseNote[] =>
  [...notes].sort((a, b) => a.span.bookId - b.span.bookId || startOf(a.span) - startOf(b.span) || endOf(a.span) - endOf(b.span) || a.id - b.id)

export const covers = (s: VerseSpan, v: VerseRef): boolean =>
  s.bookId === v.bookId && startOf(s) <= point(v.chapter, v.verse) && point(v.chapter, v.verse) <= endOf(s)

export const notesFor = (notes: VerseNote[], v: VerseRef): VerseNote[] => sortNotes(notes.filter(n => covers(n.span, v)))

export const verseSpan = (v: VerseRef): VerseSpan => ({
  bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse,
})

/** What a new note on this verse is about: the selected passage that has it, or the verse alone. */
export function passageFor(passages: Passage[], v: VerseRef): VerseSpan {
  const p = passages.find(x => covers(x, v))
  return p ? pick(p) : verseSpan(v)
}

/** How many notes start at each verse ("43.3.16"). */
export function noteCounts(notes: VerseNote[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { span: s } of notes) {
    const key = `${s.bookId}.${s.startChapter}.${s.startVerse}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export function searchNotes(notes: VerseNote[], query: string): VerseNote[] {
  const q = query.trim().toLowerCase()
  return q ? notes.filter(n => n.text.toLowerCase().includes(q) || spanLabel(n.span).toLowerCase().includes(q)) : notes
}

/** Two notes with the same key say the same thing about the same passage. */
export const sameNoteKey = (n: NoteText): string =>
  `${spanLabel(n.span)}\n${n.text.split('\n').map(l => l.trimEnd()).join('\n').trimEnd()}`

export function notesFileText(notes: VerseNote[]): string {
  const parts = sortNotes(notes).map(n => [spanLabel(n.span), ...n.text.split('\n').map(l => (l === '' ? '>' : `> ${l}`))].join('\n'))
  return `${[NOTES_HEADER, ...parts].join('\n\n')}\n`
}

export interface NotesFile {
  notes: NoteText[]
  /** The passages (as written) whose notes could not be read. */
  unreadable: string[]
}

/** Reads a notes file; null when it is some other kind of file. */
export function readNotesText(text: string, index: BibleIndex): NotesFile | null {
  const lines = text.split(/\r?\n/)
  const first = lines.findIndex(l => l.trim() !== '')
  if (first < 0 || lines[first].trim() !== NOTES_HEADER) return null
  const file: NotesFile = { notes: [], unreadable: [] }
  let passage: string | null = null
  let body: string[] = []
  const finish = () => {
    if (passage === null && body.length === 0) return
    const { groups, errors } = parseReferences(passage ?? '', index)
    const span = groups.length === 1 && errors.length === 0 ? checkSpan(groups[0], index) : null
    const noteText = cleanNoteText(body.join('\n'))
    if (span && noteText !== null) file.notes.push({ span, text: noteText })
    else file.unreadable.push(passage ?? '(no passage)')
  }
  for (const line of lines.slice(first + 1)) {
    if (line.startsWith('>')) body.push(line.slice(1).replace(/^ /, ''))
    else if (line.trim() !== '') {
      finish()
      passage = line.trim()
      body = []
    }
  }
  finish()
  return file
}

export type BringInResult =
  | { kind: 'ok'; added: number; already: number; unreadable: string[] }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

export function broughtInText(r: Extract<BringInResult, { kind: 'ok' }>): string {
  const out = [`Added ${plural(r.added, 'note')}.`]
  if (r.already > 0) out.push(`${r.already} ${r.already === 1 ? 'was' : 'were'} already here.`)
  const bad = r.unreadable
  if (bad.length > 0) out.push(`${bad.length} could not be read: ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : '.'}`)
  return out.join(' ')
}
```

- [ ] **Step 4:** Run the test again — expect PASS. Run `npm run typecheck` — no errors.
- [ ] **Step 5:** `git add src/shared/notes.ts tests/shared/notes.test.ts` and commit `feat(notes): note passages, order, search and the notes file`.

---

### Task 2: References inside text

**Files:** Create `src/shared/findReferences.ts`; test `tests/shared/findReferences.test.ts`.

**Interfaces — Produces:** `interface FoundReference { start: number; end: number; groups: RefGroup[] }`, `findReferences(text: string, index: BibleIndex): FoundReference[]`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { bookById } from '../../src/shared/books'
import { findReferences } from '../../src/shared/findReferences'
import type { BibleIndex } from '../../src/shared/types'

const index: BibleIndex = { verseCount: (b, c) => (c <= bookById(b).chapters ? 40 : 0) }
const found = (t: string) => findReferences(t, index).map(r => [t.slice(r.start, r.end), ...r.groups.map(g => g.label)])

describe('findReferences', () => {
  it.each([
    ['See Romans 5:8.', [['Romans 5:8', 'Romans 5:8']]],
    ['1 Cor 13:4-7 and Rom. 8:1', [['1 Cor 13:4-7', '1 Corinthians 13:4-7'], ['Rom. 8:1', 'Romans 8:1']]],
    ['Jn 3:16, 18 say', [['Jn 3:16, 18', 'John 3:16', 'John 3:18']]],
    ['John 3:16, 2 Cor 5:17', [['John 3:16', 'John 3:16'], ['2 Cor 5:17', '2 Corinthians 5:17']]],
    ['Matthew 5:30-6:1', [['Matthew 5:30-6:1', 'Matthew 5:30-6:1']]],
    ['Song of Solomon 2:1', [['Song of Solomon 2:1', 'Song of Solomon 2:1']]],
    ['read Romans 8, Psalm 23', [['Romans 8', 'Romans 8'], ['Psalm 23', 'Psalms 23']]],
    ['(1 John 4:9)', [['1 John 4:9', '1 John 4:9']]],
  ])('finds the references in "%s"', (text, expected) => expect(found(text)).toEqual(expected))

  it.each([
    'Romans 99:1', '1 John 9:3', 'John 3:160', 'Rom 8', 'romans 5:8', 'Then 5:8', 'at 5:30', 'Romans 8th', 'Bob 3:16',
    'https://example.com/John 3', 'www.example.com/?q=Romans+5:8', '',
  ])('leaves "%s" as plain text', text => expect(found(text)).toEqual([]))
})
```

- [ ] **Step 2:** `npm test -- tests/shared/findReferences.test.ts` — expect FAIL: module not found.

- [ ] **Step 3: Write `src/shared/findReferences.ts`**

```ts
import { BOOKS } from './books'
import { parseReferences } from './parser'
import { bookKeys, normalizeBookText } from './resolve'
import type { BibleIndex, RefGroup } from './types'

export interface FoundReference {
  start: number
  end: number
  /** One, or several for a list such as "Jn 3:16, 18". */
  groups: RefGroup[]
}

const SHORT_FORMS = new Set(BOOKS.flatMap(bookKeys))
/** Books that may be followed by a chapter alone: "Rom 8" or "Is 5" is too easily ordinary writing. */
const FULL_NAMES = new Set([...BOOKS.map(b => b.name), 'Psalm', 'Song of Songs'].map(normalizeBookText))

const ADDRESS = /(?:https?:\/\/|www\.)\S+/gi
// 1: the book; 2: a chapter and verses; 3: a chapter alone. A number after a comma that starts a book name ("2 Cor") is not a verse.
const REFERENCE =
  /(?<![\p{L}\p{N}])((?:[1-3] ?)?[A-Z][A-Za-z]*(?: of [A-Z][a-z]+)?)\.? ?(?:(\d{1,3}:\d{1,3}(?!\d)(?: ?[-–—] ?\d{1,3}(?::\d{1,3})?(?!\d))?(?:, ?\d{1,3}(?:[-–—]\d{1,3})?(?![\d:]| ?[A-Z]))*)|(\d{1,3})(?!:\d|[\p{L}\d]))/gu

/** The Bible references written in a text. Only ones that exist; web addresses are left alone. */
export function findReferences(text: string, index: BibleIndex): FoundReference[] {
  const addresses = [...text.matchAll(ADDRESS)].map(m => ({ start: m.index, end: m.index + m[0].length }))
  const found: FoundReference[] = []
  for (const m of text.matchAll(REFERENCE)) {
    const start = m.index
    const end = start + m[0].length
    const book = normalizeBookText(m[1])
    if (!(m[2] ? SHORT_FORMS : FULL_NAMES).has(book)) continue
    if (addresses.some(a => start < a.end && end > a.start)) continue
    const { groups, errors } = parseReferences(m[0], index)
    if (errors.length === 0 && groups.length > 0) found.push({ start, end, groups })
  }
  return found
}
```

- [ ] **Step 4:** Run the test — expect PASS. If a case fails, change the pattern, not the case: the cases are the spec's rules. Run `npm run typecheck`.
- [ ] **Step 5:** Commit both files: `feat(notes): find the Bible references in a text`.

---

### Task 3: The table and the backup files

**Files:** Create `src/main/notesDb.ts`, `src/main/notesCopies.ts`; modify `src/main/userDb.ts` (SCHEMA, constructor); test `tests/main/notesDb.test.ts`, `tests/main/notesCopies.test.ts`.

**Interfaces**
- Consumes: Task 1.
- Produces: `class NotesDb { list(): VerseNote[]; save(id: number | null, span: VerseSpan, text: string): VerseNote; remove(id: number): void; restore(note: VerseNote): void; bringIn(notes: NoteText[]): { added: number; already: number } }`, `UserDb.notes: NotesDb`, `localDay(d: Date): string`, `copyName(day: string): string`, `writeWhole(path, text): void`, `writeDailyCopy(dir, notes, day): void`.

- [ ] **Step 1: Write the failing tests**

`tests/main/notesDb.test.ts`:

```ts
import Database from 'better-sqlite3'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'

const opened: UserDb[] = []
const newPath = () => join(mkdtempSync(join(tmpdir(), 'notes-')), 'user.db')
const open = (path = newPath()) => {
  const db = UserDb.open(path)
  opened.push(db)
  return db
}
afterEach(() => {
  while (opened.length) opened.pop()!.close()
})
const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_8 = { ...V16, startVerse: 1, endVerse: 8 }

describe('NotesDb', () => {
  it('keeps notes after reopening, in Bible order', () => {
    const path = newPath()
    const db = open(path)
    const a = db.notes.save(null, V16, 'a')
    const b = db.notes.save(null, P1_8, 'b')
    opened.pop()!.close()
    expect(open(path).notes.list()).toEqual([b, a])
  })
  it('changes the text and passage, and keeps when it was written', () => {
    const { notes } = open()
    const a = notes.save(null, P1_8, 'a')
    const changed = notes.save(a.id, V16, 'better')
    expect(changed).toMatchObject({ id: a.id, span: V16, text: 'better', createdAt: a.createdAt })
    expect(notes.list()).toEqual([changed])
  })
  it('writes the note anew when the one being changed is gone', () => {
    const { notes } = open()
    notes.save(99, V16, 'kept')
    expect(notes.list().map(n => n.text)).toEqual(['kept'])
  })
  it('deletes a note and brings the same one back', () => {
    const { notes } = open()
    const a = notes.save(null, V16, 'a')
    notes.remove(a.id)
    expect(notes.list()).toEqual([])
    notes.restore(a)
    notes.restore(a)
    expect(notes.list()).toEqual([a])
  })
  it('brings in only what is not here, and changes nothing', () => {
    const { notes } = open()
    const a = notes.save(null, V16, 'a')
    const file = [{ span: V16, text: 'a \n' }, { span: V16, text: 'older' }, { span: P1_8, text: 'a' }]
    expect(notes.bringIn(file)).toEqual({ added: 2, already: 1 })
    expect(notes.bringIn(file)).toEqual({ added: 0, already: 3 })
    expect(notes.list()).toHaveLength(3)
    expect(notes.list()).toContainEqual(a)
  })
  it('brings in all of a file or none of it', () => {
    const { notes } = open()
    const broken = { span: V16, text: null as unknown as string }
    expect(() => notes.bringIn([{ span: P1_8, text: 'ok' }, broken])).toThrow()
    expect(notes.list()).toEqual([])
  })
  it('adds the table to an older settings file', () => {
    const path = newPath()
    const old = new Database(path)
    old.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO settings VALUES ('strongsOnDisplay', 'true')")
    old.close()
    const db = open(path)
    expect(db.notes.list()).toEqual([])
    expect(db.getStrongsOnDisplay()).toBe(true)
  })
})
```

`tests/main/notesCopies.test.ts`:

```ts
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copyName, localDay, writeDailyCopy } from '../../src/main/notesCopies'
import type { VerseNote } from '../../src/shared/notes'

const dir = () => join(mkdtempSync(join(tmpdir(), 'copies-')), 'Notes copies')
const span = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const notes = (text: string): VerseNote[] => [{ id: 1, span, text, createdAt: '', changedAt: '' }]
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`

describe('the automatic copies', () => {
  it('names the day by the clock on the wall', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(copyName('2026-01-05')).toBe('Bible Display notes 2026-01-05.txt')
  })
  it('makes one a day and leaves it as it was', () => {
    const d = dir()
    writeDailyCopy(d, notes('morning'), day(1))
    writeDailyCopy(d, notes('evening'), day(1))
    expect(readdirSync(d)).toEqual([copyName(day(1))])
    expect(readFileSync(join(d, copyName(day(1))), 'utf8')).toContain('> morning')
  })
  it('keeps the 10 newest and touches no other file', () => {
    const d = dir()
    writeDailyCopy(d, notes('x'), day(1))
    writeFileSync(join(d, 'mine.txt'), 'mine')
    for (let n = 2; n <= 12; n++) writeDailyCopy(d, notes('x'), day(n))
    expect(readdirSync(d).sort()).toEqual([...Array.from({ length: 10 }, (_, i) => copyName(day(i + 3))), 'mine.txt'])
  })
  it('does nothing without notes', () => {
    const d = dir()
    writeDailyCopy(d, [], day(1))
    expect(existsSync(d)).toBe(false)
  })
})
```

- [ ] **Step 2:** `npm test -- tests/main/notesDb.test.ts tests/main/notesCopies.test.ts` — expect FAIL.

- [ ] **Step 3: Write the code**

`src/main/notesDb.ts`:

```ts
import type Database from 'better-sqlite3'
import { sameNoteKey, sortNotes, type NoteText, type VerseNote } from '../shared/notes'
import type { VerseSpan } from '../shared/types'

export const NOTES_SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  start_chapter INTEGER NOT NULL,
  start_verse INTEGER NOT NULL,
  end_chapter INTEGER NOT NULL,
  end_verse INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_start ON notes (book_id, start_chapter, start_verse);
`

interface Row {
  id: number
  book_id: number
  start_chapter: number
  start_verse: number
  end_chapter: number
  end_verse: number
  text: string
  created_at: string
  changed_at: string
}

const place = (s: VerseSpan) => [s.bookId, s.startChapter, s.startVerse, s.endChapter, s.endVerse]

/** The teacher's own notes. Whoever calls it has checked the passage and the text. */
export class NotesDb {
  constructor(private readonly db: Database.Database) {}

  list(): VerseNote[] {
    const rows = this.db.prepare('SELECT * FROM notes').all() as Row[]
    return sortNotes(
      rows.map(r => ({
        id: r.id,
        span: { bookId: r.book_id, startChapter: r.start_chapter, startVerse: r.start_verse, endChapter: r.end_chapter, endVerse: r.end_verse },
        text: r.text,
        createdAt: r.created_at,
        changedAt: r.changed_at,
      })),
    )
  }

  /** Writes a new note (id null) or changes one. A note that is gone is written anew, so its text is never lost. */
  save(id: number | null, span: VerseSpan, text: string): VerseNote {
    const now = new Date().toISOString()
    if (id !== null) {
      const row = this.db
        .prepare(
          `UPDATE notes SET book_id = ?, start_chapter = ?, start_verse = ?, end_chapter = ?, end_verse = ?, text = ?, changed_at = ?
           WHERE id = ? RETURNING created_at`,
        )
        .get(...place(span), text, now, id) as { created_at: string } | undefined
      if (row) return { id, span, text, createdAt: row.created_at, changedAt: now }
    }
    return this.insert(null, { span, text }, now, now)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id)
  }

  /** Puts back a deleted note as it was. */
  restore(note: VerseNote): void {
    if (this.db.prepare('SELECT 1 FROM notes WHERE id = ?').get(note.id)) return
    this.insert(note.id, note, note.createdAt, note.changedAt)
  }

  /** Adds the notes that are not here yet: all of them, or none if something goes wrong. */
  bringIn(notes: NoteText[]): { added: number; already: number } {
    return this.db.transaction(() => {
      const here = new Set(this.list().map(sameNoteKey))
      const now = new Date().toISOString()
      let added = 0
      for (const n of notes) {
        const key = sameNoteKey(n)
        if (here.has(key)) continue
        this.insert(null, n, now, now)
        here.add(key)
        added++
      }
      return { added, already: notes.length - added }
    })()
  }

  private insert(id: number | null, n: NoteText, createdAt: string, changedAt: string): VerseNote {
    const { lastInsertRowid } = this.db
      .prepare(
        `INSERT INTO notes (id, book_id, start_chapter, start_verse, end_chapter, end_verse, text, created_at, changed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, ...place(n.span), n.text, createdAt, changedAt)
    return { id: Number(lastInsertRowid), span: n.span, text: n.text, createdAt, changedAt }
  }
}
```

`src/main/notesCopies.ts`:

```ts
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOTES_HEADER, notesFileText, type VerseNote } from '../shared/notes'

const KEPT = 10
const COPY = /^Bible Display notes \d{4}-\d{2}-\d{2}\.txt$/

/** The day on the clock on the wall, YYYY-MM-DD. */
export const localDay = (d: Date): string =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')

export const copyName = (day: string): string => `${NOTES_HEADER} ${day}.txt`

/** Writes beside the file first, so the file itself is never half written. */
export function writeWhole(path: string, text: string): void {
  const part = `${path}.part`
  try {
    writeFileSync(part, text, 'utf8')
    renameSync(part, path)
  } catch (e) {
    rmSync(part, { force: true })
    throw e
  }
}

/** The day's copy of the notes, once a day. With no notes it does nothing, so an emptied settings file never pushes out good copies. */
export function writeDailyCopy(dir: string, notes: VerseNote[], day: string): void {
  if (notes.length === 0) return
  const path = join(dir, copyName(day))
  if (existsSync(path)) return
  mkdirSync(dir, { recursive: true })
  writeWhole(path, notesFileText(notes))
  const copies = readdirSync(dir).filter(f => COPY.test(f)).sort()
  for (const old of copies.slice(0, -KEPT)) rmSync(join(dir, old), { force: true })
}
```

In `src/main/userDb.ts`: import `NOTES_SCHEMA, NotesDb` from `./notesDb`; change `db.exec(SCHEMA)` to `db.exec(SCHEMA + NOTES_SCHEMA)`; replace the constructor:

```ts
  /** The teacher's notes on verses. */
  readonly notes: NotesDb

  private constructor(private readonly db: Database.Database) {
    this.notes = new NotesDb(db)
  }
```

- [ ] **Step 4:** Run both test files and `tests/main/userDb.test.ts` — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit the five files: `feat(notes): keep notes in the settings database, with a daily copy`.

---

### Task 4: Between the window and the main process

**Files:** Create `src/main/notesIpc.ts`; modify `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts` (the file holding `const api: BibleApi`), `src/main/index.ts`, `tests/helpers/fakeControlApi.ts`; test `tests/main/notesIpc.test.ts`.

**Interfaces**
- Consumes: Tasks 1 and 3.
- Produces, on `ControlApi`:

```ts
  /** The teacher's notes on verses, in Bible order. */
  getNotes(): Promise<VerseNote[]>
  /** Writes a note at once (id null: a new one). Synchronous, so nothing typed is lost as the window closes. Null: not saved. */
  saveNote(id: number | null, span: VerseSpan, text: string): VerseNote | null
  /** False: not deleted. */
  deleteNote(id: number): boolean
  /** Undoes a delete. False: not restored. */
  restoreNote(note: VerseNote): boolean
  /** Asks where, and writes every note to a text file. */
  saveNotesFile(): Promise<SaveResult>
  /** Asks for a notes file and adds the notes that are not here yet. */
  bringInNotes(): Promise<BringInResult>
  /** Opens the folder with the automatic copies. */
  openNotesCopies(): Promise<void>
```

- [ ] **Step 1: Write the failing test** `tests/main/notesIpc.test.ts`

```ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ dialog: {}, ipcMain: {}, shell: {} }))
import { noteRequests } from '../../src/main/notesIpc'
import { UserDb } from '../../src/main/userDb'
import { fakeIndex } from '../helpers/fakeIndex'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
let folder: string
let db: UserDb
let ask: ReturnType<typeof noteRequests>
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'notes-ipc-'))
  db = UserDb.open(join(folder, 'user.db'))
  ask = noteRequests(db.notes, fakeIndex)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  try {
    db.close()
  } catch {
    // Already closed by the test.
  }
})

describe('note requests', () => {
  it('saves a checked note and refuses anything else', () => {
    expect(ask.save(null, V16, 'a\r\nb')).toMatchObject({ span: V16, text: 'a\nb' })
    expect(ask.save(null, { ...V16, startVerse: 99 }, 'a')).toBeNull()
    expect(ask.save(null, V16, '  ')).toBeNull()
    expect(ask.save('1', V16, 'a')).toBeNull()
    expect(db.notes.list()).toHaveLength(1)
  })
  it('deletes and restores', () => {
    const n = ask.save(null, V16, 'a')!
    expect(ask.remove(n.id)).toBe(true)
    expect(ask.restore({ ...n, text: '' })).toBe(false)
    expect(ask.restore(n)).toBe(true)
    expect(db.notes.list()).toEqual([n])
  })
  it('says so, rather than throwing, when the database fails', () => {
    db.close()
    expect(ask.save(null, V16, 'a')).toBeNull()
    expect(ask.remove(1)).toBe(false)
  })
  it('brings in a file, and explains one it cannot', async () => {
    const path = join(folder, 'n.txt')
    writeFileSync(path, 'Bible Display notes\n\nJohn 3:16\n> hi\n\nNowhere 1\n> x\n')
    expect(await ask.bringIn(path)).toEqual({ kind: 'ok', added: 1, already: 0, unreadable: ['Nowhere 1'] })
    writeFileSync(path, 'shopping')
    expect(await ask.bringIn(path)).toEqual({ kind: 'error', message: 'This is not a Bible Display notes file.' })
    expect((await ask.bringIn(join(folder, 'missing.txt'))).kind).toBe('error')
  })
})
```

- [ ] **Step 2:** `npm test -- tests/main/notesIpc.test.ts` — expect FAIL.

- [ ] **Step 3: Write the code**

`src/shared/ipc.ts`, after `getCommentary`:

```ts
  getNotes: 'notes:get',
  saveNote: 'notes:save',
  deleteNote: 'notes:delete',
  restoreNote: 'notes:restore',
  saveNotesFile: 'notes:save-file',
  bringInNotes: 'notes:bring-in',
  openNotesCopies: 'notes:open-copies',
```

`src/shared/api.ts`: add the methods above to `ControlApi` after `getCommentary`, importing `BringInResult` and `VerseNote` from `./notes` (`VerseSpan` from `./types` if not there yet).

Preload, after `getCommentary`:

```ts
    getNotes: () => ipcRenderer.invoke(IPC.getNotes),
    // Synchronous on purpose: small writes that must be finished before the window goes.
    saveNote: (id, span, text) => ipcRenderer.sendSync(IPC.saveNote, id, span, text),
    deleteNote: id => ipcRenderer.sendSync(IPC.deleteNote, id),
    restoreNote: note => ipcRenderer.sendSync(IPC.restoreNote, note),
    saveNotesFile: () => ipcRenderer.invoke(IPC.saveNotesFile),
    bringInNotes: () => ipcRenderer.invoke(IPC.bringInNotes),
    openNotesCopies: () => ipcRenderer.invoke(IPC.openNotesCopies),
```

`src/main/notesIpc.ts`:

```ts
import { dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { decodeTextFile } from '../shared/importList'
import { IPC } from '../shared/ipc'
import { checkSpan, cleanNoteText, NOTES_FILE_MAX_BYTES, notesFileText, readNotesText, type BringInResult, type VerseNote } from '../shared/notes'
import type { BibleIndex, SaveResult } from '../shared/types'
import { copyName, localDay, writeWhole } from './notesCopies'
import type { NotesDb } from './notesDb'

const isId = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1

/** What the window may ask about notes. Everything it sends is checked; a failure is an answer, not an exception. */
export function noteRequests(notes: NotesDb, index: BibleIndex) {
  const attempt = <T>(what: string, run: () => T, failed: T): T => {
    try {
      return run()
    } catch (e) {
      console.error(`Could not ${what} a note:`, e)
      return failed
    }
  }
  return {
    save(id: unknown, rawSpan: unknown, rawText: unknown): VerseNote | null {
      const span = checkSpan(rawSpan, index)
      const text = cleanNoteText(rawText)
      if (!span || text === null || !(id === null || isId(id))) return null
      return attempt<VerseNote | null>('save', () => notes.save(id, span, text), null)
    },
    remove(id: unknown): boolean {
      return isId(id) && attempt('delete', () => (notes.remove(id), true), false)
    },
    restore(raw: unknown): boolean {
      const n = (raw ?? {}) as Partial<VerseNote>
      const span = checkSpan(n.span, index)
      const text = cleanNoteText(n.text)
      const { id, createdAt, changedAt } = n
      if (!isId(id) || !span || text === null || typeof createdAt !== 'string' || typeof changedAt !== 'string') return false
      return attempt('restore', () => (notes.restore({ id, span, text, createdAt, changedAt }), true), false)
    },
    async bringIn(path: string): Promise<BringInResult> {
      try {
        if ((await stat(path)).size > NOTES_FILE_MAX_BYTES) return { kind: 'error', message: 'That file is too large to be a notes file.' }
        const file = readNotesText(decodeTextFile(await readFile(path)), index)
        if (!file) return { kind: 'error', message: 'This is not a Bible Display notes file.' }
        return { kind: 'ok', ...notes.bringIn(file.notes), unreadable: file.unreadable }
      } catch (e) {
        return { kind: 'error', message: `Could not bring in the notes: ${(e as Error).message}` }
      }
    },
  }
}

interface Deps {
  notes: NotesDb
  index: BibleIndex
  copiesDir: string
  getControl(): BrowserWindow | null
}

export function registerNotesIpc({ notes, index, copiesDir, getControl }: Deps): void {
  const ask = noteRequests(notes, index)
  const filters = [{ name: 'Notes', extensions: ['txt'] }]
  ipcMain.handle(IPC.getNotes, () => notes.list())
  ipcMain.on(IPC.saveNote, (e, id: unknown, span: unknown, text: unknown) => {
    e.returnValue = ask.save(id, span, text)
  })
  ipcMain.on(IPC.deleteNote, (e, id: unknown) => {
    e.returnValue = ask.remove(id)
  })
  ipcMain.on(IPC.restoreNote, (e, note: unknown) => {
    e.returnValue = ask.restore(note)
  })
  ipcMain.handle(IPC.saveNotesFile, async (): Promise<SaveResult> => {
    const options: Electron.SaveDialogOptions = { title: 'Save all notes', defaultPath: copyName(localDay(new Date())), filters }
    const parent = getControl()
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    try {
      writeWhole(pick.filePath, notesFileText(notes.list()))
      return { kind: 'saved', fileName: basename(pick.filePath) }
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    }
  })
  ipcMain.handle(IPC.bringInNotes, async (): Promise<BringInResult> => {
    const options: Electron.OpenDialogOptions = { title: 'Bring in notes', filters, properties: ['openFile'] }
    const parent = getControl()
    const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    return pick.canceled || pick.filePaths.length === 0 ? { kind: 'canceled' } : ask.bringIn(pick.filePaths[0])
  })
  ipcMain.handle(IPC.openNotesCopies, async () => {
    mkdirSync(copiesDir, { recursive: true })
    await shell.openPath(copiesDir)
  })
}
```

`src/main/index.ts`: import `registerNotesIpc`, `localDay`, `writeDailyCopy`, and `createIndex` from `../shared/bibleIndex`. Directly after the `registerIpc({ … })` call:

```ts
    const copiesDir = join(app.getPath('userData'), 'Notes copies')
    registerNotesIpc({ notes: user.notes, index: createIndex(bible.verseCounts()), copiesDir, getControl: () => control })
    try {
      writeDailyCopy(copiesDir, user.notes.list(), localDay(new Date()))
    } catch (e) {
      console.error("Could not make today's copy of the notes:", e)
    }
```

`tests/helpers/fakeControlApi.ts`: import `VerseNote`, `sortNotes`, `BringInResult`; beside `popoutClosedListeners` add `let notes: VerseNote[] = []` and `let lastNote = 0`; in `fake`:

```ts
    getNotes: vi.fn(async (): Promise<VerseNote[]> => [...notes]),
    saveNote: vi.fn((id: number | null, span: VerseNote['span'], text: string): VerseNote | null => {
      const note = { id: id ?? ++lastNote, span, text, createdAt: 'then', changedAt: 'now' }
      notes = sortNotes([...notes.filter(n => n.id !== note.id), note])
      return note
    }),
    deleteNote: vi.fn((id: number) => {
      notes = notes.filter(n => n.id !== id)
      return true
    }),
    restoreNote: vi.fn((note: VerseNote) => {
      notes = sortNotes([...notes, note])
      return true
    }),
    saveNotesFile: vi.fn(async () => ({ kind: 'canceled' as const })),
    bringInNotes: vi.fn(async (): Promise<BringInResult> => ({ kind: 'canceled' })),
    openNotesCopies: vi.fn(async () => {}),
```

- [ ] **Step 4:** Run the test — expect PASS. `npm run typecheck` — no errors.
- [ ] **Step 5:** Commit the seven files: `feat(notes): notes calls between the window and the main process`.

---

### Task 5: `useNotes` — the list and the note being written

**Files:** Create `src/renderer/src/control/useNotes.ts`; test `tests/renderer/useNotes.test.tsx`.

**Interfaces**
- Consumes: the `ControlApi` calls of Task 4.
- Produces:

```ts
export interface NoteDraft { key: number; id: number | null; span: VerseSpan; text: string; fresh: boolean; failed: boolean }
export interface Notes {
  status: 'loading' | 'ready' | 'error'
  list: VerseNote[]
  draft: NoteDraft | null
  deleted: VerseNote | null
  notice: string | null
  load(): void
  start(span: VerseSpan): void
  edit(note: VerseNote): void
  type(text: string): void
  narrow(span: VerseSpan): void
  save(): boolean
  finish(): boolean
  remove(id: number | null): void
  undo(): void
  dismiss(): void
  saveFile(): Promise<void>
  bringIn(): Promise<void>
}
export const SAVE_AFTER_MS = 500
```

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SAVE_AFTER_MS, useNotes } from '../../src/renderer/src/control/useNotes'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_20 = { ...V16, startVerse: 1, endVerse: 20 }
let hook: ReturnType<typeof renderHook<ReturnType<typeof useNotes>>>
async function open(overrides = {}) {
  const api = fakeControlApi(overrides)
  hook = renderHook(useNotes)
  await settle()
  return api
}
const texts = () => hook.current.list.map(n => n.text)
const write = (text: string, span = V16) => act(() => (hook.current.start(span), hook.current.type(text)))
afterEach(() => {
  vi.useRealTimers()
  hook.unmount()
})

describe('useNotes', () => {
  it('saves half a second after typing pauses, once, and keeps the box open', async () => {
    const api = await open()
    vi.useFakeTimers()
    write('a')
    act(() => void vi.advanceTimersByTime(SAVE_AFTER_MS - 1))
    act(() => hook.current.type('ab'))
    act(() => void vi.advanceTimersByTime(SAVE_AFTER_MS - 1))
    expect(api.saveNote).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(api.saveNote.mock.calls).toEqual([[null, V16, 'ab']])
    expect(hook.current.draft).toMatchObject({ id: 1, text: 'ab', fresh: true })
    act(() => hook.current.type('abc'))
    act(() => void hook.current.finish())
    expect(api.saveNote).toHaveBeenLastCalledWith(1, V16, 'abc')
    expect(hook.current.draft).toBeNull()
    expect(texts()).toEqual(['abc'])
  })
  it('saves as the window closes', async () => {
    const api = await open()
    write('typed just now')
    act(() => void window.dispatchEvent(new Event('beforeunload')))
    expect(api.saveNote).toHaveBeenCalledWith(null, V16, 'typed just now')
  })
  it('drops an empty new note, and does not save an unchanged one again', async () => {
    const api = await open()
    write('  ')
    act(() => void hook.current.finish())
    expect(hook.current.draft).toBeNull()
    expect(api.saveNote).not.toHaveBeenCalled()
    write('a')
    act(() => void hook.current.finish())
    act(() => hook.current.edit(hook.current.list[0]))
    act(() => void hook.current.finish())
    expect(api.saveNote).toHaveBeenCalledTimes(1)
  })
  it('counts an emptied note as deleted, and Undo brings back all it said', async () => {
    const api = await open()
    write('all of it')
    act(() => void hook.current.finish())
    act(() => hook.current.edit(hook.current.list[0]))
    act(() => (hook.current.type('al'), void hook.current.save()))
    act(() => (hook.current.type(''), void hook.current.finish()))
    expect(texts()).toEqual([])
    act(() => hook.current.undo())
    expect(texts()).toEqual(['all of it'])
    expect(api.restoreNote).toHaveBeenCalledTimes(1)
    expect(hook.current.deleted).toBeNull()
  })
  it('keeps the text when saving fails, and starts nothing over it', async () => {
    let works = false
    const api = await open()
    const real = api.saveNote.getMockImplementation()!
    api.saveNote.mockImplementation((...a) => (works ? real(...a) : null))
    write('precious')
    act(() => void hook.current.finish())
    act(() => hook.current.start(P1_20))
    expect(hook.current.draft).toMatchObject({ text: 'precious', span: V16, failed: true })
    works = true
    act(() => void hook.current.finish())
    expect(texts()).toEqual(['precious'])
    expect(hook.current.draft).toBeNull()
  })
  it('deletes a note being written, with Undo', async () => {
    await open()
    write('half a thought')
    act(() => hook.current.remove(null))
    expect([hook.current.draft, texts()]).toEqual([null, []])
    act(() => hook.current.undo())
    expect(texts()).toEqual(['half a thought'])
  })
  it('narrows a new note to one verse, also after it was saved', async () => {
    await open()
    write('x', P1_20)
    act(() => void hook.current.save())
    act(() => (hook.current.narrow(V16), void hook.current.finish()))
    expect(hook.current.list).toHaveLength(1)
    expect(hook.current.list[0].span).toEqual(V16)
  })
  it('saves what is being typed before writing or reading a file, and reloads', async () => {
    const api = await open({ bringInNotes: async () => ({ kind: 'ok', added: 2, already: 1, unreadable: [] }) })
    write('a')
    await settle(() => hook.current.saveFile())
    expect(api.saveNote.mock.invocationCallOrder[0]).toBeLessThan(api.saveNotesFile.mock.invocationCallOrder[0])
    await settle(() => hook.current.bringIn())
    expect(hook.current.notice).toBe('Added 2 notes. 1 was already here.')
    expect(api.getNotes).toHaveBeenCalledTimes(2)
  })
  it('says when the notes could not be read', async () => {
    let works = false
    await open({ getNotes: async () => (works ? [] : Promise.reject(new Error('no'))) })
    expect(hook.current.status).toBe('error')
    works = true
    await settle(() => hook.current.load())
    expect(hook.current.status).toBe('ready')
  })
})
```

- [ ] **Step 2:** `npm test -- tests/renderer/useNotes.test.tsx` — expect FAIL.

- [ ] **Step 3: Write `src/renderer/src/control/useNotes.ts`** (put the two interfaces above at the top, exported)

```ts
import { useEffect, useMemo, useRef, useState } from 'react'
import { broughtInText, sortNotes, type VerseNote } from '../../../shared/notes'
import type { VerseSpan } from '../../../shared/types'

export const SAVE_AFTER_MS = 500

type State = Pick<Notes, 'status' | 'list' | 'draft' | 'deleted' | 'notice'>
const EMPTY: State = { status: 'loading', list: [], draft: null, deleted: null, notice: null }
const api = () => window.bible.control

/** The study window's one list of notes and the note being written. */
export function useNotes(): Notes {
  const [state, setState] = useState(EMPTY)

  // The newest state is kept beside React's, so calls made before the next render build on each other.
  const actions = useMemo(() => {
    let now = EMPTY
    let timer: ReturnType<typeof setTimeout> | undefined
    let dirty = false
    let keys = 0
    /** An existing note as it was before it was changed: what Undo brings back if it is emptied. */
    let original: VerseNote | null = null
    const set = (patch: Partial<State>) => {
      now = { ...now, ...patch }
      setState(now)
    }

    const load = () => {
      void api()
        .getNotes()
        .then(
          list => set({ status: 'ready', list }),
          () => set({ status: 'error' }),
        )
    }

    /** False when it could not be saved; the box then keeps the text. */
    const save = (): boolean => {
      clearTimeout(timer)
      const d = now.draft
      if (!d || !dirty || d.text.trim() === '') return true
      const saved = api().saveNote(d.id, d.span, d.text)
      if (!saved) {
        set({ draft: { ...d, failed: true } })
        return false
      }
      dirty = false
      set({
        draft: { ...d, id: saved.id, failed: false },
        list: sortNotes([...now.list.filter(n => n.id !== d.id && n.id !== saved.id), saved]),
      })
      return true
    }
    const close = () => {
      clearTimeout(timer)
      dirty = false
      original = null
      set({ draft: null })
    }
    const drop = (note: VerseNote): boolean => {
      if (!api().deleteNote(note.id)) {
        set({ notice: 'Could not delete this note.' })
        return false
      }
      if (now.draft?.id === note.id) close()
      set({ list: now.list.filter(n => n.id !== note.id), deleted: note, notice: null })
      return true
    }
    const finish = (): boolean => {
      const d = now.draft
      if (!d) return true
      if (d.text.trim() === '') {
        const note = original ?? now.list.find(n => n.id === d.id)
        if (note) return drop(note)
        close()
        return true
      }
      if (!save()) return false
      close()
      return true
    }
    const change = (patch: Partial<NoteDraft>) => {
      if (!now.draft) return
      dirty = true
      set({ draft: { ...now.draft, ...patch } })
      clearTimeout(timer)
      timer = setTimeout(save, SAVE_AFTER_MS)
    }
    const begin = (d: Omit<NoteDraft, 'key' | 'failed'>, from: VerseNote | null) => {
      if (!finish()) return
      original = from
      set({ draft: { ...d, key: ++keys, failed: false }, notice: null })
    }

    return {
      load,
      save,
      finish,
      start: (span: VerseSpan) => begin({ id: null, span, text: '', fresh: true }, null),
      edit: (note: VerseNote) => begin({ id: note.id, span: note.span, text: note.text, fresh: false }, note),
      type: (text: string) => change({ text }),
      narrow: (span: VerseSpan) => change({ span }),
      /** Null: the new note being written. What was typed is saved first, so Undo has all of it. */
      remove: (id: number | null) => {
        const d = now.draft
        if (d && d.id === id) {
          if (d.text.trim() === '') return void finish()
          if (!save()) return
          id = now.draft?.id ?? null
        }
        const note = now.list.find(n => n.id === id)
        if (note) drop(note)
      },
      undo: () => {
        const note = now.deleted
        if (!note) return
        if (api().restoreNote(note)) set({ deleted: null, list: sortNotes([...now.list, note]) })
        else set({ notice: 'Could not bring back this note.' })
      },
      dismiss: () => set({ deleted: null, notice: null }),
      saveFile: async () => {
        if (!finish()) return
        const r = await api().saveNotesFile()
        if (r.kind === 'saved') set({ notice: `Saved ${r.fileName}.` })
        else if (r.kind === 'error') set({ notice: `Could not save the notes: ${r.message}` })
      },
      bringIn: async () => {
        if (!finish()) return
        const r = await api().bringInNotes()
        if (r.kind === 'canceled') return
        set({ notice: r.kind === 'ok' ? broughtInText(r) : r.message })
        if (r.kind === 'ok') load()
      },
    }
  }, [])

  const latest = useRef(actions)
  useEffect(() => {
    const { load, finish } = latest.current
    load()
    const closing = () => void finish()
    window.addEventListener('beforeunload', closing)
    return () => {
      window.removeEventListener('beforeunload', closing)
      finish()
    }
  }, [])

  return { ...state, ...actions }
}
```

- [ ] **Step 4:** Run the test — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit both files: `feat(notes): save notes while typing, with undo`.

---

### Task 6: The Notes section's content

**Files:** Create `src/renderer/src/control/NotesPanel.tsx`, `src/renderer/src/control/notes.css`; modify `src/renderer/src/control/VerseLink.tsx`; test `tests/renderer/NotesPanel.test.tsx`.

**Interfaces**
- Consumes: `Notes` (5), `findReferences` (2), `notesFor`, `searchNotes`, `verseSpan`, `NOTE_MAX` (1).
- Produces: `type NotesView = 'verse' | 'all'`; `NotesPanel({ verse, view, onView, notes, index, onAdd, onOpen })` where `onAdd(): void` starts a note on `verse` and `onOpen(passages: Passage[]): void` opens references.

- [ ] **Step 1: Write the failing test**

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotesPanel, type NotesView } from '../../src/renderer/src/control/NotesPanel'
import { useNotes, type Notes } from '../../src/renderer/src/control/useNotes'
import { createIndex } from '../../src/shared/bibleIndex'
import { COUNTS, fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_20 = { ...V16, startVerse: 1, endVerse: 20 }
const at16 = { bookId: 43, chapter: 3, verse: 16 }
let root: Root
let host: HTMLElement
let notes: Notes
const onOpen = vi.fn()
const onView = vi.fn()

async function open(o: { verse?: typeof at16 | null; view?: NotesView; api?: object } = {}) {
  const api = fakeControlApi(o.api)
  function Host() {
    notes = useNotes()
    const verse = o.verse === undefined ? at16 : o.verse
    return <NotesPanel verse={verse} view={o.view ?? 'verse'} onView={onView} notes={notes} index={createIndex(COUNTS)} onAdd={() => notes.start(P1_20)} onOpen={onOpen} />
  }
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await settle(() => root.render(<Host />))
  return api
}
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})
const text = () => host.textContent ?? ''
const box = () => host.querySelector('textarea')
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label)
const click = (el: Element | null | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const typeIn = (el: HTMLTextAreaElement | HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
const add = (t: string, span = V16) => act(() => (notes.start(span), notes.type(t), void notes.finish()))
const key = (k: string) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
  const seen = vi.fn()
  window.addEventListener('keydown', seen)
  act(() => void box()!.dispatchEvent(e))
  window.removeEventListener('keydown', seen)
  return seen.mock.calls.length > 0
}

describe('NotesPanel', () => {
  it('asks for a verse, then says there are none', async () => {
    await open({ verse: null })
    expect(text()).toContain('Click a verse to see its notes.')
    act(() => root.unmount())
    await open()
    expect(text()).toContain('No notes on John 3:16.')
  })
  it('writes a note on the passage, or only the verse', async () => {
    await open()
    click(button('Add note'))
    expect(document.activeElement).toBe(box())
    expect(host.querySelector('.notes__draft')!.textContent).toContain('John 3:1-20')
    typeIn(box()!, 'hello')
    click(button('Only John 3:16'))
    expect(button('Only John 3:16')).toBeUndefined()
    expect(key('Escape')).toBe(false)
    expect(box()).toBeNull()
    expect(host.querySelector('.notes__passage')!.textContent).toBe('John 3:16')
    expect(host.querySelector('.notes__text')!.textContent).toBe('hello')
  })
  it('keeps the page keys to itself and lets a click elsewhere finish', async () => {
    await open()
    click(button('Add note'))
    typeIn(box()!, 'x')
    expect([key('PageDown'), key('PageUp')]).toEqual([false, false])
    act(() => box()!.blur())
    expect(box()).toBeNull()
    expect(notes.list).toHaveLength(1)
  })
  it('changes a note when its text is clicked, and opens a reference without changing it', async () => {
    await open()
    add('see Romans 5:8 <b>now</b>')
    expect(host.querySelector('b')).toBeNull()
    click(host.querySelector('.notes__ref'))
    expect(onOpen).toHaveBeenCalledWith([expect.objectContaining({ bookId: 45, startChapter: 5, startVerse: 8 })])
    expect(box()).toBeNull()
    click(host.querySelector('.notes__text'))
    expect(box()!.value).toBe('see Romans 5:8 <b>now</b>')
  })
  it('deletes with Undo', async () => {
    await open()
    add('mine')
    click(button('Delete'))
    expect(text()).toContain('Note deleted')
    click(button('Undo'))
    expect(host.querySelector('.notes__text')!.textContent).toBe('mine')
  })
  it('says when a note could not be saved, and tries again', async () => {
    const api = await open()
    const real = api.saveNote.getMockImplementation()!
    api.saveNote.mockImplementation(() => null)
    add('precious')
    expect(text()).toContain('Could not save this note')
    expect(box()!.value).toBe('precious')
    api.saveNote.mockImplementation(real)
    click(button('Try again'))
    expect(text()).not.toContain('Could not save this note')
  })
  it('lists and searches all notes, and keeps the one being changed', async () => {
    await open({ view: 'all', verse: null })
    add('grace', { ...V16, bookId: 45 })
    add('love')
    expect(text()).toContain('2 notes')
    typeIn(host.querySelector('input')!, 'GRACE')
    expect(text()).toContain('1 of 2 notes')
    click(host.querySelector('.notes__text'))
    typeIn(box()!, 'changed')
    expect(box()).not.toBeNull()
    for (const label of ['Save all notes…', 'Bring in notes…', 'Automatic copies']) expect(button(label)).toBeDefined()
  })
})
```

- [ ] **Step 2:** `npm test -- tests/renderer/NotesPanel.test.tsx` — expect FAIL.

- [ ] **Step 3: Write the code**

`VerseLink.tsx`: links can now sit inside a clickable note, so a click or key belongs to the innermost one. Add `e.stopPropagation()` as the first line of `onClick`, and directly after `e.preventDefault()` in `onKeyDown`.

`NotesPanel.tsx`:

```tsx
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { findReferences } from '../../../shared/findReferences'
import { NOTE_MAX, notesFor, searchNotes, verseSpan, type VerseNote } from '../../../shared/notes'
import { plural, spanLabel } from '../../../shared/parser'
import type { Passage, VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex } from '../../../shared/types'
import type { NoteDraft, Notes } from './useNotes'
import { VerseLink } from './VerseLink'
import './notes.css'

export type NotesView = 'verse' | 'all'

interface Props {
  /** The verse the section follows, the same as Cross-references; null before one is chosen. */
  verse: VerseRef | null
  view: NotesView
  onView(view: NotesView): void
  notes: Notes
  index: BibleIndex | null
  /** Starts a note on the verse, or on the selected passage that has it. */
  onAdd(): void
  /** Opens a reference in a note, or a note's own passage. */
  onOpen(passages: Passage[]): void
}

/** A note's text with its references as links. Always text, never HTML. */
function withLinks(text: string, index: BibleIndex | null, onOpen: Props['onOpen']): ReactNode[] {
  const out: ReactNode[] = []
  let done = 0
  for (const r of index ? findReferences(text, index) : []) {
    out.push(
      text.slice(done, r.start),
      <VerseLink key={r.start} className="notes__ref" onOpen={() => onOpen(r.groups)}>
        {text.slice(r.start, r.end)}
      </VerseLink>,
    )
    done = r.end
  }
  return [...out, text.slice(done)]
}

/** Keeps the note's box focused, so pressing a button beside it does not finish the note first. */
const keepFocus = (e: { preventDefault(): void }) => e.preventDefault()

function NoteBox({ draft, verse, notes }: { draft: NoteDraft; verse: VerseRef | null; notes: Notes }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(notes)
  latest.current = notes
  useEffect(() => {
    const el = box.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
    // Folding the section, or moving it to or from its own window, takes the box away without a blur.
    return () => void latest.current.save()
  }, [])
  const label = spanLabel(draft.span)
  const only = verse ? spanLabel(verseSpan(verse)) : label
  return (
    <div className="notes__draft">
      <div className="notes__head">
        <strong>{label}</strong>
        {draft.fresh && verse && only !== label && (
          <button type="button" className="link-btn" onMouseDown={keepFocus} onClick={() => notes.narrow(verseSpan(verse))}>
            {`Only ${only}`}
          </button>
        )}
        <button type="button" className="link-btn notes__delete" onMouseDown={keepFocus} onClick={() => notes.remove(draft.id)}>
          Delete
        </button>
      </div>
      <textarea
        ref={box}
        className="notes__box"
        aria-label={`Note on ${label}`}
        maxLength={NOTE_MAX}
        value={draft.text}
        onChange={e => notes.type(e.target.value)}
        onBlur={e => {
          // Still the focused element: the whole window lost focus, perhaps to copy something from another program.
          if (e.target.ownerDocument.activeElement === e.target) notes.save()
          else notes.finish()
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            notes.finish()
          } else if (e.key === 'PageUp' || e.key === 'PageDown') e.stopPropagation()
        }}
      />
      {draft.failed && (
        <p className="notes__problem" role="alert">
          Could not save this note.{' '}
          <button type="button" className="link-btn" onMouseDown={keepFocus} onClick={() => notes.save()}>
            Try again
          </button>
        </p>
      )}
    </div>
  )
}

/** The study window's private notes: the ones on a verse, or all of them. */
export function NotesPanel({ verse, view, onView, notes, index, onAdd, onOpen }: Props) {
  const [query, setQuery] = useState('')
  const { draft, list } = notes
  const label = verse ? spanLabel(verseSpan(verse)) : ''
  const matches = view === 'all' ? searchNotes(list, query) : verse ? notesFor(list, verse) : []
  // A new note stays at the top while it is written; one being changed stays in its place, whatever the search says.
  const shown = list.filter(n => (n.id === draft?.id ? !draft.fresh : matches.includes(n)))
  const box = draft && <NoteBox key={draft.key} draft={draft} verse={verse} notes={notes} />

  const item = (n: VerseNote) => (
    <li key={n.id} className="notes__item">
      {n.id === draft?.id ? (
        box
      ) : (
        <>
          <div className="notes__head">
            <VerseLink className="notes__passage" onOpen={() => onOpen([{ ...n.span, whole: false }])}>
              {spanLabel(n.span)}
            </VerseLink>
            <button type="button" className="link-btn notes__delete" onClick={() => notes.remove(n.id)}>
              Delete
            </button>
          </div>
          <VerseLink className="notes__text" title="Click to change" onOpen={() => notes.edit(n)}>
            {withLinks(n.text, index, onOpen)}
          </VerseLink>
        </>
      )}
    </li>
  )

  let empty: string | null = null
  if (notes.status === 'loading') empty = 'Loading…'
  else if (notes.status === 'ready' && shown.length === 0 && !draft) {
    if (view === 'all') empty = list.length === 0 ? 'No notes yet.' : 'No notes match.'
    else empty = verse ? `No notes on ${label}.` : 'Click a verse to see its notes.'
  }

  return (
    <div className="notes" data-copy-all>
      <div className="notes__bar">
        <div className="btn-group" role="group" aria-label="Notes to show">
          {(['verse', 'all'] as const).map(v => (
            <button key={v} type="button" className={view === v ? 'btn btn--primary' : 'btn'} aria-pressed={view === v} onClick={() => onView(v)}>
              {v === 'verse' ? 'This verse' : 'All notes'}
            </button>
          ))}
        </div>
        {view === 'verse' && verse && (
          <button type="button" className="btn" onClick={onAdd}>
            Add note
          </button>
        )}
      </div>
      {view === 'verse' && verse && <h4 className="notes__title">Notes · {label}</h4>}
      {view === 'all' && (
        <div className="notes__bar">
          <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={e => setQuery(e.target.value)} />
          <span className="muted">
            {query.trim() ? `${matches.length} of ${plural(list.length, 'note')}` : plural(list.length, 'note')}
          </span>
        </div>
      )}
      {(notes.deleted || notes.notice) && (
        <p className="notes__notice" role="status">
          {notes.notice ?? 'Note deleted'}{' '}
          {notes.deleted && (
            <button type="button" className="link-btn" onClick={notes.undo}>
              Undo
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Dismiss" title="Dismiss" onClick={notes.dismiss}>
            ✕
          </button>
        </p>
      )}
      {notes.status === 'error' && (
        <p className="notes__problem" role="alert">
          Couldn&apos;t load your notes.{' '}
          <button type="button" className="link-btn" onClick={notes.load}>
            Retry
          </button>
        </p>
      )}
      {draft && !shown.some(n => n.id === draft.id) && box}
      {empty && <p className="muted">{empty}</p>}
      <ul className="notes__list">{shown.map(item)}</ul>
      {view === 'all' && (
        <div className="notes__files">
          <button type="button" className="btn" disabled={list.length === 0} onClick={() => void notes.saveFile()}>
            Save all notes…
          </button>
          <button type="button" className="btn" onClick={() => void notes.bringIn()}>
            Bring in notes…
          </button>
          <button type="button" className="btn" title="Open the folder with the copies the app makes each day" onClick={() => void window.bible.control.openNotesCopies()}>
            Automatic copies
          </button>
        </div>
      )}
    </div>
  )
}
```

`notes.css`:

```css
.notes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.notes__bar,
.notes__files {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.notes__bar input {
  flex: 1;
  min-width: 100px;
}
.notes__title {
  margin: 4px 0 0;
  font-size: 13px;
}
.notes__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.notes__item {
  margin-bottom: 10px;
}
.notes__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
}
.notes__passage {
  font-weight: 600;
  cursor: pointer;
  user-select: text;
}
.notes__delete {
  margin-left: auto;
}
.notes__text {
  padding: 3px 4px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  cursor: text;
  user-select: text;
}
.notes__text:hover,
.notes__text:focus-visible {
  background: var(--hover);
}
.notes__ref {
  display: inline;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
}
.notes__box {
  box-sizing: border-box;
  width: 100%;
  min-height: 90px;
  field-sizing: content;
  max-height: 50vh;
  padding: 3px 4px;
  font: inherit;
  line-height: 1.45;
  resize: vertical;
}
.notes__problem {
  margin: 0;
  color: var(--error);
}
.notes__notice {
  margin: 0;
}
/* Controls are left out when the section is copied. */
.notes__bar,
.notes__files,
.notes__delete,
.notes__notice {
  user-select: none;
}
```

- [ ] **Step 4:** Run the test plus `CrossRefsPanel` and `WordStudy` (they share `VerseLink`) — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit the four files: `feat(notes): the Notes section`.

---

### Task 7: ✎ in the text and "Add note…"

**Files:** Modify `src/renderer/src/control/ReadingView.tsx`, `ReadingPane.tsx`, `PreviewMenu.tsx`, `reading.css`; test `tests/renderer/ReadingView.test.tsx`, `tests/renderer/PreviewMenu.test.tsx`.

**Interfaces — Produces:** on `ReadingView` and `ReadingPane`: `notes?: ReadonlyMap<string, number>`, `onNote?(verse: VerseRef): void`; on `ReadingPane`: `onAddNote?(verse: VerseRef): void`; on `PreviewMenu`: `onAddNote?: (() => void) | null`.

- [ ] **Step 1: Write the failing tests**

Append to `ReadingView.test.tsx` (it renders by hand because the file's `render` helper has no notes option):

```tsx
describe('note marks', () => {
  it('marks the verse where a note starts, with or without numbers, and adds nothing to the text', () => {
    const onNote = vi.fn()
    for (const numbers of [true, false]) {
      host = document.createElement('div')
      document.body.replaceChildren(host)
      root = createRoot(host)
      act(() =>
        root!.render(
          <ReadingView groups={[group(verse(3, 16), verse(3, 17))]} text={{ ...DEFAULT_STUDY_PREFS.text, numbers }} theme="light" marked={[]}
            headings={false} onVerseNumber={onNumber} notes={new Map([['43.3.16', 2]])} onNote={onNote} />,
        ),
      )
      const marks = host.querySelectorAll<HTMLButtonElement>('.reading__note')
      expect(marks).toHaveLength(1)
      expect([marks[0].title, marks[0].textContent]).toEqual(['2 notes', ''])
      act(() => marks[0].click())
      expect(onNote).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
      act(() => root!.unmount())
    }
    root = null
    expect(onNumber).not.toHaveBeenCalled()
  })
})
```

Append to `PreviewMenu.test.tsx`:

```tsx
describe('Add note…', () => {
  it('is there for a verse, also when nothing is selected, and not otherwise', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} onAddNote={noop} />)
    expect(out).toMatch(/<button(?![^>]*disabled)[^>]*>Add note…</)
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} />)).not.toContain('Add note')
  })
})
```

- [ ] **Step 2:** Run both files — expect the new tests to FAIL.

- [ ] **Step 3: Write the code**

`ReadingView`: add the two props to `Props` (doc: `/** How many notes start at a verse, by "43.3.16"; each such verse gets a ✎. */`), take `notes, onNote` in the parameters, import `plural` from `../../../shared/parser`, and after the `{text.numbers && ( … )}` block:

```tsx
                  {notes?.has(verseKey) && (
                    <button
                      type="button"
                      className="reading__note"
                      title={plural(notes.get(verseKey)!, 'note')}
                      aria-label={`${plural(notes.get(verseKey)!, 'note')} on verse ${v.verse}`}
                      onClick={() => onNote?.(refOf(v))}
                    />
                  )}
```

`reading.css` — the sign is drawn by the style sheet, so it is never part of copied or highlighted text:

```css
.reading__note {
  margin-right: 0.3em;
  padding: 0 0.1em;
  border: none;
  background: none;
  color: var(--accent);
  font: 0.75em/1 'Segoe UI Symbol', sans-serif;
  vertical-align: super;
  cursor: pointer;
  user-select: none;
}

.reading__note::before {
  content: '✎';
}
```

`ReadingPane`: add the three props to `Props`; pass `notes={props.notes}` and `onNote={props.onNote}` to `ReadingView`; pass to `PreviewMenu`:

```tsx
          onAddNote={menu.verse && props.onAddNote ? () => props.onAddNote!(menu.verse!) : null}
```

and change `const MENU_HEIGHT = 270` to `310`.

`PreviewMenu`: add `onAddNote` to `Props` and the parameters; just before `{item('Save verse list…', …)}`:

```tsx
      {onAddNote && (
        <>
          {item('Add note…', onAddNote, { enabled: true })}
          <div className="context-menu__sep" role="separator" />
        </>
      )}
```

- [ ] **Step 4:** Run `ReadingView`, `ReadingPane`, `PreviewMenu` tests — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(notes): mark verses with notes, and Add note in the right-click menu`.

---

### Task 8: The section in the study window

**Files:** Modify `src/shared/panels.ts`, `src/shared/popouts.ts`, `src/main/userDb.ts` (`PANEL_KEYS`), `src/renderer/src/control/ControlScreen.tsx`, `tests/shared/popouts.test.ts`; create `tests/renderer/NotesStudy.test.tsx`, `tests/shared/notesPrivacy.test.ts`.

**Interfaces — Consumes:** `useNotes`, `NotesPanel`, `NotesView`, `passageFor`, `covers`, `noteCounts`, the Task 7 props.

- [ ] **Step 1: Write the failing tests**

In `tests/shared/popouts.test.ts` put `'notes'` between `'crossrefs'` and `'commentary'` in the expected list.

`tests/shared/notesPrivacy.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '../../src')
const USES_NOTES = /shared\/notes'|\.\/notes'|VerseNote|useNotes|\.notes\.list/

/** Notes are private: only these files may know about them. A new name here needs a reason. */
const ALLOWED = [
  'main/index.ts', 'main/notesCopies.ts', 'main/notesDb.ts', 'main/notesIpc.ts',
  'renderer/src/control/ControlScreen.tsx', 'renderer/src/control/NotesPanel.tsx', 'renderer/src/control/useNotes.ts', 'shared/api.ts',
]

describe('privacy', () => {
  it('keeps notes out of the display, the preview, prints and exports', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f))
    const using = files.filter(f => USES_NOTES.test(readFileSync(join(SRC, f), 'utf8'))).map(f => f.replaceAll('\\', '/'))
    expect(using.sort()).toEqual([...ALLOWED].sort())
  })
})
```

`tests/renderer/NotesStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VerseNote } from '../../src/shared/notes'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const saved = (text: string): VerseNote => ({ id: 7, span: V16, text, createdAt: '', changedAt: '' })
const section = () => find('section[aria-label="Notes"]')!
const box = () => section().querySelector('textarea')
const number = (v: number) => find(`.reading [data-number="43.3.${v}"]`)
const typeNote = (value: string) =>
  settle(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box(), value)
    box()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
const addNoteOn = async (v: number) => {
  await settle(() => find(`[data-verse-key="43.3.${v}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
  await click(all('[role="menuitem"]').find(b => b.textContent === 'Add note…'))
}

describe('notes in the study window', () => {
  it('right-click opens the folded section with the box ready, on the selected passage', async () => {
    const api = await openStudyWindow()
    await show('jn 3:14-18')
    expect(section().querySelector('.section__body')).toBeNull()
    await addNoteOn(16)
    expect(document.activeElement).toBe(box())
    expect(section().textContent).toContain('John 3:14-18')
    await typeNote('mine')
    await press('Escape', {}, box()!)
    expect(api.saveNote).toHaveBeenLastCalledWith(null, { ...V16, startVerse: 14, endVerse: 18 }, 'mine')
    // Esc finished the note and did nothing else.
    expect(passages()).toEqual(['John 3:14-18'])
    expect(all('.reading__note')).toHaveLength(1)
  })
  it('uses the verse alone when it is not in the selection', async () => {
    await openStudyWindow()
    await show('jn 3:14')
    await addNoteOn(20)
    expect(section().textContent).toContain('John 3:20')
  })
  it('saves at once when another verse is clicked, or the section folds', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await addNoteOn(16)
    await typeNote('one')
    await click(number(20))
    expect(api.saveNote).toHaveBeenLastCalledWith(null, V16, 'one')
    expect(box()).toBeNull()
    await addNoteOn(20)
    await typeNote('two')
    await click(section().querySelector<HTMLElement>('.section__head button'))
    expect(api.saveNote).toHaveBeenLastCalledWith(null, { ...V16, startVerse: 20, endVerse: 20 }, 'two')
  })
  it('✎ shows the note and leaves the selection alone', async () => {
    await openStudyWindow({ getNotes: async () => [saved('see Romans 5:8')] })
    await show('jn 3:14')
    await click(find('.reading__note'))
    expect(section().textContent).toContain('see Romans 5:8')
    expect(passages()).toEqual(['John 3:14'])
  })
  it.each([['show', ['Romans 5:8']], ['add', ['John 3:14', 'Romans 5:8']]] as const)('a reference follows the setting: %s', async (crossRef, expected) => {
    await openStudyWindow({
      getNotes: async () => [saved('see Romans 5:8')],
      getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, crossRef } }),
    })
    await show('jn 3:14')
    await click(find('.reading__note'))
    await click(find('.notes__ref'))
    expect(passages()).toEqual(expected)
    expect(section().textContent).toContain('Notes · John 3:16')
  })
  it('never gives the display a note', async () => {
    const api = await openStudyWindow({ getNotes: async () => [saved('SECRET')] })
    await show('jn 3:16')
    await click(button('Present ▶'))
    await settle()
    expect(api.present).toHaveBeenCalled()
    expect(JSON.stringify(api.present.mock.calls)).not.toContain('SECRET')
  })
})
```

- [ ] **Step 2:** Run the three files — expect FAIL.

- [ ] **Step 3: Write the code**

`panels.ts`: add `'notes'` after `'crossrefs'` in `PANEL_NAMES`; `FOLDED_AT_FIRST = ['lists', 'notes']` (the Study column is already full; the ✎ and Add note… open it).
`popouts.ts`: add `'notes'` after `'crossrefs'` in `POPOUT_PANELS`; `notes: 'Notes'` in the titles; `notes: { width: 440, height: 600 }` in the sizes.
`userDb.ts` `PANEL_KEYS`: `notes: 'notesSectionCollapsed',`.

`ControlScreen.tsx`: import `NotesPanel, type NotesView`, `useNotes`, and `covers, noteCounts, passageFor` from `../../../shared/notes` (and `Passage`, `useMemo` if not imported). After the `commentary` line:

```ts
  const notes = useNotes()
  const [notesView, setNotesView] = useState<NotesView>('verse')
  const noteMarks = useMemo(() => noteCounts(notes.list), [notes.list])
  // Moving to a verse outside the note being written finishes it.
  useEffect(() => {
    if (notes.draft && crossRefVerse && !covers(notes.draft.span, crossRefVerse)) notes.finish()
  }, [crossRefVerse])
```

After `goToPassage`:

```ts
  /** Follows a verse in the Notes section, opening the section wherever it is. */
  const showNotes = (verse: VerseRef) => {
    setCrossRefVerse(verse)
    setNotesView('verse')
    if (popouts.out.notes) popouts.show('notes')
    else {
      fold('study', false)
      fold('notes', false)
    }
  }
  const addNote = (verse: VerseRef) => {
    showNotes(verse)
    notes.start(passageFor(selection.passages, verse))
  }
  // References in a note open as cross-references do; the notes stay on their verse.
  const openFromNote = (refs: Passage[]) => {
    if (prefs.clicks.crossRef === 'show') {
      const text = toReferenceText(refs)
      resetListSel()
      setInput(text)
      void show(text, false, false)
      return
    }
    setWords([])
    let text = ''
    for (const r of refs) text = selection.add(r)
    picked(text)
    openAt(refs[0])
  }
```

In `sectionBody`, before `commentary`:

```tsx
    notes: (
      <NotesPanel
        verse={crossRefVerse}
        view={notesView}
        onView={setNotesView}
        notes={notes}
        index={index}
        onAdd={() => crossRefVerse && addNote(crossRefVerse)}
        onOpen={openFromNote}
      />
    ),
```

On `ReadingPane`: `notes={noteMarks}`, `onNote={showNotes}`, `onAddNote={addNote}`.

Between the Cross-references and Commentary sections:

```tsx
            <Section title="Notes" folded={folded.notes} onFold={f => fold('notes', f)} popout={popout('notes')}>
              {sectionBody.notes}
            </Section>
```

- [ ] **Step 4:** Run the whole suite, `npm test`, beside `npm run typecheck`. Expect all PASS. A failure in a test that counts sections or folded panels means its expected list needs `notes`; any other failure is a real one.
- [ ] **Step 5:** Commit: `feat(notes): Notes in the Study column and in its own window`.

---

### Task 9: The real app

**Files:** Create `e2e/notes.spec.ts`.

- [ ] **Step 1: Write the test**

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Notes on verses, driving the real app built by `npm run e2e`, with a fresh user-data folder. */

const ROOT = resolve(__dirname, '..')
const SECRET = 'My private thought, see Romans 5:8'
let app: ElectronApplication
let page: Page
let work: string

async function start() {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3:16')
  await page.keyboard.press('Enter')
  await expect(page.locator('.reading [data-number="43.3.16"]')).toBeVisible()
}
const notes = (p: Page = page) => p.locator(p === page ? 'section[aria-label="Notes"]' : '.popout')
const verse16 = () => page.locator('[data-verse-key="43.3.16"]')
const mark = () => page.locator('.reading__note')
/** Answers the next save and open dialogs with this file. */
const answer = (path: string) =>
  app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, path)

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await start()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a note typed just before the app closes is there next time', async () => {
  await verse16().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add note…' }).click()
  await expect(notes().locator('textarea')).toBeFocused()
  await page.keyboard.type(SECRET)
  const closed = app.waitForEvent('close')
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) w.close()
  })
  await closed
  await start()
  await mark().click()
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
  await page.screenshot({ path: test.info().outputPath('note.png') })
})

test('the app made a copy when it started', () => {
  const dir = join(work, 'user-data', 'Notes copies')
  const files = readdirSync(dir)
  expect(files).toHaveLength(1)
  expect(readFileSync(join(dir, files[0]), 'utf8')).toContain(`John 3:16\n> ${SECRET}`)
})

test('n, p, b and the page keys stay in the note', async () => {
  await notes().locator('.notes__text').click()
  await page.keyboard.type(' npb')
  await page.keyboard.press('PageUp')
  await expect(notes().locator('textarea')).toHaveValue(`${SECRET} npb`)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace')
  await notes().locator('textarea').fill(SECRET)
  await page.keyboard.press('Escape')
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
})

test('no trace on the display, in the preview, in copied verses or in saved text', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await opened
  await expect(display.getByText('For God so loved the world').first()).toBeVisible()
  const preview = page.locator('section[aria-label="Display"]')
  for (const shown of [display.locator('body'), preview]) {
    await expect(shown).not.toContainText('private thought')
    await expect(shown.locator('.reading__note')).toHaveCount(0)
  }
  const file = join(work, 'verses.txt')
  await answer(file)
  await verse16().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Save verse text…' }).click()
  await expect.poll(() => { try { return readFileSync(file, 'utf8') } catch { return '' } }).toContain('For God so loved')
  expect(readFileSync(file, 'utf8')).not.toMatch(/private thought|✎/)
  const chosen = await page.locator('.reading').evaluate(el => {
    getSelection()!.selectAllChildren(el)
    return getSelection()!.toString()
  })
  expect(chosen).toContain('For God so loved')
  expect(chosen).not.toContain('✎')
  await page.evaluate(() => getSelection()!.removeAllRanges())
})

test('save, delete, and bring back from the file', async () => {
  const file = join(work, 'backup.txt')
  await answer(file)
  await notes().getByRole('button', { name: 'All notes' }).click()
  await notes().getByRole('button', { name: 'Save all notes…' }).click()
  await expect(notes()).toContainText('Saved backup.txt.')
  await notes().getByRole('button', { name: 'Delete' }).click()
  await expect(notes()).toContainText('No notes yet.')
  await expect(mark()).toHaveCount(0)
  await notes().getByRole('button', { name: 'Bring in notes…' }).click()
  await expect(notes()).toContainText('Added 1 note.')
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
  await notes().getByRole('button', { name: 'Bring in notes…' }).click()
  await expect(notes()).toContainText('Added 0 notes. 1 was already here.')
})

test('works in its own window, and a reference opens', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Notes' }).click()
  const win = await opened
  await notes(win).locator('.notes__ref').click()
  await expect(page.locator('h2.reading-pane__title')).toHaveText('Romans 5')
  await notes(win).locator('.notes__text').click({ position: { x: 6, y: 6 } })
  await win.locator('textarea').fill('Changed in its own window')
  await win.screenshot({ path: test.info().outputPath('own-window.png') })
  await win.close()
  await expect(notes()).toContainText('Changed in its own window')
})
```

- [ ] **Step 2:** `npx electron-vite build && npx playwright test e2e/notes.spec.ts --reporter=line`. Expected: 6 passed. The features exist by now, so a failure is a bug to track down (superpowers:systematic-debugging), not a step to skip. In the last test the draft may come back into the column still open as a text box; if so, check the box's value instead — either is correct, losing the text is not.
- [ ] **Step 3: Prove two tests can fail.** Comment out the `beforeunload` listener in `useNotes.ts`, rebuild: the first test must FAIL. Put it back. Render `<span>✎</span>` as the ✎ button's text: the fourth test must FAIL. Put it back, rebuild, and see all 6 pass.
- [ ] **Step 4:** Look at both screenshots: the ✎ sits beside 16, the note's text is readable without scrolling the section, nothing overlaps.
- [ ] **Step 5:** Commit `e2e/notes.spec.ts`: `test(notes): notes in the real app`.

---

### Task 10: Help, README, release notes, full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `README.md`, `src/shared/releaseNotes.ts`; test `tests/renderer/HelpPanel.test.tsx`.

- [ ] **Step 1: Write the failing test.** In `HelpPanel.test.tsx`, using the way that file already renders the panel, assert that its text contains `Notes on verses` and `USB stick or OneDrive`. Run it — expect FAIL.

- [ ] **Step 2: Write the help**, before `<h3>Commentary</h3>`:

```tsx
        <h3>Notes on verses</h3>
        <p>
          The <strong>Notes</strong> section keeps your own notes on a verse or a passage. Right-click a verse and choose{' '}
          <strong>Add note…</strong>, or click a verse and then <strong>Add note</strong>. If the verse is in a passage you have
          selected, the note is on the whole passage; <strong>Only</strong> beside it narrows it to the verse. A small ✎ marks
          the verse where a note starts: click it to see the note.
        </p>
        <ul>
          <li>Notes save by themselves. Click a note to change it; Esc or a click elsewhere finishes.</li>
          <li><strong>Delete</strong> removes a note, and <strong>Undo</strong> brings it back.</li>
          <li>
            A reference in a note, such as Romans 5:8 or Romans 8, is a link. It opens the way <strong>Settings</strong> says a
            cross-reference does.
          </li>
          <li><strong>All notes</strong> lists every note in Bible order, with a search box.</li>
          <li>Your notes are private: they are never on the display, or in anything you print or export.</li>
        </ul>
        <p>
          <strong>Keep a copy.</strong> Under <strong>All notes</strong>, <strong>Save all notes…</strong> writes them to a text
          file, and <strong>Bring in notes…</strong> adds the ones you do not have from such a file; it never changes or deletes a
          note. The app also makes a copy each day you use it and keeps the last 10 (<strong>Automatic copies</strong>), but those
          are on this computer, so save a copy to a USB stick or OneDrive too.
        </p>
```

In the pop-out and copying paragraphs that list the sections (lines about 112, 246 and 255), add Notes to the list. Check there is no U+2192 or other sign the file avoids; `✎` and `…` are fine.

- [ ] **Step 3: README.** After the Cross-references item:

```markdown
- **Notes**: your own private notes on a verse or a passage, marked **✎** in the text. Right-click a verse → **Add note…**. They save as you type, references in them are links, and **All notes** lists and searches them. **Save all notes…** and **Bring in notes…** back them up to a text file; the app also keeps 10 daily copies in `%APPDATA%\BibleDisplay\Notes copies`. Notes never go to the display or into prints and exports.
```

Add Notes to the section lists in the Study, Pop-out windows and Copy and paste items.

- [ ] **Step 4: Release notes.** At the top of `RELEASE_NOTES` (set `date` to the day the installer is built):

```ts
  {
    version: '0.1.33',
    date: '2026-12-26',
    changes: [
      'Notes on verses: write your own private notes on a verse or a passage. A ✎ marks verses that have one, and references in a note are links.',
      'All your notes can be listed, searched, saved to a file and brought back. The app also keeps a copy for each of the last 10 days you used it.',
    ],
  },
```

- [ ] **Step 5: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Expected: everything passes. If a `lessons` step fails on a mouse or scroll action, run `lessons` alone before suspecting the change.
- [ ] **Step 6:** Commit: `docs(notes): help, README and release notes for notes on verses`.
- [ ] **Step 7:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
