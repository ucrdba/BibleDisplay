# Lesson Playlists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Imported list with lessons: plain-text files of passages and maps with private notes, built in the app or written by a chatbot, and stepped through in class with one key or a clicker.

**Architecture:** Pure shared modules read and write the lesson format (`src/shared/lesson.ts`), edit a lesson (`src/shared/lessonEdit.ts`), check its steps against the Bible index and the maps catalog (`src/shared/lessonCheck.ts`) and build the chatbot prompt (`src/shared/aiPrompt.ts`). The main process keeps the open lesson in the user database, reads and writes lesson files, and reads and writes the clipboard. In the study window, a `useLesson` hook holds the lesson and the current step, a `useLessonFiles` hook runs New / Open / Save / Paste / Copy AI prompt, `LessonList` replaces `ImportedList`, and `ControlScreen` wires steps to the existing open-and-send paths.

**Tech Stack:** Electron 44, electron-vite, React 19, TypeScript, better-sqlite3, Vitest (jsdom for renderer tests).

**Spec:** `docs/superpowers/specs/2026-12-16-lesson-playlists-design.md`

## Global Constraints

- Code style: no semicolons, single quotes, 2-space indent, about 130 columns. Keep each file's existing line endings (most source files are CRLF; check with `file <path>` before a multi-line edit).
- Tests: `npx vitest run <files>`; full suite `npm test`; typecheck `npm run typecheck`. Both must pass at the end of every task.
- Branch: `feature/lessons`. Commit at the end of each task; end every commit message with `Co-Authored-By: <your model> <noreply@anthropic.com>`.
- The lesson file is UTF-8 plain text, saved with the `.txt` extension. Lines end with `\r\n` when the app writes them.
- Size limit 1 MB (`IMPORT_MAX_BYTES`), step limit `IMPORT_LIMIT` (500), both from `src/shared/importList.ts`; decoding with `decodeTextFile`.
- Exact user-visible strings (copy verbatim): `Untitled lesson`; `Imported list`; `Map not found: "<name>"`; `The clipboard has no text to paste.`; `Save changes to "<title>"?` with buttons `Save`, `Don't save`, `Cancel`; `Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.`; `No lesson open. Click New, Open… or Paste lesson, or use Add to lesson while you read.`; strip text `Step 3 of 8`, and `End of lesson` at the last step; Settings label `Page Down / Page Up step through a lesson while presenting`; buttons `New`, `Open…`, `Save`, `Save As…`, `Copy AI prompt`, `Paste lesson`, `Add to lesson`; menu items `Add note`, `Edit note`, `Delete`.
- Going to a step never adds it to the Recent list.
- The renderer never names a file path to write to that main did not get from a dialog or from the kept lesson (main keeps a set of allowed paths).
- Do not run the app, `npm run dist` or any download. Do not stop processes you did not start.

---

## File map

Create:
- `src/shared/lesson.ts` — types, `parseLesson`, `formatLesson`, `extractLessonText`, `titleFromPath`, `normalizeKeptLesson`, result types.
- `src/shared/lessonEdit.ts` — pure edits: `emptyLesson`, `addStep`, `removeSteps`, `moveStep`, `setNote`, `nextStep`.
- `src/shared/lessonCheck.ts` — `findMap`, `stepProblem`, `stepLabel`, `withCatalogTitles`.
- `src/shared/aiPrompt.ts` — `lessonPrompt`.
- `src/main/lessonFiles.ts` — `readLessonFile`, `writeLessonFile`, `safeFileName`.
- `src/renderer/src/control/useLesson.ts` — the lesson state hook.
- `src/renderer/src/control/useLessonFiles.ts` — New / Open / Save / Save As / Paste / Copy AI prompt, and the save-changes question.
- `src/renderer/src/control/LessonList.tsx` — the Lesson tab.
- `src/renderer/src/control/LessonNoteStrip.tsx` — the note strip.
- Tests: `tests/shared/lesson.test.ts`, `tests/shared/lessonEdit.test.ts`, `tests/shared/lessonCheck.test.ts`, `tests/shared/aiPrompt.test.ts`, `tests/main/lessonFiles.test.ts`, `tests/main/userDbLesson.test.ts`, `tests/renderer/useLesson.test.tsx`, `tests/renderer/useLessonFiles.test.tsx`, `tests/renderer/LessonList.test.tsx`, `tests/renderer/LessonStudy.test.tsx`.

Modify: `src/main/userDb.ts`, `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/shared/types.ts`, `src/preload/index.ts`, `src/shared/importList.ts`, `src/shared/studyPrefs.ts`, `src/renderer/src/control/{ControlScreen,ListTabs,ReadingPane,PreviewMenu,SettingsDialog,HelpPanel,useMapTab,keys}.ts(x)`, `src/renderer/src/control/control.css`, `README.md`, `tests/helpers/fakeControlApi.ts`, and the tests named in each task.

Delete: `src/renderer/src/control/ImportedList.tsx`, `tests/renderer/ImportedList.test.tsx`, `tests/main/userDbImported.test.ts`.

---

### Task 1: The lesson file format

**Files:**
- Create: `src/shared/lesson.ts`
- Test: `tests/shared/lesson.test.ts`

**Interfaces:**
- Consumes: `MapView` (`src/shared/maps.ts`), `normalizeMapView` (`src/shared/mapView.ts`), `IMPORT_LIMIT` (`src/shared/importList.ts`).
- Produces:
  ```ts
  export type LessonStep =
    | { kind: 'passage'; text: string; note: string }
    | { kind: 'map'; name: string; view: MapView | null; note: string }
  export interface Lesson { title: string; opening: string; steps: LessonStep[] }
  export interface KeptLesson { lesson: Lesson; path: string | null; dirty: boolean }
  export type LessonFileResult = { kind: 'ok'; path: string; text: string } | { kind: 'canceled' } | { kind: 'error'; message: string }
  export type SaveLessonResult = { kind: 'saved'; path: string } | { kind: 'canceled' } | { kind: 'error'; message: string }
  export const UNTITLED = 'Untitled lesson'
  export function parseLesson(text: string, fallbackTitle?: string): Lesson
  export function formatLesson(lesson: Lesson): string
  export function extractLessonText(text: string): string
  export function titleFromPath(path: string): string
  export function normalizeKeptLesson(raw: unknown): KeptLesson | null
  ```

- [ ] **Step 1: Write the failing tests**

`tests/shared/lesson.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { IMPORT_LIMIT } from '../../src/shared/importList'
import {
  extractLessonText,
  formatLesson,
  normalizeKeptLesson,
  parseLesson,
  titleFromPath,
  UNTITLED,
  type Lesson,
} from '../../src/shared/lesson'

const EXAMPLE = [
  'Lesson: The Exodus',
  'ex 14:21-31',
  '> Ask who remembers how the sea was parted.',
  'map: The Exodus and Conquest of Canaan @ 0.42 0.31 0.2 0.15',
  '> Trace the route from Goshen to Sinai.',
  '> Then point to Sinai.',
  'ex 15:1-2',
  '',
  '# A comment.',
].join('\n')

describe('parseLesson', () => {
  it('reads the example', () => {
    expect(parseLesson(EXAMPLE)).toEqual({
      title: 'The Exodus',
      opening: '',
      steps: [
        { kind: 'passage', text: 'ex 14:21-31', note: 'Ask who remembers how the sea was parted.' },
        {
          kind: 'map',
          name: 'The Exodus and Conquest of Canaan',
          view: { cx: 0.42, cy: 0.31, w: 0.2, h: 0.15 },
          note: 'Trace the route from Goshen to Sinai.\nThen point to Sinai.',
        },
        { kind: 'passage', text: 'ex 15:1-2', note: '' },
      ],
    })
  })

  it('reads an old verse list: every line is a passage step', () => {
    const lesson = parseLesson('jn 3:16\r\n\r\n  ps 23  \r\nluke 1:18..', 'Sermon')
    expect(lesson.title).toBe('Sermon')
    expect(lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['jn 3:16', 'ps 23', 'luke 1:18..'])
  })

  it('uses the fallback title, or Untitled lesson, when there is no Lesson: line', () => {
    expect(parseLesson('jn 3:16', 'My file').title).toBe('My file')
    expect(parseLesson('jn 3:16').title).toBe(UNTITLED)
    expect(parseLesson('lesson:   \njn 3:16', 'My file').title).toBe('My file')
  })

  it('takes Lesson: only as the first line that is not blank or a comment', () => {
    const lesson = parseLesson('# notes\n\nLESSON: Ruth\njn 3:16\nLesson: Not a title')
    expect(lesson.title).toBe('Ruth')
    expect(lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['jn 3:16', 'Lesson: Not a title'])
  })

  it('keeps notes before the first step as the opening note', () => {
    const lesson = parseLesson('Lesson: Ruth\n> Bring the map handout.\n>\n> 30 minutes.\nruth 1:16')
    expect(lesson.opening).toBe('Bring the map handout.\n\n30 minutes.')
    expect(lesson.steps[0].note).toBe('')
  })

  it('removes one space after > and keeps the rest', () => {
    expect(parseLesson('jn 3:16\n>   indented\n>no space').steps[0].note).toBe('  indented\nno space')
  })

  it('reads map lines in any case, with or without a view', () => {
    const steps = parseLesson('MAP: Paul\nmap:   The Holy Land (relief)  ').steps
    expect(steps).toEqual([
      { kind: 'map', name: 'Paul', view: null, note: '' },
      { kind: 'map', name: 'The Holy Land (relief)', view: null, note: '' },
    ])
  })

  it('shows the whole map when the view numbers are not valid', () => {
    expect(parseLesson('map: Paul @ 0.5 x 0.2 0.2').steps[0]).toEqual({ kind: 'map', name: 'Paul', view: null, note: '' })
    expect(parseLesson('map: Paul @ 2 0.5 0.2 0.2').steps[0]).toEqual({ kind: 'map', name: 'Paul', view: null, note: '' })
  })

  it('ignores a byte-order mark and any line ending', () => {
    const lesson = parseLesson('\uFEFFLesson: A\rjn 3:16\r\nps 23\n')
    expect(lesson.title).toBe('A')
    expect(lesson.steps).toHaveLength(2)
  })

  it('stops at the step limit, dropping the notes of steps past it', () => {
    const lines = Array.from({ length: IMPORT_LIMIT + 5 }, (_, i) => `ps ${(i % 150) + 1}\n> note ${i}`)
    const lesson = parseLesson(lines.join('\n'))
    expect(lesson.steps).toHaveLength(IMPORT_LIMIT)
    expect(lesson.steps[IMPORT_LIMIT - 1].note).toBe(`note ${IMPORT_LIMIT - 1}`)
  })
})

describe('formatLesson', () => {
  const lesson: Lesson = {
    title: 'The Exodus',
    opening: 'Bring the handout.\n\nThirty minutes.',
    steps: [
      { kind: 'passage', text: 'Exodus 14:21-31', note: 'Ask who remembers.' },
      { kind: 'map', name: 'The Exodus and Conquest of Canaan', view: { cx: 0.123456, cy: 0.5, w: 0.25, h: 1 / 3 }, note: '' },
      { kind: 'map', name: 'Paul', view: null, note: 'Two lines\nof note' },
    ],
  }

  it('writes the format with CRLF line endings', () => {
    expect(formatLesson(lesson)).toBe(
      [
        'Lesson: The Exodus',
        '> Bring the handout.',
        '>',
        '> Thirty minutes.',
        'Exodus 14:21-31',
        '> Ask who remembers.',
        'map: The Exodus and Conquest of Canaan @ 0.1235 0.5 0.25 0.3333',
        'map: Paul',
        '> Two lines',
        '> of note',
        '',
      ].join('\r\n'),
    )
  })

  it('gives back the same lesson when read again (views to 4 places)', () => {
    const again = parseLesson(formatLesson(lesson))
    expect(again.title).toBe(lesson.title)
    expect(again.opening).toBe(lesson.opening)
    expect(again.steps[0]).toEqual(lesson.steps[0])
    expect(again.steps[1]).toEqual({ ...lesson.steps[1], view: { cx: 0.1235, cy: 0.5, w: 0.25, h: 0.3333 } })
    expect(again.steps[2]).toEqual(lesson.steps[2])
  })

  it('keeps a note that itself starts with >', () => {
    const quoted: Lesson = { title: 'Q', opening: '', steps: [{ kind: 'passage', text: 'jn 1:1', note: '> a quote' }] }
    expect(parseLesson(formatLesson(quoted)).steps[0].note).toBe('> a quote')
  })
})

describe('extractLessonText', () => {
  it('takes the first code block out of a chatbot answer', () => {
    const answer = "Here's your lesson:\n\n```text\nLesson: Ruth\nruth 1:16\n```\n\nEnjoy!"
    expect(extractLessonText(answer)).toBe('Lesson: Ruth\nruth 1:16')
  })

  it('leaves text with no code block alone', () => {
    expect(extractLessonText('Lesson: Ruth\nruth 1:16')).toBe('Lesson: Ruth\nruth 1:16')
  })
})

describe('titleFromPath', () => {
  it('is the file name without .txt', () => {
    expect(titleFromPath('C:\\Lessons\\The Exodus.txt')).toBe('The Exodus')
    expect(titleFromPath('/home/a/Ruth.TXT')).toBe('Ruth')
    expect(titleFromPath('C:\\Lessons\\notes.md')).toBe('notes.md')
  })
})

describe('normalizeKeptLesson', () => {
  it('keeps a good value', () => {
    const kept = {
      lesson: { title: 'A', opening: 'o', steps: [{ kind: 'passage', text: 'jn 3:16', note: 'n' }] },
      path: 'C:\\a.txt',
      dirty: true,
    }
    expect(normalizeKeptLesson(kept)).toEqual(kept)
  })

  it('drops bad steps and fills in defaults', () => {
    expect(
      normalizeKeptLesson({
        lesson: {
          title: '  ',
          steps: [
            { kind: 'passage', text: '  ' },
            { kind: 'map', name: 'Paul', view: { cx: 5 } },
            { kind: 'other' },
            null,
          ],
        },
        path: 7,
      }),
    ).toEqual({ lesson: { title: UNTITLED, opening: '', steps: [{ kind: 'map', name: 'Paul', view: null, note: '' }] }, path: null, dirty: false })
  })

  it('is null for something that is not a kept lesson', () => {
    expect(normalizeKeptLesson(null)).toBeNull()
    expect(normalizeKeptLesson({ lesson: { title: 'A' } })).toBeNull()
    expect(normalizeKeptLesson('lesson')).toBeNull()
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/shared/lesson.test.ts`
Expected: FAIL, the module `src/shared/lesson` cannot be found.

- [ ] **Step 3: Write `src/shared/lesson.ts`**

```ts
import { IMPORT_LIMIT } from './importList'
import type { MapView } from './maps'
import { normalizeMapView } from './mapView'

/** One step of a lesson: verses to show, or a map. The note is private to the teacher. */
export type LessonStep =
  | { kind: 'passage'; text: string; note: string }
  | { kind: 'map'; name: string; view: MapView | null; note: string }

export interface Lesson {
  title: string
  /** The note written before the first step, about the whole lesson. */
  opening: string
  steps: LessonStep[]
}

/** The lesson the app keeps between sessions: its file (if saved) and whether it has unsaved changes. */
export interface KeptLesson {
  lesson: Lesson
  path: string | null
  dirty: boolean
}

export type LessonFileResult = { kind: 'ok'; path: string; text: string } | { kind: 'canceled' } | { kind: 'error'; message: string }
export type SaveLessonResult = { kind: 'saved'; path: string } | { kind: 'canceled' } | { kind: 'error'; message: string }

export const UNTITLED = 'Untitled lesson'

const TITLE = /^lesson:(.*)$/i
const MAP = /^map:(.*)$/i
const WITH_VIEW = /^(.*?)\s*@\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/

function mapStep(rest: string): LessonStep {
  const v = WITH_VIEW.exec(rest.trim())
  if (!v) return { kind: 'map', name: rest.trim(), view: null, note: '' }
  const [cx, cy, w, h] = v.slice(2, 6).map(Number)
  return { kind: 'map', name: v[1].trim(), view: normalizeMapView({ cx, cy, w, h }), note: '' }
}

/** Reads lesson text. Never fails: lines it cannot use become passage steps, which are checked later. */
export function parseLesson(text: string, fallbackTitle: string = UNTITLED): Lesson {
  let title = ''
  let started = false
  let full = false
  const opening: string[] = []
  const steps: LessonStep[] = []
  const notes: string[][] = []
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    if (!started) {
      started = true
      const t = TITLE.exec(line)
      if (t) {
        title = t[1].trim()
        continue
      }
    }
    if (line.startsWith('>')) {
      if (full) continue
      const note = line.slice(1).replace(/^ /, '')
      if (steps.length === 0) opening.push(note)
      else notes[steps.length - 1].push(note)
      continue
    }
    if (steps.length >= IMPORT_LIMIT) {
      full = true
      continue
    }
    const m = MAP.exec(line)
    steps.push(m ? mapStep(m[1]) : { kind: 'passage', text: line, note: '' })
    notes.push([])
  }
  return {
    title: title || fallbackTitle,
    opening: opening.join('\n'),
    steps: steps.map((s, i) => ({ ...s, note: notes[i].join('\n') })),
  }
}

const round = (n: number) => String(Math.round(n * 10000) / 10000)
const noteLines = (note: string) => (note === '' ? [] : note.split('\n').map(l => (l === '' ? '>' : `> ${l}`)))

/** Writes a lesson in the file format, with Windows line endings. Comments and blank lines are not kept. */
export function formatLesson(lesson: Lesson): string {
  const out = [`Lesson: ${lesson.title}`, ...noteLines(lesson.opening)]
  for (const s of lesson.steps) {
    if (s.kind === 'passage') out.push(s.text)
    else out.push(`map: ${s.name}${s.view ? ` @ ${[s.view.cx, s.view.cy, s.view.w, s.view.h].map(round).join(' ')}` : ''}`)
    out.push(...noteLines(s.note))
  }
  return out.join('\r\n') + '\r\n'
}

const FENCED = /```[^\n]*\n([\s\S]*?)\n?```/

/** A chatbot usually puts the lesson in a code block with words around it: take the first code block. */
export function extractLessonText(text: string): string {
  const m = FENCED.exec(text.replace(/\r\n?/g, '\n'))
  return m ? m[1] : text
}

/** The file name without its folder or a .txt extension. */
export function titleFromPath(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path
  return name.replace(/\.txt$/i, '')
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const str = (v: unknown) => (typeof v === 'string' ? v : '')

function normalizeStep(raw: unknown): LessonStep | null {
  if (!isObj(raw)) return null
  const note = str(raw.note)
  if (raw.kind === 'passage' && typeof raw.text === 'string' && raw.text.trim()) return { kind: 'passage', text: raw.text.trim(), note }
  if (raw.kind === 'map' && typeof raw.name === 'string' && raw.name.trim()) {
    return { kind: 'map', name: raw.name.trim(), view: normalizeMapView(raw.view), note }
  }
  return null
}

/** Checks a kept lesson read from the database or sent by the window; null when it is not one. */
export function normalizeKeptLesson(raw: unknown): KeptLesson | null {
  if (!isObj(raw) || !isObj(raw.lesson) || !Array.isArray(raw.lesson.steps)) return null
  const l = raw.lesson
  const steps = (l.steps as unknown[]).map(normalizeStep).filter((s): s is LessonStep => s !== null).slice(0, IMPORT_LIMIT)
  return {
    lesson: { title: typeof l.title === 'string' && l.title.trim() ? l.title.trim() : UNTITLED, opening: str(l.opening), steps },
    path: typeof raw.path === 'string' && raw.path !== '' ? raw.path : null,
    dirty: raw.dirty === true,
  }
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run tests/shared/lesson.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add src/shared/lesson.ts tests/shared/lesson.test.ts
git commit -m "feat: read and write the lesson file format"
```

---

### Task 2: Editing, checking, and the AI prompt

**Files:**
- Create: `src/shared/lessonEdit.ts`, `src/shared/lessonCheck.ts`, `src/shared/aiPrompt.ts`
- Test: `tests/shared/lessonEdit.test.ts`, `tests/shared/lessonCheck.test.ts`, `tests/shared/aiPrompt.test.ts`

**Interfaces:**
- Consumes: Task 1's `Lesson`, `LessonStep`, `UNTITLED`; `parseReferences` (`src/shared/parser.ts`, `(input, index: BibleIndex) => ParseResult`); `MapEntry` (`src/shared/maps.ts`); `IMPORT_LIMIT`.
- Produces:
  ```ts
  // lessonEdit.ts
  export function emptyLesson(): Lesson
  export function addStep(lesson: Lesson, step: LessonStep, current: number | null): { lesson: Lesson; at: number }  // at -1 when full
  export function removeSteps(lesson: Lesson, indices: number[], current: number | null): { lesson: Lesson; current: number | null }
  export function moveStep(lesson: Lesson, from: number, to: number, current: number | null): { lesson: Lesson; current: number | null }
  export function setNote(lesson: Lesson, index: number | null, note: string): Lesson  // null = the opening note
  export function nextStep(count: number, current: number | null, dir: 1 | -1): number | null
  // lessonCheck.ts
  export function findMap(name: string, catalog: MapEntry[]): MapEntry | null
  export function stepProblem(step: LessonStep, index: BibleIndex, catalog: MapEntry[]): string | null
  export function stepLabel(step: LessonStep, index: BibleIndex | null, catalog: MapEntry[]): string
  export function withCatalogTitles(lesson: Lesson, catalog: MapEntry[]): Lesson
  // aiPrompt.ts
  export function lessonPrompt(mapTitles: string[]): string
  ```

- [ ] **Step 1: Write the failing tests**

`tests/shared/lessonEdit.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { IMPORT_LIMIT } from '../../src/shared/importList'
import type { Lesson, LessonStep } from '../../src/shared/lesson'
import { addStep, emptyLesson, moveStep, nextStep, removeSteps, setNote } from '../../src/shared/lessonEdit'

const p = (text: string): LessonStep => ({ kind: 'passage', text, note: '' })
const lessonOf = (...texts: string[]): Lesson => ({ title: 'T', opening: '', steps: texts.map(p) })
const texts = (l: Lesson) => l.steps.map(s => (s.kind === 'passage' ? s.text : s.name))

describe('emptyLesson', () => {
  it('is an untitled lesson with no steps', () => {
    expect(emptyLesson()).toEqual({ title: 'Untitled lesson', opening: '', steps: [] })
  })
})

describe('addStep', () => {
  it('adds after the current step', () => {
    const r = addStep(lessonOf('a', 'b', 'c'), p('new'), 0)
    expect(texts(r.lesson)).toEqual(['a', 'new', 'b', 'c'])
    expect(r.at).toBe(1)
  })

  it('adds at the end with no current step', () => {
    const r = addStep(lessonOf('a', 'b'), p('new'), null)
    expect(texts(r.lesson)).toEqual(['a', 'b', 'new'])
    expect(r.at).toBe(2)
  })

  it('adds nothing to a full lesson', () => {
    const full = lessonOf(...Array.from({ length: IMPORT_LIMIT }, (_, i) => `s${i}`))
    const r = addStep(full, p('new'), null)
    expect(r.at).toBe(-1)
    expect(r.lesson).toBe(full)
  })
})

describe('removeSteps', () => {
  it('keeps the current step, counting what was removed before it', () => {
    const r = removeSteps(lessonOf('a', 'b', 'c', 'd'), [0, 3], 2)
    expect(texts(r.lesson)).toEqual(['b', 'c'])
    expect(r.current).toBe(1)
  })

  it('has no current step when it was removed', () => {
    expect(removeSteps(lessonOf('a', 'b'), [1], 1).current).toBeNull()
  })
})

describe('moveStep', () => {
  it('moves a step, and the current step moves with it', () => {
    const r = moveStep(lessonOf('a', 'b', 'c', 'd'), 0, 2, 0)
    expect(texts(r.lesson)).toEqual(['b', 'c', 'a', 'd'])
    expect(r.current).toBe(2)
  })

  it('shifts the current step when another step passes it', () => {
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 0, 2, 1).current).toBe(0)
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 3, 0, 1).current).toBe(2)
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 3, 2, 0).current).toBe(0)
  })

  it('ignores a move out of range', () => {
    const l = lessonOf('a', 'b')
    expect(moveStep(l, 0, 5, null).lesson).toBe(l)
  })
})

describe('setNote', () => {
  it('sets a step note, trimmed, and an empty note removes it', () => {
    const l = setNote(lessonOf('a', 'b'), 1, '  Ask a question.  ')
    expect(l.steps[1].note).toBe('Ask a question.')
    expect(setNote(l, 1, '   ').steps[1].note).toBe('')
  })

  it('sets the opening note with null', () => {
    expect(setNote(lessonOf('a'), null, 'Bring maps').opening).toBe('Bring maps')
  })
})

describe('nextStep', () => {
  it('goes to step 1 first, then on, and stops at the ends', () => {
    expect(nextStep(3, null, 1)).toBe(0)
    expect(nextStep(3, null, -1)).toBeNull()
    expect(nextStep(3, 0, 1)).toBe(1)
    expect(nextStep(3, 2, 1)).toBeNull()
    expect(nextStep(3, 0, -1)).toBeNull()
    expect(nextStep(3, 2, -1)).toBe(1)
    expect(nextStep(0, null, 1)).toBeNull()
  })
})
```

`tests/shared/lessonCheck.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { Lesson } from '../../src/shared/lesson'
import { findMap, stepLabel, stepProblem, withCatalogTitles } from '../../src/shared/lessonCheck'
import { fakeIndex } from '../helpers/fakeIndex'
import { EXODUS, SAMPLE_MAPS } from '../helpers/fakeMaps'

describe('findMap', () => {
  it('matches a title ignoring capitals and repeated spaces', () => {
    expect(findMap('  the exodus   and conquest of CANAAN ', SAMPLE_MAPS)).toBe(EXODUS)
    expect(findMap('The Exodus Route', SAMPLE_MAPS)).toBeNull()
  })
})

describe('stepProblem', () => {
  it('is null for a good passage and a known map', () => {
    expect(stepProblem({ kind: 'passage', text: 'jn 3:16', note: '' }, fakeIndex, SAMPLE_MAPS)).toBeNull()
    expect(stepProblem({ kind: 'map', name: EXODUS.title, view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBeNull()
  })

  it("gives the verse box's own message for a bad passage", () => {
    const problem = stepProblem({ kind: 'passage', text: 'jn 3:99', note: '' }, fakeIndex, SAMPLE_MAPS)
    expect(problem).toMatch(/\S/)
  })

  it('names a map that is not found', () => {
    expect(stepProblem({ kind: 'map', name: 'The Exodus Route', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe(
      'Map not found: "The Exodus Route"',
    )
  })
})

describe('stepLabel', () => {
  it('names a passage as the reading pane does, and a map by its catalog title', () => {
    expect(stepLabel({ kind: 'passage', text: 'jn 3:16-18', note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('John 3:16-18')
    expect(stepLabel({ kind: 'map', name: 'the exodus and conquest of canaan', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe(
      EXODUS.title,
    )
  })

  it('falls back to the text as written', () => {
    expect(stepLabel({ kind: 'passage', text: 'jn 3:99', note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('jn 3:99')
    expect(stepLabel({ kind: 'passage', text: 'jn 3:16', note: '' }, null, SAMPLE_MAPS)).toBe('jn 3:16')
    expect(stepLabel({ kind: 'map', name: 'Nowhere', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('Nowhere')
  })
})

describe('withCatalogTitles', () => {
  it('writes found maps under their catalog title and leaves the rest', () => {
    const lesson: Lesson = {
      title: 'T',
      opening: '',
      steps: [
        { kind: 'map', name: 'the exodus and conquest of canaan', view: null, note: 'n' },
        { kind: 'map', name: 'Nowhere', view: null, note: '' },
        { kind: 'passage', text: 'jn 3:16', note: '' },
      ],
    }
    expect(withCatalogTitles(lesson, SAMPLE_MAPS).steps).toEqual([
      { kind: 'map', name: EXODUS.title, view: null, note: 'n' },
      { kind: 'map', name: 'Nowhere', view: null, note: '' },
      { kind: 'passage', text: 'jn 3:16', note: '' },
    ])
  })
})
```

Before writing the label test, check the label `parseReferences('jn 3:16-18', fakeIndex)` gives (`groups[0].label`): run a one-off `npx vitest` check or read `formatLabel` in `src/shared/parser.ts`. If it is not `John 3:16-18`, put the real label in the test. Also confirm `SAMPLE_MAPS` in `tests/helpers/fakeMaps.ts` contains `EXODUS`; if not, use `[EXODUS]`.

`tests/shared/aiPrompt.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { lessonPrompt } from '../../src/shared/aiPrompt'
import { parseLesson } from '../../src/shared/lesson'

describe('lessonPrompt', () => {
  const prompt = lessonPrompt(['The Exodus and Conquest of Canaan', 'Palestine in the time of Christ'])

  it('starts with a line to fill in', () => {
    expect(prompt.split('\n')[0]).toBe('Write a Bible lesson on ___ for ___, using the King James Version.')
  })

  it('lists every map title, and explains the format', () => {
    expect(prompt).toContain('- The Exodus and Conquest of Canaan')
    expect(prompt).toContain('- Palestine in the time of Christ')
    for (const text of ['Lesson: ', 'map: ', '> ', 'jn 3:16-18', 'one code block']) expect(prompt).toContain(text)
  })

  it('has an example that reads as a lesson', () => {
    const example = prompt.split('```')[1]
    const lesson = parseLesson(example)
    expect(lesson.title).toBe('The Exodus')
    expect(lesson.steps.length).toBeGreaterThanOrEqual(3)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/shared/lessonEdit.test.ts tests/shared/lessonCheck.test.ts tests/shared/aiPrompt.test.ts`
Expected: FAIL, the modules cannot be found.

- [ ] **Step 3: Write the three modules**

`src/shared/lessonEdit.ts`:

```ts
import { IMPORT_LIMIT } from './importList'
import { UNTITLED, type Lesson, type LessonStep } from './lesson'

export const emptyLesson = (): Lesson => ({ title: UNTITLED, opening: '', steps: [] })

/** Adds a step after the current one, or at the end; `at` is where it went, -1 when the lesson is full. */
export function addStep(lesson: Lesson, step: LessonStep, current: number | null): { lesson: Lesson; at: number } {
  if (lesson.steps.length >= IMPORT_LIMIT) return { lesson, at: -1 }
  const at = current === null ? lesson.steps.length : Math.min(current + 1, lesson.steps.length)
  const steps = [...lesson.steps.slice(0, at), step, ...lesson.steps.slice(at)]
  return { lesson: { ...lesson, steps }, at }
}

export function removeSteps(lesson: Lesson, indices: number[], current: number | null): { lesson: Lesson; current: number | null } {
  const gone = new Set(indices)
  const steps = lesson.steps.filter((_, i) => !gone.has(i))
  if (current === null || gone.has(current)) return { lesson: { ...lesson, steps }, current: null }
  const before = indices.filter(i => i < current).length
  return { lesson: { ...lesson, steps }, current: current - before }
}

export function moveStep(lesson: Lesson, from: number, to: number, current: number | null): { lesson: Lesson; current: number | null } {
  const n = lesson.steps.length
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return { lesson, current }
  const steps = [...lesson.steps]
  const [moved] = steps.splice(from, 1)
  steps.splice(to, 0, moved)
  let next = current
  if (current === from) next = to
  else if (current !== null && from < current && to >= current) next = current - 1
  else if (current !== null && from > current && to <= current) next = current + 1
  return { lesson: { ...lesson, steps }, current: next }
}

/** Sets a step's note, or the opening note with null. An empty note removes it. */
export function setNote(lesson: Lesson, index: number | null, note: string): Lesson {
  const text = note.trim()
  if (index === null) return { ...lesson, opening: text }
  return { ...lesson, steps: lesson.steps.map((s, i) => (i === index ? { ...s, note: text } : s)) }
}

/** The step N (1) or P (-1) goes to, or null when it stays where it is. */
export function nextStep(count: number, current: number | null, dir: 1 | -1): number | null {
  if (count === 0) return null
  if (current === null) return dir === 1 ? 0 : null
  const target = current + dir
  return target < 0 || target >= count ? null : target
}
```

`src/shared/lessonCheck.ts`:

```ts
import type { Lesson, LessonStep } from './lesson'
import type { MapEntry } from './maps'
import { parseReferences } from './parser'
import type { BibleIndex } from './types'

const squash = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/** The catalog map with this title, ignoring capitals and repeated spaces. */
export function findMap(name: string, catalog: MapEntry[]): MapEntry | null {
  const key = squash(name)
  return catalog.find(m => squash(m.title) === key) ?? null
}

/** Why a step cannot be shown, or null. Passages get the verse box's own messages. */
export function stepProblem(step: LessonStep, index: BibleIndex, catalog: MapEntry[]): string | null {
  if (step.kind === 'map') return findMap(step.name, catalog) ? null : `Map not found: "${step.name}"`
  const result = parseReferences(step.text, index)
  return result.errors.map(e => e.message).join('; ') || null
}

/** How the Lesson tab names a step. */
export function stepLabel(step: LessonStep, index: BibleIndex | null, catalog: MapEntry[]): string {
  if (step.kind === 'map') return findMap(step.name, catalog)?.title ?? step.name
  if (!index) return step.text
  const result = parseReferences(step.text, index)
  return result.errors.length === 0 && result.groups.length > 0 ? result.groups.map(g => g.label).join(', ') : step.text
}

/** The lesson with each found map under its catalog title, as Save writes it. */
export function withCatalogTitles(lesson: Lesson, catalog: MapEntry[]): Lesson {
  return {
    ...lesson,
    steps: lesson.steps.map(s => (s.kind === 'map' ? { ...s, name: findMap(s.name, catalog)?.title ?? s.name } : s)),
  }
}
```

`src/shared/aiPrompt.ts`:

```ts
const EXAMPLE = [
  'Lesson: The Exodus',
  '> Thirty minutes. Bring the map handout.',
  'ex 14:21-31',
  '> Ask who remembers how the sea was parted.',
  'map: The Exodus and Conquest of Canaan',
  '> Trace the route from Goshen to Sinai.',
  'ex 15:1-2',
].join('\n')

/** What Copy AI prompt puts on the clipboard: the format, the maps that may be used, and a line to fill in. */
export function lessonPrompt(mapTitles: string[]): string {
  return [
    'Write a Bible lesson on ___ for ___, using the King James Version.',
    '',
    'Write it for the Bible Display app, in this plain-text format:',
    '- The first line is "Lesson: " and the title.',
    '- Each step is one line with one Bible reference, such as "jn 3:16-18", "ps 23", "gen 1:1-5" or "luke 1:18..".',
    '  Use only real verses of the King James Version.',
    '- A step can instead be a map: "map: " and one of the map names listed below, written exactly as listed.',
    '- A line starting with "> " is a private note for the teacher about the step above it, such as a question',
    '  to ask the class. Notes before the first step are about the whole lesson. The class never sees notes.',
    '- Lines starting with "#" are comments.',
    '',
    'Example:',
    '```',
    EXAMPLE,
    '```',
    '',
    'The maps you may use:',
    ...mapTitles.map(t => `- ${t}`),
    '',
    'Answer with only the lesson text, in one code block.',
  ].join('\n')
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run tests/shared/lessonEdit.test.ts tests/shared/lessonCheck.test.ts tests/shared/aiPrompt.test.ts`
Expected: PASS.

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add src/shared/lessonEdit.ts src/shared/lessonCheck.ts src/shared/aiPrompt.ts tests/shared/lessonEdit.test.ts tests/shared/lessonCheck.test.ts tests/shared/aiPrompt.test.ts
git commit -m "feat: edit and check lessons; the AI prompt"
```

---

### Task 3: Keeping the lesson, lesson files and the clipboard (main process)

**Files:**
- Create: `src/main/lessonFiles.ts`
- Modify: `src/main/userDb.ts`, `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/lessonFiles.test.ts`, `tests/main/userDbLesson.test.ts`

**Interfaces:**
- Consumes: Task 1's `KeptLesson`, `normalizeKeptLesson`, `LessonFileResult`, `SaveLessonResult`; `IMPORT_MAX_BYTES`, `decodeTextFile`.
- Produces (renderer API, `ControlApi`):
  ```ts
  getLesson(): Promise<KeptLesson | null>
  setLesson(kept: KeptLesson | null): Promise<void>
  /** Asks for a lesson file and reads it. */
  openLessonFile(): Promise<LessonFileResult>
  /** Writes to `path` when main allows it, otherwise asks with the save dialog (suggested name: the title). */
  saveLessonFile(path: string | null, title: string, text: string): Promise<SaveLessonResult>
  readClipboardText(): Promise<string>
  writeClipboardText(text: string): Promise<void>
  ```
  `UserDb.getLesson(): KeptLesson | null`, `UserDb.setLesson(kept: KeptLesson | null): void`.
  `readLessonFile(path: string): Promise<LessonFileResult>`, `writeLessonFile(path: string, text: string): Promise<SaveLessonResult>`, `safeFileName(title: string): string`.

The Imported list stays working in this task; Task 8 removes it.

- [ ] **Step 1: Write the failing tests**

`tests/main/lessonFiles.test.ts`:

```ts
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readLessonFile, safeFileName, writeLessonFile } from '../../src/main/lessonFiles'

const dir = () => mkdtempSync(join(tmpdir(), 'lesson-'))

describe('readLessonFile', () => {
  it('reads UTF-8 and UTF-16 text', async () => {
    const d = dir()
    writeFileSync(join(d, 'a.txt'), 'Lesson: A\r\njn 3:16', 'utf8')
    expect(await readLessonFile(join(d, 'a.txt'))).toEqual({ kind: 'ok', path: join(d, 'a.txt'), text: 'Lesson: A\r\njn 3:16' })
    writeFileSync(join(d, 'b.txt'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ps 23', 'utf16le')]))
    expect(await readLessonFile(join(d, 'b.txt'))).toMatchObject({ kind: 'ok', text: 'ps 23' })
  })

  it('refuses a file over 1 MB', async () => {
    const d = dir()
    writeFileSync(join(d, 'big.txt'), 'x'.repeat(1_048_577))
    expect(await readLessonFile(join(d, 'big.txt'))).toEqual({
      kind: 'error',
      message: 'That file is too large (over 1 MB). A lesson should be a small text file.',
    })
  })

  it('says why a file cannot be read', async () => {
    const r = await readLessonFile(join(dir(), 'missing.txt'))
    expect(r.kind).toBe('error')
    expect(r.kind === 'error' && r.message.startsWith('Could not read the file: ')).toBe(true)
  })
})

describe('writeLessonFile', () => {
  it('writes the text as UTF-8', async () => {
    const path = join(dir(), 'out.txt')
    expect(await writeLessonFile(path, 'Lesson: Ruth\r\n')).toEqual({ kind: 'saved', path })
    expect(readFileSync(path, 'utf8')).toBe('Lesson: Ruth\r\n')
  })

  it('says why a file cannot be written', async () => {
    const r = await writeLessonFile(join(dir(), 'no', 'such', 'folder', 'x.txt'), 'x')
    expect(r.kind === 'error' && r.message.startsWith('Could not save the file: ')).toBe(true)
  })
})

describe('safeFileName', () => {
  it('removes characters Windows does not allow, and falls back to Untitled lesson', () => {
    expect(safeFileName('Ruth: a <story>?')).toBe('Ruth a story')
    expect(safeFileName(' ?? ')).toBe('Untitled lesson')
  })
})
```

`tests/main/userDbLesson.test.ts`:

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import type { KeptLesson } from '../../src/shared/lesson'

const opened: UserDb[] = []
const newPath = () => join(mkdtempSync(join(tmpdir(), 'user-')), 'user.db')
const open = (path: string) => {
  const db = UserDb.open(path)
  opened.push(db)
  return db
}
afterEach(() => {
  while (opened.length) opened.pop()!.close()
})

const KEPT: KeptLesson = {
  lesson: { title: 'Ruth', opening: '', steps: [{ kind: 'passage', text: 'ruth 1:16', note: 'Ask why.' }] },
  path: 'C:\\Lessons\\Ruth.txt',
  dirty: true,
}

describe('UserDb lesson', () => {
  it('has none at first', () => {
    expect(open(newPath()).getLesson()).toBeNull()
  })

  it('keeps the lesson across a restart, and forgets it with null', () => {
    const path = newPath()
    open(path).setLesson(KEPT)
    opened.pop()!.close()
    const db = open(path)
    expect(db.getLesson()).toEqual(KEPT)
    db.setLesson(null)
    expect(db.getLesson()).toBeNull()
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/main/lessonFiles.test.ts tests/main/userDbLesson.test.ts`
Expected: FAIL (`lessonFiles` missing; `getLesson` is not a function).

- [ ] **Step 3: Write `src/main/lessonFiles.ts`**

```ts
import { readFile, writeFile } from 'node:fs/promises'
import { decodeTextFile, IMPORT_MAX_BYTES } from '../shared/importList'
import { UNTITLED, type LessonFileResult, type SaveLessonResult } from '../shared/lesson'

export async function readLessonFile(path: string): Promise<LessonFileResult> {
  try {
    const buf = await readFile(path)
    if (buf.byteLength > IMPORT_MAX_BYTES) {
      return { kind: 'error', message: 'That file is too large (over 1 MB). A lesson should be a small text file.' }
    }
    return { kind: 'ok', path, text: decodeTextFile(buf) }
  } catch (e) {
    return { kind: 'error', message: `Could not read the file: ${(e as Error).message}` }
  }
}

export async function writeLessonFile(path: string, text: string): Promise<SaveLessonResult> {
  try {
    await writeFile(path, text, 'utf8')
    return { kind: 'saved', path }
  } catch (e) {
    return { kind: 'error', message: `Could not save the file: ${(e as Error).message}` }
  }
}

/** A lesson title as a Windows file name (without .txt). */
export function safeFileName(title: string): string {
  const name = title.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
  return name || UNTITLED
}
```

- [ ] **Step 4: Add `getLesson` / `setLesson` to `UserDb`**

In `src/main/userDb.ts`, import `normalizeKeptLesson, type KeptLesson` from `'../shared/lesson'`, and add next to `getSearchPrefs` (same pattern as the other settings rows):

```ts
  getLesson(): KeptLesson | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('lesson') as { value: string } | undefined
    if (!row) return null
    try {
      return normalizeKeptLesson(JSON.parse(row.value))
    } catch {
      return null
    }
  }

  setLesson(kept: KeptLesson | null): void {
    const value = normalizeKeptLesson(kept)
    if (!value) {
      this.db.prepare('DELETE FROM settings WHERE key = ?').run('lesson')
      return
    }
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('lesson', JSON.stringify(value))
  }
```

- [ ] **Step 5: IPC channels, handlers, preload, API types, fake API**

`src/shared/ipc.ts`, add to `IPC`:

```ts
  getLesson: 'lesson:get',
  setLesson: 'lesson:set',
  openLessonFile: 'lesson:open-file',
  saveLessonFile: 'lesson:save-file',
  readClipboardText: 'clipboard:read-text',
  writeClipboardText: 'clipboard:write-text',
```

`src/shared/api.ts`: import `KeptLesson, LessonFileResult, SaveLessonResult` from `'./lesson'` and add the six methods from **Interfaces** to `ControlApi` (after `removeImported`), with their doc comments.

`src/preload/index.ts`, in `control`:

```ts
    getLesson: () => ipcRenderer.invoke(IPC.getLesson),
    setLesson: kept => ipcRenderer.invoke(IPC.setLesson, kept),
    openLessonFile: () => ipcRenderer.invoke(IPC.openLessonFile),
    saveLessonFile: (path, title, text) => ipcRenderer.invoke(IPC.saveLessonFile, path, title, text),
    readClipboardText: () => ipcRenderer.invoke(IPC.readClipboardText),
    writeClipboardText: text => ipcRenderer.invoke(IPC.writeClipboardText, text),
```

`src/main/ipc.ts`: add `clipboard` to the existing `electron` import, import `normalizeKeptLesson` from `'../shared/lesson'` and `readLessonFile, safeFileName, writeLessonFile` from `'./lessonFiles'`. Inside the function that registers handlers, before the first `ipcMain.handle`, add the set of paths the window may write to, then the handlers:

```ts
  // The window may only save to a file it was given by a dialog, or to the kept lesson's file.
  const lessonPaths = new Set<string>()
  const keptPath = ctx.user.getLesson()?.path
  if (keptPath) lessonPaths.add(keptPath)

  ipcMain.handle(IPC.getLesson, () => ctx.user.getLesson())
  ipcMain.handle(IPC.setLesson, (_e, raw: unknown) => ctx.user.setLesson(normalizeKeptLesson(raw)))
  ipcMain.handle(IPC.openLessonFile, async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Open lesson',
      filters: [{ name: 'Lessons and verse lists', extensions: ['txt'] }],
      properties: ['openFile'],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (pick.canceled || pick.filePaths.length === 0) return { kind: 'canceled' }
    const result = await readLessonFile(pick.filePaths[0])
    if (result.kind === 'ok') lessonPaths.add(result.path)
    return result
  })
  ipcMain.handle(IPC.saveLessonFile, async (_e, path: unknown, title: unknown, text: unknown) => {
    const body = typeof text === 'string' ? text : ''
    if (typeof path === 'string' && lessonPaths.has(path)) return writeLessonFile(path, body)
    const options: Electron.SaveDialogOptions = {
      title: 'Save lesson',
      defaultPath: `${safeFileName(typeof title === 'string' ? title : '')}.txt`,
      filters: [{ name: 'Lessons', extensions: ['txt'] }],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    lessonPaths.add(pick.filePath)
    return writeLessonFile(pick.filePath, body)
  })
  ipcMain.handle(IPC.readClipboardText, () => clipboard.readText())
  ipcMain.handle(IPC.writeClipboardText, (_e, text: unknown) => clipboard.writeText(typeof text === 'string' ? text : ''))
```

`tests/helpers/fakeControlApi.ts`, add defaults next to `listImported`:

```ts
    getLesson: vi.fn(async (): Promise<KeptLesson | null> => null),
    setLesson: vi.fn(async () => {}),
    openLessonFile: vi.fn(async (): Promise<LessonFileResult> => ({ kind: 'canceled' })),
    saveLessonFile: vi.fn(async (): Promise<SaveLessonResult> => ({ kind: 'canceled' })),
    readClipboardText: vi.fn(async () => ''),
    writeClipboardText: vi.fn(async () => {}),
```

(import the three types from `'../../src/shared/lesson'`).

- [ ] **Step 6: Run the tests and typecheck**

Run: `npx vitest run tests/main/lessonFiles.test.ts tests/main/userDbLesson.test.ts` then `npm run typecheck` and `npm test`.
Expected: PASS; typecheck clean; full suite passes.

- [ ] **Step 7: Commit**

```bash
git add src/main/lessonFiles.ts src/main/userDb.ts src/main/ipc.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts tests/helpers/fakeControlApi.ts tests/main/lessonFiles.test.ts tests/main/userDbLesson.test.ts
git commit -m "feat: keep the open lesson, open and save lesson files, use the clipboard"
```

---

### Task 4: The `useLesson` hook

**Files:**
- Create: `src/renderer/src/control/useLesson.ts`
- Test: `tests/renderer/useLesson.test.tsx`

**Interfaces:**
- Consumes: Task 1 types and `UNTITLED`; Task 2 `emptyLesson`, `addStep`, `removeSteps`, `moveStep`, `setNote`, `nextStep`; `clickSelection`, `contextSelection`, `EMPTY_SELECTION`, `ListSelection` (`src/shared/listSelection.ts`); `ClickMods` (`./SelectableList`).
- Produces:
  ```ts
  export interface LessonControl {
    /** The open lesson; null when there is none (or it has not loaded yet). */
    kept: KeptLesson | null
    /** The step being taught, or null. */
    current: number | null
    selection: ListSelection
    replace(kept: KeptLesson | null): void
    add(step: LessonStep): void
    removeSelected(): void
    move(from: number, to: number): void
    setNote(index: number | null, note: string): void
    rename(title: string): void
    markSaved(path: string): void
    /** A plain click returns the step to go to; Ctrl/Shift+click only select and return null. */
    click(index: number, mods: ClickMods): number | null
    context(index: number): void
    /** N (1) / P (-1): the step to go to, or null when it stays. */
    step(dir: 1 | -1): number | null
  }
  export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: KeptLesson | null) => void): LessonControl
  ```

- [ ] **Step 1: Write the failing test**

`tests/renderer/useLesson.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { KeptLesson, LessonStep } from '../../src/shared/lesson'
import { useLesson } from '../../src/renderer/src/control/useLesson'
import { renderHook, settle } from '../helpers/renderHook'

const p = (text: string): LessonStep => ({ kind: 'passage', text, note: '' })
const KEPT: KeptLesson = { lesson: { title: 'Ruth', opening: '', steps: [p('ruth 1:1'), p('ruth 1:16'), p('ruth 4:13')] }, path: 'C:\\R.txt', dirty: false }
const plain = { ctrl: false, shift: false }

async function setup(kept: KeptLesson | null = KEPT) {
  const save = vi.fn()
  const hook = renderHook(() => useLesson(async () => kept, save))
  await settle()
  return { hook, save }
}

describe('useLesson', () => {
  it('loads the kept lesson', async () => {
    const { hook } = await setup()
    expect(hook.current.kept).toEqual(KEPT)
    expect(hook.current.current).toBeNull()
  })

  it('adds after the current step, marks it unsaved, saves it, and selects the new step', async () => {
    const { hook, save } = await setup()
    act(() => void hook.current.click(0, plain))
    act(() => hook.current.add(p('ruth 2:1')))
    expect(hook.current.kept!.lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['ruth 1:1', 'ruth 2:1', 'ruth 1:16', 'ruth 4:13'])
    expect(hook.current.kept!.dirty).toBe(true)
    expect(hook.current.selection.selected).toEqual([1])
    expect(hook.current.current).toBe(0)
    expect(save).toHaveBeenLastCalledWith(hook.current.kept)
  })

  it('starts an untitled lesson when adding with none open', async () => {
    const { hook } = await setup(null)
    act(() => hook.current.add(p('jn 3:16')))
    expect(hook.current.kept).toEqual({ lesson: { title: 'Untitled lesson', opening: '', steps: [p('jn 3:16')] }, path: null, dirty: true })
  })

  it('a plain click goes to a step; Ctrl/Shift+click only select', async () => {
    const { hook } = await setup()
    let target: number | null = null
    act(() => void (target = hook.current.click(1, plain)))
    expect(target).toBe(1)
    expect(hook.current.current).toBe(1)
    act(() => void (target = hook.current.click(2, { ctrl: true, shift: false })))
    expect(target).toBeNull()
    expect(hook.current.current).toBe(1)
    expect(hook.current.selection.selected).toEqual([1, 2])
  })

  it('steps with N and P and stops at the ends', async () => {
    const { hook } = await setup()
    const go = (dir: 1 | -1) => {
      let r: number | null = null
      act(() => void (r = hook.current.step(dir)))
      return r
    }
    expect(go(-1)).toBeNull()
    expect(go(1)).toBe(0)
    expect(go(1)).toBe(1)
    expect(go(1)).toBe(2)
    expect(go(1)).toBeNull()
    expect(hook.current.current).toBe(2)
    expect(hook.current.selection.selected).toEqual([2])
  })

  it('deleting the current step leaves none current', async () => {
    const { hook } = await setup()
    act(() => void hook.current.click(1, plain))
    act(() => hook.current.removeSelected())
    expect(hook.current.kept!.lesson.steps).toHaveLength(2)
    expect(hook.current.current).toBeNull()
    expect(hook.current.selection.selected).toEqual([])
  })

  it('moves, notes and renames mark it unsaved; markSaved clears that and keeps the path', async () => {
    const { hook } = await setup()
    act(() => hook.current.move(0, 2))
    act(() => hook.current.setNote(0, 'Ask about Boaz.'))
    act(() => hook.current.rename('  Ruth and Naomi  '))
    expect(hook.current.kept!.lesson.title).toBe('Ruth and Naomi')
    expect(hook.current.kept!.lesson.steps[0].note).toBe('Ask about Boaz.')
    expect(hook.current.kept!.dirty).toBe(true)
    act(() => hook.current.markSaved('C:\\New.txt'))
    expect(hook.current.kept!.dirty).toBe(false)
    expect(hook.current.kept!.path).toBe('C:\\New.txt')
  })

  it('an empty title keeps the old one', async () => {
    const { hook } = await setup()
    act(() => hook.current.rename('   '))
    expect(hook.current.kept!.lesson.title).toBe('Ruth')
  })

  it('replace clears the current step and the selection', async () => {
    const { hook, save } = await setup()
    act(() => void hook.current.click(1, plain))
    act(() => hook.current.replace(null))
    expect(hook.current.kept).toBeNull()
    expect(hook.current.current).toBeNull()
    expect(save).toHaveBeenLastCalledWith(null)
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/renderer/useLesson.test.tsx`
Expected: FAIL, the module cannot be found.

- [ ] **Step 3: Write `src/renderer/src/control/useLesson.ts`**

```ts
import { useEffect, useRef, useState } from 'react'
import type { KeptLesson, Lesson, LessonStep } from '../../../shared/lesson'
import { addStep, emptyLesson, moveStep, nextStep, removeSteps, setNote } from '../../../shared/lessonEdit'
import { clickSelection, contextSelection, EMPTY_SELECTION, type ListSelection } from '../../../shared/listSelection'
import type { ClickMods } from './SelectableList'

export interface LessonControl {
  kept: KeptLesson | null
  current: number | null
  selection: ListSelection
  replace(kept: KeptLesson | null): void
  add(step: LessonStep): void
  removeSelected(): void
  move(from: number, to: number): void
  setNote(index: number | null, note: string): void
  rename(title: string): void
  markSaved(path: string): void
  click(index: number, mods: ClickMods): number | null
  context(index: number): void
  step(dir: 1 | -1): number | null
}

const only = (i: number): ListSelection => ({ selected: [i], anchor: i })

/** The open lesson, the step being taught and the selected steps. Every change to the lesson is saved at once. */
export function useLesson(load: () => Promise<KeptLesson | null>, save: (kept: KeptLesson | null) => void): LessonControl {
  const [kept, setKept] = useState<KeptLesson | null>(null)
  const [current, setCurrent] = useState<number | null>(null)
  const [selection, setSelection] = useState<ListSelection>(EMPTY_SELECTION)
  // The latest values, so several calls in one event see each other's changes.
  const live = useRef({ kept, current, selection })
  live.current = { kept, current, selection }
  const touched = useRef(false)

  useEffect(() => {
    void load().then(k => {
      if (!touched.current) setKept(k)
    })
  }, [])

  const keep = (next: KeptLesson | null) => {
    touched.current = true
    live.current.kept = next
    setKept(next)
    save(next)
  }
  const edit = (change: (lesson: Lesson) => Lesson) => {
    const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
    keep({ ...k, lesson: change(k.lesson), dirty: true })
  }
  const setCur = (c: number | null) => {
    live.current.current = c
    setCurrent(c)
  }
  const setSel = (s: ListSelection) => {
    live.current.selection = s
    setSelection(s)
  }

  return {
    kept,
    current,
    selection,
    replace: next => {
      keep(next)
      setCur(null)
      setSel(EMPTY_SELECTION)
    },
    add: step => {
      const k = live.current.kept ?? { lesson: emptyLesson(), path: null, dirty: false }
      const r = addStep(k.lesson, step, live.current.current)
      if (r.at < 0) return
      keep({ ...k, lesson: r.lesson, dirty: true })
      setSel(only(r.at))
    },
    removeSelected: () => {
      const sel = live.current.selection.selected
      if (sel.length === 0 || !live.current.kept) return
      const r = removeSteps(live.current.kept.lesson, sel, live.current.current)
      edit(() => r.lesson)
      setCur(r.current)
      setSel(EMPTY_SELECTION)
    },
    move: (from, to) => {
      if (!live.current.kept) return
      const r = moveStep(live.current.kept.lesson, from, to, live.current.current)
      if (r.lesson === live.current.kept.lesson) return
      edit(() => r.lesson)
      setCur(r.current)
      setSel(only(to))
    },
    setNote: (index, note) => edit(lesson => setNote(lesson, index, note)),
    rename: title => {
      const t = title.trim()
      if (t) edit(lesson => ({ ...lesson, title: t }))
    },
    markSaved: path => {
      const k = live.current.kept
      if (k) keep({ ...k, path, dirty: false })
    },
    click: (index, mods) => {
      setSel(clickSelection(live.current.selection, index, mods))
      if (mods.ctrl || mods.shift) return null
      setCur(index)
      return index
    },
    context: index => setSel(contextSelection(live.current.selection, index)),
    step: dir => {
      const count = live.current.kept?.lesson.steps.length ?? 0
      const target = nextStep(count, live.current.current, dir)
      if (target === null) return null
      setCur(target)
      setSel(only(target))
      return target
    },
  }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/renderer/useLesson.test.tsx`
Expected: PASS.

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add src/renderer/src/control/useLesson.ts tests/renderer/useLesson.test.tsx
git commit -m "feat: the lesson state hook"
```

---

### Task 5: The Lesson tab and the note strip (components)

**Files:**
- Create: `src/renderer/src/control/LessonList.tsx`, `src/renderer/src/control/LessonNoteStrip.tsx`
- Modify: `src/renderer/src/control/control.css`
- Test: `tests/renderer/LessonList.test.tsx`

**Interfaces:**
- Consumes: `KeptLesson` (Task 1), `ClickMods` (`./SelectableList`).
- Produces:
  ```ts
  export interface LessonListProps {
    kept: KeptLesson | null
    labels: string[]
    problems: (string | null)[]
    current: number | null
    selected: number[]
    error: string | null
    notice: string | null
    /** The title the save-changes question is about, or null when nothing is asked. */
    asking: string | null
    onClick(index: number, mods: ClickMods): void
    onContext(index: number): void
    onDelete(): void
    onMove(from: number, to: number): void
    onNote(index: number | null, note: string): void
    onRename(title: string): void
    onNew(): void
    onOpen(): void
    onSave(): void
    onSaveAs(): void
    onCopyPrompt(): void
    onPaste(): void
    onAnswer(answer: 'save' | 'discard' | 'cancel'): void
  }
  export function LessonList(props: LessonListProps): JSX.Element
  export function LessonNoteStrip(props: { number: number; count: number; note: string; problem: string | null }): JSX.Element
  ```

- [ ] **Step 1: Write the failing test**

`tests/renderer/LessonList.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LessonList, type LessonListProps } from '../../src/renderer/src/control/LessonList'
import { LessonNoteStrip } from '../../src/renderer/src/control/LessonNoteStrip'
import type { KeptLesson } from '../../src/shared/lesson'
import { settle } from '../helpers/renderHook'

const KEPT: KeptLesson = {
  lesson: {
    title: 'The Exodus',
    opening: 'Bring the handout.',
    steps: [
      { kind: 'passage', text: 'ex 14:21-31', note: 'Ask who remembers.' },
      { kind: 'map', name: 'The Exodus and Conquest of Canaan', view: null, note: '' },
      { kind: 'passage', text: 'ex 99:1', note: '' },
    ],
  },
  path: null,
  dirty: true,
}

function props(over: Partial<LessonListProps> = {}): LessonListProps {
  return {
    kept: KEPT,
    labels: ['Exodus 14:21-31', 'The Exodus and Conquest of Canaan', 'ex 99:1'],
    problems: [null, null, 'Exodus has only 40 chapters'],
    current: 1,
    selected: [1],
    error: null,
    notice: null,
    asking: null,
    onClick: vi.fn(),
    onContext: vi.fn(),
    onDelete: vi.fn(),
    onMove: vi.fn(),
    onNote: vi.fn(),
    onRename: vi.fn(),
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onSave: vi.fn(),
    onSaveAs: vi.fn(),
    onCopyPrompt: vi.fn(),
    onPaste: vi.fn(),
    onAnswer: vi.fn(),
    ...over,
  }
}

let root: Root | null = null
let host: HTMLElement
async function mount(p: LessonListProps) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  await settle(() => root!.render(<LessonList {...p} />))
}
afterEach(() => {
  act(() => root?.unmount())
  root = null
})
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)

describe('LessonList', () => {
  it('shows the title with the unsaved mark, the opening note, the steps, notes, problems and the current step', () => {
    const out = renderToStaticMarkup(<LessonList {...props()} />)
    expect(out).toContain('The Exodus')
    expect(out).toContain('•')
    expect(out).toContain('Bring the handout.')
    expect(out).toContain('Exodus 14:21-31')
    expect(out).toContain('🗺')
    expect(out).toContain('Ask who remembers.')
    expect(out).toContain('title="Exodus has only 40 chapters"')
    expect(out).toMatch(/class="lesson-step[^"]*is-current/)
    for (const b of ['New', 'Open…', 'Save', 'Save As…', 'Copy AI prompt', 'Paste lesson']) expect(out).toContain(`>${b}</button>`)
  })

  it('says what to do with no lesson', () => {
    const out = renderToStaticMarkup(<LessonList {...props({ kept: null, labels: [], problems: [], current: null, selected: [] })} />)
    expect(out).toContain('No lesson open. Click <strong>New</strong>, <strong>Open…</strong> or <strong>Paste lesson</strong>')
  })

  it('asks before replacing unsaved changes', async () => {
    const p = props({ asking: 'The Exodus' })
    await mount(p)
    expect(host.textContent).toContain('Save changes to "The Exodus"?')
    await settle(() => button("Don't save")!.click())
    expect(p.onAnswer).toHaveBeenCalledWith('discard')
  })

  it('passes clicks with their keys, and runs the buttons', async () => {
    const p = props()
    await mount(p)
    const steps = host.querySelectorAll<HTMLButtonElement>('.lesson-step__open')
    await settle(() => steps[2].dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    expect(p.onClick).toHaveBeenCalledWith(2, { ctrl: true, shift: false })
    await settle(() => button('Copy AI prompt')!.click())
    expect(p.onCopyPrompt).toHaveBeenCalled()
  })

  it('edits a note in place: Enter keeps, Esc cancels', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    const box = host.querySelector<HTMLInputElement>('.lesson-step input')!
    await settle(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'New note')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(p.onNote).toHaveBeenCalledWith(0, 'New note')
  })

  it('renames on double-click', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector('.lesson__title')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    const box = host.querySelector<HTMLInputElement>('.lesson__head input')!
    await settle(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'Exodus 14')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(p.onRename).toHaveBeenCalledWith('Exodus 14')
  })

  it('moves a dragged step', async () => {
    const p = props()
    await mount(p)
    const items = host.querySelectorAll('.lesson-step')
    await settle(() => items[0].dispatchEvent(new Event('dragstart', { bubbles: true })))
    await settle(() => items[2].dispatchEvent(new Event('drop', { bubbles: true })))
    expect(p.onMove).toHaveBeenCalledWith(0, 2)
  })
})

describe('LessonNoteStrip', () => {
  it('shows the step number and note, End of lesson at the last step, and a problem instead of the note', () => {
    expect(renderToStaticMarkup(<LessonNoteStrip number={3} count={8} note="Ask why." problem={null} />)).toContain('Step 3 of 8')
    expect(renderToStaticMarkup(<LessonNoteStrip number={3} count={8} note="Ask why." problem={null} />)).toContain('Ask why.')
    expect(renderToStaticMarkup(<LessonNoteStrip number={8} count={8} note="" problem={null} />)).toContain('End of lesson')
    const bad = renderToStaticMarkup(<LessonNoteStrip number={2} count={8} note="Note" problem="Map not found" />)
    expect(bad).toContain('⚠')
    expect(bad).not.toContain('Note<')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/renderer/LessonList.test.tsx`
Expected: FAIL, the modules cannot be found.

- [ ] **Step 3: Write the components**

`src/renderer/src/control/LessonNoteStrip.tsx`:

```tsx
interface Props {
  /** 1-based. */
  number: number
  count: number
  note: string
  problem: string | null
}

/** Above the reading text, in this window only: where you are in the lesson, and the step's private note. */
export function LessonNoteStrip({ number, count, note, problem }: Props) {
  return (
    <div className="lesson-strip" role="status">
      <strong>
        Step {number} of {count}
        {number === count ? ' · End of lesson' : ''}
      </strong>
      {problem ? <span className="warn"> ⚠ {problem}</span> : note && <span className="lesson-strip__note"> {note}</span>}
    </div>
  )
}
```

`src/renderer/src/control/LessonList.tsx`:

```tsx
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { KeptLesson } from '../../../shared/lesson'
import type { ClickMods } from './SelectableList'

export interface LessonListProps {
  kept: KeptLesson | null
  labels: string[]
  problems: (string | null)[]
  current: number | null
  selected: number[]
  error: string | null
  notice: string | null
  asking: string | null
  onClick(index: number, mods: ClickMods): void
  onContext(index: number): void
  onDelete(): void
  onMove(from: number, to: number): void
  onNote(index: number | null, note: string): void
  onRename(title: string): void
  onNew(): void
  onOpen(): void
  onSave(): void
  onSaveAs(): void
  onCopyPrompt(): void
  onPaste(): void
  onAnswer(answer: 'save' | 'discard' | 'cancel'): void
}

/** A one-line text box: Enter keeps, Esc cancels. Its keys never reach the study window's shortcuts. */
function InlineEdit({ value, label, onDone }: { value: string; label: string; onDone(text: string | null): void }) {
  const [text, setText] = useState(value)
  // Enter or Esc, then the blur that follows, must finish only once.
  const done = useRef(false)
  const finish = (result: string | null) => {
    if (done.current) return
    done.current = true
    onDone(result)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation()
    if (e.key === 'Enter') finish(text)
    else if (e.key === 'Escape') finish(null)
  }
  return (
    <input className="lesson__edit" aria-label={label} autoFocus value={text} onChange={e => setText(e.target.value)} onKeyDown={onKeyDown} onBlur={() => finish(text)} />
  )
}

/** The Lesson tab: the open lesson's steps, the file buttons, and the save-changes question. */
export function LessonList(p: LessonListProps) {
  const [renaming, setRenaming] = useState(false)
  // The note being edited: a step index, 'opening', or null.
  const [editing, setEditing] = useState<number | 'opening' | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; index: number } | null>(null)
  const dragFrom = useRef<number | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const steps = p.kept?.lesson.steps ?? []

  // The step being taught stays in view.
  useEffect(() => {
    if (p.current === null) return
    listRef.current?.children[p.current]?.scrollIntoView?.({ block: 'nearest' })
  }, [p.current])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [menu])

  const finishNote = (index: number | null, text: string | null) => {
    setEditing(null)
    if (text !== null) p.onNote(index, text)
  }
  const openMenu = (e: MouseEvent, index: number) => {
    e.preventDefault()
    p.onContext(index)
    setMenu({ x: e.clientX, y: e.clientY, index })
  }
  const onListKey = (e: KeyboardEvent) => {
    if (e.key === 'Delete' && p.selected.length > 0) {
      e.preventDefault()
      p.onDelete()
    }
  }

  return (
    <section className="list lesson">
      <div className="lesson__head">
        {renaming && p.kept ? (
          <InlineEdit
            value={p.kept.lesson.title}
            label="Lesson title"
            onDone={t => {
              setRenaming(false)
              if (t !== null) p.onRename(t)
            }}
          />
        ) : (
          <h3 className="panel__title lesson__title" title="Double-click to rename" onDoubleClick={() => p.kept && setRenaming(true)}>
            {p.kept ? p.kept.lesson.title : 'Lesson'}
            {p.kept?.dirty && <span className="lesson__dirty"> •</span>}
          </h3>
        )}
      </div>
      {p.asking !== null ? (
        <div className="button-row confirm-row">
          <span>{`Save changes to "${p.asking}"?`}</span>
          <button type="button" className="btn" onClick={() => p.onAnswer('save')}>
            Save
          </button>
          <button type="button" className="btn" onClick={() => p.onAnswer('discard')}>
            Don't save
          </button>
          <button type="button" className="btn" onClick={() => p.onAnswer('cancel')}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="button-row lesson__buttons">
          <button type="button" className="btn" onClick={p.onNew}>
            New
          </button>
          <button type="button" className="btn" onClick={p.onOpen}>
            Open…
          </button>
          <button type="button" className="btn" disabled={!p.kept} onClick={p.onSave}>
            Save
          </button>
          <button type="button" className="btn" disabled={!p.kept} onClick={p.onSaveAs}>
            Save As…
          </button>
          <button type="button" className="btn" onClick={p.onCopyPrompt}>
            Copy AI prompt
          </button>
          <button type="button" className="btn" onClick={p.onPaste}>
            Paste lesson
          </button>
        </div>
      )}
      {p.error && <p className="error-text">{p.error}</p>}
      {p.notice && <p className="muted">{p.notice}</p>}
      {!p.kept ? (
        <p className="muted">
          No lesson open. Click <strong>New</strong>, <strong>Open…</strong> or <strong>Paste lesson</strong>, or use{' '}
          <strong>Add to lesson</strong> while you read.
        </p>
      ) : (
        <>
          {editing === 'opening' ? (
            <InlineEdit value={p.kept.lesson.opening} label="Lesson note" onDone={t => finishNote(null, t)} />
          ) : (
            p.kept.lesson.opening && (
              <p className="lesson__opening muted" title="Click to edit" onClick={() => setEditing('opening')}>
                {p.kept.lesson.opening}
              </p>
            )
          )}
          <ol className="selectable lesson__steps" ref={listRef} tabIndex={0} role="listbox" aria-multiselectable="true" onKeyDown={onListKey}>
            {steps.map((s, i) => {
              const cls = ['lesson-step', p.selected.includes(i) && 'is-selected', p.current === i && 'is-current'].filter(Boolean).join(' ')
              return (
                <li
                  key={i}
                  className={cls}
                  role="option"
                  aria-selected={p.selected.includes(i)}
                  draggable
                  onDragStart={() => (dragFrom.current = i)}
                  onDragOver={e => e.preventDefault()}
                  onDrop={() => {
                    if (dragFrom.current !== null && dragFrom.current !== i) p.onMove(dragFrom.current, i)
                    dragFrom.current = null
                  }}
                >
                  <button
                    type="button"
                    className="link-btn lesson-step__open"
                    onClick={e => p.onClick(i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
                    onContextMenu={e => openMenu(e, i)}
                  >
                    <span className="lesson-step__num">{i + 1}.</span> {s.kind === 'map' && '🗺 '}
                    {p.labels[i]}
                  </button>
                  {p.problems[i] && (
                    <span className="warn" title={p.problems[i] ?? undefined}>
                      ⚠
                    </span>
                  )}
                  {editing === i ? (
                    <InlineEdit value={s.note} label="Step note" onDone={t => finishNote(i, t)} />
                  ) : (
                    s.note && (
                      <span className="lesson-step__note muted" title="Click to edit" onClick={() => setEditing(i)}>
                        {s.note}
                      </span>
                    )
                  )}
                </li>
              )
            })}
          </ol>
        </>
      )}
      {menu && (
        <div className="context-menu" style={{ left: menu.x, top: menu.y }} role="menu" onMouseDown={e => e.stopPropagation()}>
          <button
            type="button"
            role="menuitem"
            autoFocus
            onClick={() => {
              setEditing(menu.index)
              setMenu(null)
            }}
          >
            {steps[menu.index]?.note ? 'Edit note' : 'Add note'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null)
              p.onDelete()
            }}
          >
            Delete
          </button>
        </div>
      )}
    </section>
  )
}
```

Note: an opening note can only be added through the file (or a chatbot); in the app it can be changed once it exists. The spec asks for no more.

`src/renderer/src/control/control.css`, append (use the file's existing variables; check neighbouring rules such as `.selectable` and `.confirm-row` for names):

```css
.lesson__head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lesson__title {
  cursor: text;
}

.lesson__buttons {
  flex-wrap: wrap;
}

.lesson__opening,
.lesson-step__note {
  display: block;
  font-size: 0.85em;
  white-space: pre-wrap;
  cursor: text;
}

.lesson-step.is-current {
  background: var(--accent-soft, rgba(37, 99, 235, 0.12));
  border-radius: 4px;
}

.lesson-step__num {
  opacity: 0.7;
}

.lesson-strip {
  padding: 4px 10px;
  font-size: 0.9em;
  border-bottom: 1px solid var(--border, #ccc);
  white-space: pre-wrap;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/renderer/LessonList.test.tsx`
Expected: PASS.

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add src/renderer/src/control/LessonList.tsx src/renderer/src/control/LessonNoteStrip.tsx src/renderer/src/control/control.css tests/renderer/LessonList.test.tsx
git commit -m "feat: the Lesson tab and the note strip"
```

---

### Task 6: The Settings choice and the lesson keys

**Files:**
- Modify: `src/shared/studyPrefs.ts`, `src/renderer/src/control/SettingsDialog.tsx`, `src/renderer/src/control/keys.ts`, `src/renderer/src/control/ControlScreen.tsx` (only the `SettingsDialog` props)
- Test: `tests/shared/studyPrefs.test.ts`, `tests/renderer/SettingsDialog.test.tsx`, `tests/renderer/keys.test.ts`

**Interfaces:**
- Produces: `StudyPrefs.lessonKeys: boolean` (default `true`); `SettingsDialog` props `lessonKeys: boolean`, `onLessonKeys(on: boolean): void`; `KeyAction` gains `{ type: 'lessonStep'; dir: 1 | -1 }`; `KeyInfo` gains `lessonKeys?: boolean` ("Page Down / Page Up step a lesson now": the setting is on, the user is presenting, and the lesson has steps).

- [ ] **Step 1: Write the failing tests**

Add to `tests/shared/studyPrefs.test.ts` (inside its `describe`):

```ts
  it('lets Page Down / Page Up step a lesson by default, and keeps a saved choice', () => {
    expect(DEFAULT_STUDY_PREFS.lessonKeys).toBe(true)
    expect(normalizeStudyPrefs({}).lessonKeys).toBe(true)
    expect(normalizeStudyPrefs({ lessonKeys: false }).lessonKeys).toBe(false)
    expect(normalizeStudyPrefs({ lessonKeys: 'no' }).lessonKeys).toBe(true)
  })
```

Add to `tests/renderer/keys.test.ts`:

```ts
describe('lesson keys', () => {
  const k = (key: string, more: Partial<KeyInfo> = {}) => keyToAction({ key, ctrlKey: false, inputFocused: false, ...more })

  it('N and P step a lesson, but not while typing', () => {
    expect(k('n')).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('N')).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('p')).toEqual({ type: 'lessonStep', dir: -1 })
    expect(k('n', { inputFocused: true })).toBeNull()
  })

  it('Page Down / Page Up step only when lesson keys are on and nothing is being typed', () => {
    expect(k('PageDown', { lessonKeys: true })).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('PageUp', { lessonKeys: true })).toEqual({ type: 'lessonStep', dir: -1 })
    expect(k('PageDown')).toEqual({ type: 'scroll', cmd: { kind: 'pageDown' } })
    expect(k('PageDown', { lessonKeys: true, inputFocused: true, typing: true })).toEqual({ type: 'scroll', cmd: { kind: 'pageDown' } })
  })
})
```

(import `KeyInfo` from the keys module if the test file does not already).

Add to `tests/renderer/SettingsDialog.test.tsx`, following its existing render pattern (pass `lessonKeys` and `onLessonKeys` to every existing render too):

```tsx
  it('has the lesson keys choice', () => {
    const out = renderToStaticMarkup(
      <SettingsDialog clicks={DEFAULT_STUDY_PREFS.clicks} autoContinue={false} lessonKeys onClicks={() => {}} onAutoContinue={() => {}} onLessonKeys={() => {}} onClose={() => {}} />,
    )
    expect(out).toContain('<h3>Lessons</h3>')
    expect(out).toContain('Page Down / Page Up step through a lesson while presenting')
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/shared/studyPrefs.test.ts tests/renderer/keys.test.ts tests/renderer/SettingsDialog.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement**

`src/shared/studyPrefs.ts`: add to `StudyPrefs`

```ts
  /** Page Down / Page Up step through a lesson while presenting. */
  lessonKeys: boolean
```

to `DEFAULT_STUDY_PREFS`: `lessonKeys: true,` and to `normalizeStudyPrefs`'s returned object: `lessonKeys: typeof r.lessonKeys === 'boolean' ? r.lessonKeys : D.lessonKeys,`.

`src/renderer/src/control/keys.ts`: add `| { type: 'lessonStep'; dir: 1 | -1 }` to `KeyAction`; add to `KeyInfo`:

```ts
  /** Page Down / Page Up step through a lesson now (the setting is on, presenting, and the lesson has steps). */
  lessonKeys?: boolean
```

and in `keyToAction` replace the two PageUp/PageDown lines with:

```ts
  const typing = k.typing ?? k.inputFocused
  if (k.key === 'PageUp') return k.lessonKeys && !typing ? { type: 'lessonStep', dir: -1 } : scroll('pageUp')
  if (k.key === 'PageDown') return k.lessonKeys && !typing ? { type: 'lessonStep', dir: 1 } : scroll('pageDown')
```

and in the `switch` add:

```ts
    case 'n':
    case 'N':
      return { type: 'lessonStep', dir: 1 }
    case 'p':
    case 'P':
      return { type: 'lessonStep', dir: -1 }
```

`ControlScreen`'s key handler must treat the new action as "do nothing" until Task 9 wires it: right after `if (!action) return`, add `if (action.type === 'lessonStep') return`. Without it, the final `else` (Blank) would run for N and P.

`src/renderer/src/control/SettingsDialog.tsx`: add `lessonKeys: boolean` and `onLessonKeys(on: boolean): void` to `Props` and the destructuring, and after the Audio checkbox:

```tsx
        <h3>Lessons</h3>
        <label className="settings__check">
          <input type="checkbox" checked={lessonKeys} onChange={e => onLessonKeys(e.target.checked)} /> Page Down / Page Up step
          through a lesson while presenting
        </label>
```

In `ControlScreen`, pass `lessonKeys={prefs.lessonKeys}` and `onLessonKeys={on => updatePrefs({ lessonKeys: on })}` to `SettingsDialog`.

- [ ] **Step 4: Run the tests, typecheck, full suite**

Run: `npx vitest run tests/shared/studyPrefs.test.ts tests/renderer/keys.test.ts tests/renderer/SettingsDialog.test.tsx tests/renderer/SettingsStudy.test.tsx`, then `npm run typecheck` and `npm test`.
Expected: PASS. (`SettingsStudy`'s audio test takes the first checkbox in Settings; the new one comes after it.)

- [ ] **Step 5: Commit**

```bash
git add src/shared/studyPrefs.ts src/renderer/src/control/keys.ts src/renderer/src/control/SettingsDialog.tsx src/renderer/src/control/ControlScreen.tsx tests/shared/studyPrefs.test.ts tests/renderer/keys.test.ts tests/renderer/SettingsDialog.test.tsx
git commit -m "feat: N, P and a Settings choice for Page Down / Page Up in lessons"
```

---

### Task 7: The `useLessonFiles` hook

**Files:**
- Create: `src/renderer/src/control/useLessonFiles.ts`
- Test: `tests/renderer/useLessonFiles.test.tsx`

**Interfaces:**
- Consumes: Task 3 API methods; Task 4 `LessonControl`; Task 1 `parseLesson`, `formatLesson`, `extractLessonText`, `titleFromPath`, `UNTITLED`; Task 2 `emptyLesson`; `lessonPrompt`.
- Produces:
  ```ts
  export type LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile' | 'readClipboardText' | 'writeClipboardText'>
  export interface LessonFiles {
    error: string | null
    notice: string | null
    asking: string | null
    newLesson(): void
    open(): void
    paste(): void
    save(): Promise<boolean>
    saveAs(): Promise<boolean>
    copyPrompt(): void
    answer(answer: 'save' | 'discard' | 'cancel'): void
  }
  /** forSave turns the lesson into what is written (found maps under their catalog titles). */
  export function useLessonFiles(api: LessonFilesApi, lesson: LessonControl, mapTitles: string[], forSave: (l: Lesson) => Lesson): LessonFiles
  ```

- [ ] **Step 1: Write the failing test**

`tests/renderer/useLessonFiles.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useLesson } from '../../src/renderer/src/control/useLesson'
import { useLessonFiles, type LessonFilesApi } from '../../src/renderer/src/control/useLessonFiles'
import type { KeptLesson } from '../../src/shared/lesson'
import { renderHook, settle } from '../helpers/renderHook'

const SAVED: KeptLesson = { lesson: { title: 'Ruth', opening: '', steps: [{ kind: 'passage', text: 'ruth 1:16', note: '' }] }, path: 'C:\\Ruth.txt', dirty: false }

function fakeApi(over: Partial<LessonFilesApi> = {}): LessonFilesApi {
  return {
    openLessonFile: vi.fn(async () => ({ kind: 'ok' as const, path: 'C:\\L\\Jonah.txt', text: 'jonah 1:1\n> Ask where Tarshish is.' })),
    saveLessonFile: vi.fn(async (path: string | null) => ({ kind: 'saved' as const, path: path ?? 'C:\\L\\New.txt' })),
    readClipboardText: vi.fn(async () => 'Sure!\n```\nLesson: Esther\nesther 4:14\n```'),
    writeClipboardText: vi.fn(async () => {}),
    ...over,
  }
}

async function setup(kept: KeptLesson | null, api = fakeApi()) {
  const hook = renderHook(() => {
    const lesson = useLesson(async () => kept, () => {})
    const files = useLessonFiles(api, lesson, ['The Exodus and Conquest of Canaan'], l => l)
    return { lesson, files }
  })
  await settle()
  return { hook, api }
}

describe('useLessonFiles', () => {
  it('opens a file, titled by its name, saved and with no question when nothing is unsaved', async () => {
    const { hook } = await setup(SAVED)
    await settle(() => hook.current.files.open())
    expect(hook.current.lesson.kept).toEqual({
      lesson: { title: 'Jonah', opening: '', steps: [{ kind: 'passage', text: 'jonah 1:1', note: 'Ask where Tarshish is.' }] },
      path: 'C:\\L\\Jonah.txt',
      dirty: false,
    })
  })

  it('asks before replacing unsaved changes; Cancel keeps them', async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    await settle(() => hook.current.files.open())
    expect(hook.current.files.asking).toBe('Ruth')
    expect(api.openLessonFile).not.toHaveBeenCalled()
    await settle(() => hook.current.files.answer('cancel'))
    expect(hook.current.files.asking).toBeNull()
    expect(hook.current.lesson.kept!.lesson.title).toBe('Ruth')
  })

  it("Don't save goes on; Save saves first, then goes on", async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    await settle(() => hook.current.files.newLesson())
    await settle(() => hook.current.files.answer('save'))
    expect(api.saveLessonFile).toHaveBeenCalledWith('C:\\Ruth.txt', 'Ruth', expect.stringContaining('ruth 1:16'))
    expect(hook.current.lesson.kept).toEqual({ lesson: { title: 'Untitled lesson', opening: '', steps: [] }, path: null, dirty: false })
  })

  it('a failed save keeps the lesson and says why', async () => {
    const api = fakeApi({ saveLessonFile: vi.fn(async () => ({ kind: 'error' as const, message: 'Could not save the file: disk full' })) })
    const { hook } = await setup({ ...SAVED, dirty: true }, api)
    await settle(() => hook.current.files.newLesson())
    await settle(() => hook.current.files.answer('save'))
    expect(hook.current.lesson.kept!.lesson.title).toBe('Ruth')
    expect(hook.current.files.error).toBe('Could not save the file: disk full')
  })

  it('pastes the code block of a chatbot answer as a new unsaved lesson', async () => {
    const { hook } = await setup(null)
    await settle(() => hook.current.files.paste())
    expect(hook.current.lesson.kept).toEqual({ lesson: { title: 'Esther', opening: '', steps: [{ kind: 'passage', text: 'esther 4:14', note: '' }] }, path: null, dirty: true })
  })

  it('says when the clipboard has no text', async () => {
    const { hook } = await setup(null, fakeApi({ readClipboardText: vi.fn(async () => '  ') }))
    await settle(() => hook.current.files.paste())
    expect(hook.current.files.error).toBe('The clipboard has no text to paste.')
    expect(hook.current.lesson.kept).toBeNull()
  })

  it('Save As asks even when the lesson has a file, and marks it saved', async () => {
    const { hook, api } = await setup({ ...SAVED, dirty: true })
    let ok = false
    await settle(async () => (ok = await hook.current.files.saveAs()))
    expect(ok).toBe(true)
    expect(api.saveLessonFile).toHaveBeenCalledWith(null, 'Ruth', expect.any(String))
    expect(hook.current.lesson.kept).toMatchObject({ path: 'C:\\L\\New.txt', dirty: false })
  })

  it('copies the AI prompt and says what to do next', async () => {
    const { hook, api } = await setup(null)
    await settle(() => hook.current.files.copyPrompt())
    expect(api.writeClipboardText).toHaveBeenCalledWith(expect.stringContaining('- The Exodus and Conquest of Canaan'))
    expect(hook.current.files.notice).toBe('Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/renderer/useLessonFiles.test.tsx`
Expected: FAIL, the module cannot be found.

- [ ] **Step 3: Write `src/renderer/src/control/useLessonFiles.ts`**

```ts
import { useRef, useState } from 'react'
import { lessonPrompt } from '../../../shared/aiPrompt'
import type { ControlApi } from '../../../shared/api'
import { extractLessonText, formatLesson, parseLesson, titleFromPath, type Lesson } from '../../../shared/lesson'
import { emptyLesson } from '../../../shared/lessonEdit'
import type { LessonControl } from './useLesson'

export type LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile' | 'readClipboardText' | 'writeClipboardText'>

export interface LessonFiles {
  error: string | null
  notice: string | null
  asking: string | null
  newLesson(): void
  open(): void
  paste(): void
  save(): Promise<boolean>
  saveAs(): Promise<boolean>
  copyPrompt(): void
  answer(answer: 'save' | 'discard' | 'cancel'): void
}

const COPIED = 'Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.'

/** New, Open…, Save, Save As…, Paste lesson and Copy AI prompt, asking first before unsaved changes are replaced. */
export function useLessonFiles(api: LessonFilesApi, lesson: LessonControl, mapTitles: string[], forSave: (l: Lesson) => Lesson): LessonFiles {
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [asking, setAsking] = useState<string | null>(null)
  const pending = useRef<(() => Promise<void>) | null>(null)

  const write = async (path: string | null): Promise<boolean> => {
    const k = lesson.kept
    if (!k) return false
    const r = await api.saveLessonFile(path, k.lesson.title, formatLesson(forSave(k.lesson)))
    if (r.kind === 'saved') {
      lesson.markSaved(r.path)
      setError(null)
      return true
    }
    if (r.kind === 'error') setError(r.message)
    return false
  }

  // Replacing the open lesson: ask first when it has unsaved changes.
  const replaceWith = (action: () => Promise<void>) => {
    setNotice(null)
    if (lesson.kept?.dirty) {
      pending.current = action
      setAsking(lesson.kept.lesson.title)
      return
    }
    void action()
  }

  const openFile = async () => {
    const r = await api.openLessonFile()
    if (r.kind === 'canceled') return
    if (r.kind === 'error') {
      setError(r.message)
      return
    }
    setError(null)
    lesson.replace({ lesson: parseLesson(r.text, titleFromPath(r.path)), path: r.path, dirty: false })
  }

  const pasteText = async () => {
    const text = await api.readClipboardText()
    if (!text.trim()) {
      setError('The clipboard has no text to paste.')
      return
    }
    setError(null)
    lesson.replace({ lesson: parseLesson(extractLessonText(text)), path: null, dirty: true })
  }

  return {
    error,
    notice,
    asking,
    newLesson: () =>
      replaceWith(async () => {
        setError(null)
        lesson.replace({ lesson: emptyLesson(), path: null, dirty: false })
      }),
    open: () => replaceWith(openFile),
    paste: () => replaceWith(pasteText),
    save: () => write(lesson.kept?.path ?? null),
    saveAs: () => write(null),
    copyPrompt: () => {
      void api.writeClipboardText(lessonPrompt(mapTitles)).then(() => setNotice(COPIED))
    },
    answer: a => {
      const action = pending.current
      pending.current = null
      setAsking(null)
      if (!action || a === 'cancel') return
      if (a === 'discard') {
        void action()
        return
      }
      void write(lesson.kept?.path ?? null).then(ok => {
        if (ok) void action()
      })
    },
  }
}
```

Watch out: `write` reads `lesson.kept` from the render it was created in; after `markSaved` the pending action runs `lesson.replace`, which uses the hook's live values, so this is safe. If a test shows stale values, read through a ref (`const lessonRef = useRef(lesson); lessonRef.current = lesson`) and use `lessonRef.current` inside the async functions.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run tests/renderer/useLessonFiles.test.tsx`
Expected: PASS.

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add src/renderer/src/control/useLessonFiles.ts tests/renderer/useLessonFiles.test.tsx
git commit -m "feat: open, save, paste and copy the AI prompt for lessons"
```

---

### Task 8: The Lesson tab replaces the Imported list

**Files:**
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/ListTabs.tsx`, `src/main/userDb.ts`, `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/shared/types.ts`, `src/preload/index.ts`, `src/shared/importList.ts`, `tests/helpers/fakeControlApi.ts`, `tests/renderer/SearchPanel.test.tsx`, `tests/shared/importList.test.ts`, `tests/main/userDbLesson.test.ts`
- Delete: `src/renderer/src/control/ImportedList.tsx`, `tests/renderer/ImportedList.test.tsx`, `tests/main/userDbImported.test.ts`
- Test: `tests/renderer/LessonStudy.test.tsx` (new), `tests/main/userDbLesson.test.ts`

**Interfaces:**
- Consumes: Tasks 1–7.
- Produces: `ListTab = 'lesson' | 'recent'`; in `ControlScreen`: `lesson` (`useLesson(() => api().getLesson(), k => void api().setLesson(k))`), `lessonFiles` (`useLessonFiles(api(), lesson, mapTitles, l => withCatalogTitles(l, maps ?? []))`), `lessonLabels`, `lessonProblems` (memoized `(string | null)[]`), used again by Task 9.

- [ ] **Step 1: Write the failing tests**

Add to `tests/main/userDbLesson.test.ts`:

```ts
describe('moving the Imported list over', () => {
  // An older version's database: the imported table with rows, no lesson.
  function oldDb(lines: string[], lesson?: string) {
    const path = newPath()
    const raw = new Database(path)
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    raw.exec('CREATE TABLE imported (position INTEGER PRIMARY KEY, input TEXT NOT NULL)')
    lines.forEach((l, i) => raw.prepare('INSERT INTO imported (position, input) VALUES (?, ?)').run(i, l))
    if (lesson) raw.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('lesson', lesson)
    raw.close()
    return path
  }
  const hasImported = (path: string) => {
    const raw = new Database(path)
    const row = raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'imported'").get()
    raw.close()
    return row !== undefined
  }

  it('turns the imported lines into a lesson called Imported list, and drops the table', () => {
    const path = oldDb(['jn 3:16', 'ps 23'])
    expect(open(path).getLesson()).toEqual({
      lesson: { title: 'Imported list', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16', note: '' }, { kind: 'passage', text: 'ps 23', note: '' }] },
      path: null,
      dirty: false,
    })
    opened.pop()!.close()
    expect(hasImported(path)).toBe(false)
  })

  it('leaves a kept lesson alone, and still drops the table', () => {
    const kept = JSON.stringify(KEPT)
    const path = oldDb(['jn 3:16'], kept)
    expect(open(path).getLesson()).toEqual(KEPT)
    opened.pop()!.close()
    expect(hasImported(path)).toBe(false)
  })

  it('makes no lesson from an empty imported list', () => {
    expect(open(oldDb([])).getLesson()).toBeNull()
  })
})
```

(add `import Database from 'better-sqlite3'` at the top.)

`tests/renderer/LessonStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeptLesson } from '../../src/shared/lesson'
import { all, button, click, closeStudyWindow, find, openStudyWindow } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const KEPT: KeptLesson = {
  lesson: { title: 'Psalms', opening: '', steps: [{ kind: 'passage', text: 'ps 23', note: 'Read slowly.' }, { kind: 'passage', text: 'ps 999', note: '' }] },
  path: null,
  dirty: false,
}

describe('the Lesson tab', () => {
  it('replaces Imported and shows the kept lesson with problems marked', async () => {
    await openStudyWindow({ getLesson: vi.fn(async () => KEPT) })
    const tabs = all('.list-tab').map(t => t.textContent)
    expect(tabs).toEqual(['Lesson', 'Recent'])
    expect(find('.lesson')!.textContent).toContain('Psalms')
    expect(find('.lesson')!.textContent).toContain('Psalm 23')
    expect(all('.lesson .warn')).toHaveLength(1)
  })

  it('saves each change to the kept lesson', async () => {
    const api = await openStudyWindow({ getLesson: vi.fn(async () => KEPT) })
    await click(all('.lesson-step__open')[1], { ctrlKey: true })
    await settle(() => find('.lesson__steps')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })))
    expect(api.setLesson).toHaveBeenLastCalledWith(expect.objectContaining({ dirty: true, lesson: expect.objectContaining({ steps: [KEPT.lesson.steps[0]] }) }))
  })

  it('opens a lesson file', async () => {
    const api = await openStudyWindow({
      openLessonFile: vi.fn(async () => ({ kind: 'ok' as const, path: 'C:\\Jonah.txt', text: 'jonah 1:1' })),
    })
    await click(button('Open…'))
    expect(api.openLessonFile).toHaveBeenCalled()
    expect(find('.lesson')!.textContent).toContain('Jonah')
  })
})
```

Before relying on the exact labels (`Psalm 23`), check what `parseReferences('ps 23', index)` labels with the fixture Bible the fake API serves (`tests/helpers/fakeControlApi.ts` `COUNTS`), and adjust the expected text. Make sure the fixture has Psalm 23 and `ps 999` is an error; if Psalm 23 is missing from the fixture, use a chapter it has.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/main/userDbLesson.test.ts tests/renderer/LessonStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Move the Imported list over in the user database, and remove it**

In `src/main/userDb.ts`:
- Remove the `CREATE TABLE IF NOT EXISTS imported (...)` statement from `SCHEMA`.
- Remove `setImported`, `listImported`, `clearImported`, `removeImported` (and the `removeIndices` import if it is now unused).
- In `connect`, after `db.exec(SCHEMA)`, call `moveImportedList(db)`, defined below `connect`:

```ts
/** Older versions kept one imported verse list; it becomes the open lesson, once. */
function moveImportedList(db: Database.Database): void {
  const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'imported'").get()
  if (!table) return
  db.transaction(() => {
    const kept = db.prepare('SELECT 1 FROM settings WHERE key = ?').get('lesson')
    const lines = (db.prepare('SELECT input FROM imported ORDER BY position').all() as { input: string }[]).map(r => r.input)
    if (!kept && lines.length > 0) {
      const lesson: KeptLesson = {
        lesson: { title: 'Imported list', opening: '', steps: lines.map(text => ({ kind: 'passage', text, note: '' })) },
        path: null,
        dirty: false,
      }
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('lesson', JSON.stringify(lesson))
    }
    db.exec('DROP TABLE imported')
  })()
}
```

- [ ] **Step 4: Remove the old import plumbing**

- `src/shared/ipc.ts`: remove `importList`, `listImported`, `clearImported`, `removeImported`.
- `src/shared/api.ts`: remove the same four methods and the `ImportResult` import.
- `src/shared/types.ts`: remove `ImportResult`.
- `src/preload/index.ts`: remove the four entries.
- `src/main/ipc.ts`: remove the `IPC.importList` handler and the three `*Imported` handlers, and imports that become unused (`parseImportText`, `IMPORT_MAX_BYTES`, `decodeTextFile` if unused, `ImportResult`).
- `src/shared/importList.ts`: remove `parseImportText` (nothing uses it now); keep `IMPORT_LIMIT`, `IMPORT_MAX_BYTES`, `decodeTextFile`. In `tests/shared/importList.test.ts`, remove the `parseImportText` tests and keep the `decodeTextFile` ones.
- `tests/helpers/fakeControlApi.ts`: remove the four entries.
- Delete `src/renderer/src/control/ImportedList.tsx`, `tests/renderer/ImportedList.test.tsx`, `tests/main/userDbImported.test.ts`.

- [ ] **Step 5: Wire the Lesson tab in `ControlScreen`**

`src/renderer/src/control/ListTabs.tsx`:

```ts
export type ListTab = 'lesson' | 'recent'

const TABS: { id: ListTab; label: string }[] = [
  { id: 'lesson', label: 'Lesson' },
  { id: 'recent', label: 'Recent' },
]
```

In `src/renderer/src/control/ControlScreen.tsx`:
- Remove the `ImportedList` import, the `imported` and `importError` state, `importList`, `clearImported`, `importProblems`, and `a.listImported()` in the start-up effect.
- The list selection only concerns Recent now: replace `listSel` (`{ list, sel }`) with `const [recentSel, setRecentSel] = useState<ListSelection>(EMPTY_SELECTION)`; `resetListSel = () => setRecentSel(EMPTY_SELECTION)`; `recentSelected = recentSel.selected`; `clickList`, `contextList` and `deleteFromList` work on Recent only (drop their `list` argument).
- `useState<ListTab>('lesson')` for the tab.
- Add, after `maps` is defined:

```tsx
  const lesson = useLesson(
    () => api().getLesson(),
    kept => void api().setLesson(kept),
  )
  const mapTitles = useMemo(() => (maps ?? []).map(m => m.title), [maps])
  const lessonFiles = useLessonFiles(api(), lesson, mapTitles, l => withCatalogTitles(l, maps ?? []))
  const lessonSteps = lesson.kept?.lesson.steps ?? []
  const lessonLabels = useMemo(() => lessonSteps.map(s => stepLabel(s, index, maps ?? [])), [lessonSteps, index, maps])
  const lessonProblems = useMemo(
    () => lessonSteps.map(s => (index && (s.kind === 'passage' || maps) ? stepProblem(s, index, maps ?? []) : null)),
    [lessonSteps, index, maps],
  )
```

(map steps are only checked once the catalog has loaded; with an unreadable catalog, `maps` stays null, and map steps show no ⚠.)

- Replace the `ImportedList` element with:

```tsx
            {listTab === 'lesson' ? (
              <LessonList
                kept={lesson.kept}
                labels={lessonLabels}
                problems={lessonProblems}
                current={lesson.current}
                selected={lesson.selection.selected}
                error={lessonFiles.error}
                notice={lessonFiles.notice}
                asking={lessonFiles.asking}
                onClick={(i, mods) => {
                  const target = lesson.click(i, mods)
                  if (target !== null) goToStep(target)
                }}
                onContext={lesson.context}
                onDelete={lesson.removeSelected}
                onMove={lesson.move}
                onNote={lesson.setNote}
                onRename={lesson.rename}
                onNew={lessonFiles.newLesson}
                onOpen={lessonFiles.open}
                onSave={() => void lessonFiles.save()}
                onSaveAs={() => void lessonFiles.saveAs()}
                onCopyPrompt={lessonFiles.copyPrompt}
                onPaste={lessonFiles.paste}
                onAnswer={lessonFiles.answer}
              />
            ) : (
```

- For this task, `goToStep` opens a passage step the way an Imported line did, and nothing else yet (Task 9 adds maps, sending and the strip):

```tsx
  const goToStep = (i: number) => {
    const step = lesson.kept?.lesson.steps[i]
    if (!step || lessonProblems[i] || step.kind !== 'passage') return
    resetListSel()
    setInput(step.text)
    setErrors([])
    void show(step.text, false)
  }
```

- `tests/renderer/SearchPanel.test.tsx` lines that check the tab named `Imported`: make them check `Lesson`.

- [ ] **Step 6: Run the tests, typecheck, full suite**

Run: `npx vitest run tests/main/userDbLesson.test.ts tests/renderer/LessonStudy.test.tsx tests/renderer/SearchPanel.test.tsx tests/shared/importList.test.ts`, then `npm run typecheck`, then `npm test`.
Expected: PASS; no file still refers to `listImported`, `importList`, `ImportedList` or `parseImportText` (`grep -rn "listImported\|importList(\|ImportedList\|parseImportText" src tests` prints nothing).

- [ ] **Step 7: Commit**

```bash
git add -A src tests
git commit -m "feat: the Lesson tab replaces the Imported list, which moves into a lesson"
```

---

### Task 9: Teaching: going to a step, Add to lesson, the note strip, the keys

**Files:**
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/ReadingPane.tsx`, `src/renderer/src/control/PreviewMenu.tsx`, `src/renderer/src/control/useMapTab.ts`
- Test: `tests/renderer/LessonStudy.test.tsx`, `tests/renderer/useMapTab.test.tsx`, `tests/renderer/PreviewMenu.test.tsx`

**Interfaces:**
- Consumes: Task 8's `lesson`, `lessonProblems`; Task 2 `findMap`; `toDisplayMap` (`src/shared/maps.ts`), `NOTHING_SHOWN` (`src/shared/presenting.ts`), `WHOLE_VIEW`, `parseReferences`, `toReferenceText`; `presenting.showNow`.
- Produces: `MapTab.open(id: string, view?: MapView): void`; `ReadingPane` props `canAddToLesson: boolean`, `onAddToLesson(): void`, `lessonStrip?: ReactNode`; `PreviewMenu` prop `onAddToLesson(): void`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/renderer/useMapTab.test.tsx`:

```tsx
  it('opens a map at a given view', () => {
    const r = setup(SAMPLE_MAPS)
    act(() => r.current.tab.open(ACTS_13.id, ZOOMED))
    expect(r.current.tab.view).toEqual(ZOOMED)
    expect(r.current.update).toHaveBeenLastCalledWith({ map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
  })
```

Add to `tests/renderer/PreviewMenu.test.tsx`, following its pattern: the menu has an `Add to lesson` item that calls `onAddToLesson`.

Add to `tests/renderer/LessonStudy.test.tsx` (extend the imports with `DisplayState`, `fakeMaps`' `EXODUS`, and `DEFAULT_STUDY_PREFS` as needed):

```tsx
const LESSON: KeptLesson = {
  lesson: {
    title: 'Mixed',
    opening: '',
    steps: [
      { kind: 'passage', text: 'ps 23', note: 'Read slowly.' },
      { kind: 'map', name: EXODUS.title, view: { cx: 0.4, cy: 0.5, w: 0.2, h: 0.2 }, note: 'Trace the route.' },
      { kind: 'passage', text: 'ps 999', note: '' },
    ],
  },
  path: null,
  dirty: false,
}
const press = (key: string) => settle(() => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
const lastSent = (api: { present: { mock: { lastCall?: unknown[] } } }) => api.present.mock.lastCall?.[0] as DisplayState | undefined

async function presentLesson(follow: boolean) {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getMapCatalog: vi.fn(async () => [EXODUS]),
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, follow })),
  })
  await click(button('Present ▶'))
  api.present.mockClear()
  return api
}

describe('teaching from a lesson', () => {
  it('N goes to step 1, selects it and sends it even with Follow off, and shows the note strip', async () => {
    const api = await presentLesson(false)
    await press('n')
    await settle()
    expect(lastSent(api)?.passages.map(p => p.label)).toEqual(['Psalm 23'])
    expect(find('.lesson-strip')!.textContent).toContain('Step 1 of 3')
    expect(find('.lesson-strip')!.textContent).toContain('Read slowly.')
    expect(api.addRecent).not.toHaveBeenCalled()
  })

  it('a map step opens the map at its view and sends it', async () => {
    const api = await presentLesson(false)
    await press('n')
    await press('n')
    await settle()
    expect(lastSent(api)?.map).toMatchObject({ id: EXODUS.id })
    expect(find('.reading-tabs')!.textContent).toContain(EXODUS.title)
  })

  it('a step with a problem sends nothing and shows the problem', async () => {
    const api = await presentLesson(false)
    await press('n')
    await press('n')
    api.present.mockClear()
    await press('n')
    await settle()
    expect(api.present).not.toHaveBeenCalled()
    expect(find('.lesson-strip')!.textContent).toContain('⚠')
    expect(find('.lesson-strip')!.textContent).toContain('End of lesson')
  })

  it('Page Down steps while presenting, and does not step when not presenting', async () => {
    const api = await presentLesson(false)
    await press('PageDown')
    await settle()
    expect(lastSent(api)?.passages.map(p => p.label)).toEqual(['Psalm 23'])
    closeStudyWindow()
    await openStudyWindow({ getLesson: vi.fn(async () => LESSON) })
    await press('PageDown')
    expect(find('.lesson-strip')).toBeNull()
  })

  it('Add to lesson adds the selected verses after the current step', async () => {
    const api = await openStudyWindow({ getLesson: vi.fn(async () => LESSON) })
    await click(all('.lesson-step__open')[0])
    await show('jn 3:16')
    await click(button('Add to lesson'))
    expect(api.setLesson).toHaveBeenLastCalledWith(
      expect.objectContaining({ lesson: expect.objectContaining({ steps: [LESSON.lesson.steps[0], expect.objectContaining({ kind: 'passage', text: 'John 3:16' }), LESSON.lesson.steps[1], LESSON.lesson.steps[2]] }) }),
    )
  })
})
```

(import `show` from `../helpers/studyWindow`. Check the exact text `toReferenceText` gives for John 3:16 and the label for Psalm 23 in the fixture, and adjust. Check the button text of Present in `PresentBar.tsx`; the Presenting tests use `'Present ▶'`.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/renderer/LessonStudy.test.tsx tests/renderer/useMapTab.test.tsx tests/renderer/PreviewMenu.test.tsx`
Expected: FAIL.

- [ ] **Step 3: `useMapTab.open` takes a view**

In `src/renderer/src/control/useMapTab.ts`, change the `open` signature in `MapTab` to `open(id: string, view?: MapView): void` and at the top of the `open` implementation:

```ts
    open: (id, at) => {
      cancelSave()
      if (at) {
        setViewState(at)
        update({ map: { id, view: at }, front: 'map' })
        return
      }
```

(the rest of `open` stays as it is).

- [ ] **Step 4: `ReadingPane` and `PreviewMenu`**

`PreviewMenu.tsx`: add `onAddToLesson(): void` to `Props` and the destructuring, and after `{item('Add to Recent', onAddRecent)}` add `{item('Add to lesson', onAddToLesson)}`.

`ReadingPane.tsx`: add to `Props`:

```ts
  /** Add to lesson is available (verses selected, or a map in front). */
  canAddToLesson: boolean
  onAddToLesson(): void
  /** The lesson note strip, shown above the text or the map while a step is current. */
  lessonStrip?: ReactNode
```

Render `{props.lessonStrip}` right after the `reading-tabs` block (before `{showMap && ...}`). Add the button in the text bar, after the `View` button group:

```tsx
          <button type="button" className="btn" disabled={!props.canAddToLesson} onClick={props.onAddToLesson}>
            Add to lesson
          </button>
```

and the same button inside `.reading-tabs` (after the map tab's span), rendered only when `showMap`. Pass `onAddToLesson={props.onAddToLesson}` to `PreviewMenu`. Update every other `ReadingPane` and `PreviewMenu` render in the tests (`tests/renderer/ReadingPane.test.tsx`, `tests/renderer/PreviewMenu.test.tsx`) with the new required props.

- [ ] **Step 5: Going to a step, adding, the strip and the keys in `ControlScreen`**

Replace Task 8's `goToStep` with:

```tsx
  // A lesson step opens, and while presenting goes to the display at once, even with Follow off.
  const goToStep = (i: number) => {
    const step = lesson.kept?.lesson.steps[i]
    if (!step || lessonProblems[i]) return
    if (step.kind === 'map') {
      const entry = findMap(step.name, maps ?? [])
      if (!entry) return
      const view = step.view ?? WHOLE_VIEW
      mapTab.open(entry.id, view)
      presenting.showNow({ ...NOTHING_SHOWN, map: toDisplayMap(entry, view) })
      return
    }
    if (!index) return
    const refs = parseReferences(step.text, index).groups
    if (refs.length === 0) return
    resetListSel()
    setInput(step.text)
    setErrors([])
    void show(step.text, false)
    if (presenting.presenting) {
      void api()
        .loadGroups(refs)
        .then(groups => presenting.showNow({ passages: refs, groups, strongs: null, map: null }))
        .catch(() => {})
    }
  }

  const addToLesson = () => {
    if (mapFront && mapTab.entry) lesson.add({ kind: 'map', name: mapTab.entry.title, view: mapTab.view, note: '' })
    else if (selection.passages.length > 0) lesson.add({ kind: 'passage', text: toReferenceText(selection.passages), note: '' })
  }
  const canAddToLesson = (mapFront && mapTab.entry !== null) || selection.passages.length > 0

  const lessonStepNow = lesson.current !== null ? lessonSteps[lesson.current] : undefined
  const lessonStrip =
    lesson.current !== null && lessonStepNow ? (
      <LessonNoteStrip number={lesson.current + 1} count={lessonSteps.length} note={lessonStepNow.note} problem={lessonProblems[lesson.current]} />
    ) : undefined
```

(`presenting.showNow` does nothing when not presenting, so the map branch needs no check.) Pass `canAddToLesson`, `onAddToLesson={addToLesson}` and `lessonStrip={lessonStrip}` to `ReadingPane`.

Keys: add `lessonKeys: prefs.lessonKeys && presenting.presenting && lessonSteps.length > 0`, `stepLesson` and `goToStep` to `latest.current` (both the initial object and the assignment), where

```tsx
  const stepLesson = (dir: 1 | -1) => {
    const target = lesson.step(dir)
    if (target !== null) goToStep(target)
  }
```

In the key handler, pass `lessonKeys: cur.lessonKeys` to `keyToAction` (move `const cur = latest.current` above the `keyToAction` call), remove Task 6's `if (action.type === 'lessonStep') return`, and handle it after `e.preventDefault()`: `else if (action.type === 'lessonStep') cur.stepLesson(action.dir)`. A ⚠ step still becomes current (so the strip shows its problem); `goToStep` then opens and sends nothing.

- [ ] **Step 6: Run the tests, typecheck, full suite**

Run: `npx vitest run tests/renderer/LessonStudy.test.tsx tests/renderer/useMapTab.test.tsx tests/renderer/PreviewMenu.test.tsx tests/renderer/ReadingPane.test.tsx`, then `npm run typecheck` and `npm test`.
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control tests/renderer
git commit -m "feat: teach from a lesson: steps open and go to the display, Add to lesson, the note strip, N/P and Page Down/Up"
```

---

### Task 10: Help and README

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`
- Test: `tests/renderer/HelpPanel.test.tsx`

- [ ] **Step 1: Write the failing test**

Add to `tests/renderer/HelpPanel.test.tsx` (CRLF file; match its line endings):

```tsx
  it('explains lessons', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of [
      '<h3>Lessons and the Recent list</h3>',
      'Add to lesson',
      'Copy AI prompt',
      'Paste lesson',
      'Lesson: The Exodus',
      'map: The Exodus and Conquest of Canaan',
      'old verse lists open as lessons',
      'Page Down / Page Up step through a lesson while presenting',
    ]) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('Imported and Recent lists')
    expect(out).not.toContain('Import list…')
  })
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Write the Help text**

Replace the "Imported and Recent lists" section (the `<h3>` and its two `<p>`) in `HelpPanel.tsx` with:

```tsx
        <h3>Lessons and the Recent list</h3>
        <p>
          A lesson is a list of passages and maps to step through in class, each with a private note that only you see. Open Lists in
          the Find column and choose <strong>Lesson</strong>.
        </p>
        <ul>
          <li>
            <strong>Building one:</strong> while you read, <strong>Add to lesson</strong> (at the top of the reading pane, or in its
            right-click menu) adds the selected verses, or the open map just as it is zoomed. Drag a step to move it; right-click it to
            add a note or delete it; click a note to change it; double-click the title to rename the lesson.
          </li>
          <li>
            <strong>Files:</strong> <strong>Save</strong> keeps a lesson as a <code>.txt</code> file you can open in Notepad, email, or
            share in a Drive folder. <strong>Open…</strong> opens one; old verse lists open as lessons, one step per line. The open
            lesson is kept when you close the app; a • after its title means it has changes you have not saved.
          </li>
          <li>
            <strong>The format:</strong> <code>Lesson: The Exodus</code> on the first line, then one step per line: a reference such
            as <code>ex 14:21-31</code>, or <code>map: The Exodus and Conquest of Canaan</code>. A line starting with{' '}
            <code>&gt;</code> is the note for the step above it. Lines starting with <code>#</code> are ignored.
          </li>
          <li>
            <strong>Copy AI prompt</strong> puts instructions on the clipboard for any chatbot (ChatGPT, Claude, Gemini…). Fill in the
            first line, such as the topic and the class, paste it into the chatbot, then copy its answer and click{' '}
            <strong>Paste lesson</strong>. Check what it wrote: ⚠ marks references that don't exist and maps that aren't found.
          </li>
          <li>
            <strong>Teaching:</strong> click a step, or press <kbd>N</kbd> for the next step and <kbd>P</kbd> for the one before.
            While presenting, the step goes to the display at once, even with Follow off. A strip above the text shows where you are
            (Step 3 of 8) and the step's note; the class never sees it. With a presentation clicker, Page Down / Page Up step through
            a lesson while presenting (you can turn this off in Settings).
          </li>
        </ul>
        <p>
          <strong>Recent</strong> keeps what you typed and showed. Click a line to open it; <kbd>Ctrl+click</kbd> and{' '}
          <kbd>Shift+click</kbd> select several; right-click (or Delete) deletes the selected lines. <strong>Clear list</strong> empties
          all of Recent (it asks first, since it can't be undone).
        </p>
```

In the keyboard list, after the PgUp/PgDn item, add:

```tsx
          <li>
            <kbd>N</kbd> / <kbd>P</kbd> = next / previous lesson step (and <kbd>PgDn</kbd> / <kbd>PgUp</kbd> while presenting a lesson)
          </li>
```

and add `N, P` to the note under the list that names the keys that work only outside a text box. In the Settings section, add a sentence: "<strong>Page Down / Page Up step through a lesson while presenting</strong> is ticked at first; untick it to keep those keys for scrolling."

Find any other Help text that mentions **Import list…** (for example in "Saving and printing": "a <code>.txt</code> you can bring back with Import list…") and change it to "bring back with Open… in the Lesson tab".

- [ ] **Step 4: README**

In `README.md`, replace the Lists bullet (the line starting `- Lists: click **Import list…**`) with:

```markdown
- Lessons: the **Lesson** tab in Lists holds a lesson, a list of passages and maps with private notes. Build it with **Add to lesson** while you read, save it as a `.txt` file (`Lesson: <title>`, then one reference or `map: <map name>` per line, with `> ` notes), and step through it with **N** / **P** or a clicker's Page Down / Page Up while presenting. **Copy AI prompt** gives any chatbot the format; **Paste lesson** opens its answer. Old verse lists open as lessons. **Recent** keeps the references you typed and showed; click a line to open it, **Ctrl+click** and **Shift+click** select several, right-click (or **Delete**) deletes, and **Clear list** empties it (it asks first).
```

Also change any other README mention of the Imported list or **Import list…** to the Lesson tab.

- [ ] **Step 5: Run the tests, typecheck, full suite**

Run: `npx vitest run tests/renderer/HelpPanel.test.tsx`, `npm run typecheck`, `npm test`.
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/HelpPanel.test.tsx
git commit -m "docs: explain lessons in Help and the README"
```

---

### Task 11: Check in the real app (with the user)

This task needs the user watching; the controller runs it, not a subagent.

- [ ] **Step 1:** Start the test app on the copied settings (`npx electron-vite dev -- --user-data-dir="C:\Users\Bob\.claude\jobs\e49f03f5\tmp\xref-check-data"`), so the user's real settings are untouched. The copied settings' old Imported list (if any) should appear as a lesson called "Imported list".
- [ ] **Step 2:** Ask the user to check:
  1. Build a lesson with **Add to lesson**: two passages and a zoomed map; add a note; drag a step; rename it.
  2. **Save**, close the app, start it again: the lesson is still there; **Open…** the saved file in Notepad and see the format.
  3. **Copy AI prompt**, paste it into a chatbot, ask for a lesson, copy the answer, **Paste lesson**; look at any ⚠.
  4. **Present**, then step with N / P and with a clicker (or Page Down / Page Up): each step reaches the display; the strip shows the note and is not on the display; a map step shows the map at its zoom.
  5. Untick the Settings choice: Page Down scrolls again.
- [ ] **Step 3:** Fix what the user finds (each fix with a test), then stop the test app (only the process this task started).
