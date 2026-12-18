# Lesson Export (Word and PDF) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove Copy AI prompt and Paste lesson, and let a teacher save the open lesson as a Word document or a PDF, with or without their notes, optionally opening it afterwards.

**Architecture:** The main process turns the lesson into a neutral `LessonDoc` (headings, verse lines, cropped map pictures, credits, notes, "(not found)"), then one of two writers turns it into bytes: pdfkit for PDF, the `docx` package for Word. A small orchestrator asks for the file name, writes to `<file>.part`, renames it, and opens the file with `shell.openPath` if asked. The study window gets an Export… button in the Lesson list and a small dialog.

**Tech Stack:** Electron 44, electron-vite, React 19, TypeScript, pdfkit 0.21, docx 9 (new), fflate (new dev dependency, for reading .docx in tests), Vitest, Playwright `_electron`.

**Spec:** `docs/superpowers/specs/2026-12-18-lesson-export-design.md`

## Global Constraints

- Branch `feature/lesson-export` (taken from `feature/videos`). Never merge or push.
- Code style: no semicolons, single quotes, 2-space indent, lines up to ~130 columns. Keep each file's line endings (CRLF for most source files, LF for `package.json`).
- Never `git add -A` or `git add .`. Add files by name. These untracked files must stay untracked: `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp`, `docs/superpowers/plans/additional features.txt`.
- Never delete or overwrite anything in `videos/audio` (the user's recordings).
- Every commit message ends with a `Co-Authored-By:` trailer naming the model that wrote the commit.
- Button and dialog wording, verbatim: **Export…** (Lesson list button), dialog title **Export lesson**, format choices **Word (.docx)** and **PDF**, tick boxes **Include my notes** and **Open it when saved**, buttons **Export…** and **Cancel**.
- Defaults: Word, Include my notes ticked, Open it when saved ticked. The last choices are kept while the app runs (not saved to disk).
- Warning text, verbatim (n = number of ⚠ steps): `2 steps can't be shown (⚠). They will appear as "not found". Export anyway?`; for one step: `1 step can't be shown (⚠). It will appear as "not found". Export anyway?`
- Success text: `Saved: <file name>`. If opening failed: `Saved: <file name>. Windows could not open it: <reason>`. Failure: `Could not export: <message>`.
- A step that cannot be shown appears in the document as its heading, then `(not found)`.
- Map pictures: cropped to the step's saved view, at most 1600 px wide, JPEG quality 85, followed by the map's credit line.
- The file name suggested is the lesson title (Windows-forbidden characters removed, as Save does) plus `.docx` or `.pdf`.
- Opening happens only in the main process, only for the file just written. The window never sends a path to open.
- Commands: `npm test`, `npm run typecheck`, `npm run e2e`, `npm run build`.

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/lessonExport.ts` (new) | Request, prefs and result types; `normalizeLessonExportRequest`; `cropRect`; `MAX_PICTURE_WIDTH` |
| `src/main/lessonExport/lessonDoc.ts` (new) | `LessonDoc` types and `buildLessonDoc` (no Electron) |
| `src/main/lessonExport/lessonPdf.ts` (new) | `lessonPdf(doc)` → PDF bytes |
| `src/main/lessonExport/lessonDocx.ts` (new) | `lessonDocx(doc)` → .docx bytes |
| `src/main/lessonExport/exportLesson.ts` (new) | Ask for path, build, write `.part`, rename, open (dependencies injected; no Electron) |
| `src/main/lessonExport/mapPicture.ts` (new) | Load, crop and shrink a map picture with Electron's `nativeImage` |
| `src/main/ipc.ts`, `src/main/index.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts` | The `lesson:export` call; remove the clipboard calls |
| `src/renderer/src/control/LessonExportDialog.tsx` (new) | The Export lesson dialog |
| `src/renderer/src/control/LessonList.tsx`, `useLessonFiles.ts`, `ControlScreen.tsx`, `HelpPanel.tsx`, `control.css` | Buttons, wiring, Help |
| `src/shared/aiPrompt.ts`, `tests/shared/aiPrompt.test.ts` | Deleted |
| `e2e/lessons.spec.ts`, `e2e/support/standIns.ts` | Chatbot section replaced; export section added; `shell.openPath` stand-in |
| `videos/…` | Video 12 rewritten; overview scene 15 rewritten; clipboard stand-in removed |

---

### Task 1: Remove Copy AI prompt and Paste lesson

**Files:**
- Delete: `src/shared/aiPrompt.ts`, `tests/shared/aiPrompt.test.ts`
- Modify: `src/shared/lesson.ts` (remove `extractLessonText` and its `FENCED` constant)
- Modify: `src/renderer/src/control/useLessonFiles.ts`, `src/renderer/src/control/LessonList.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/HelpPanel.tsx`
- Modify: `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `tests/helpers/fakeControlApi.ts`
- Modify tests: `tests/renderer/LessonList.test.tsx`, `tests/renderer/useLessonFiles.test.tsx`, `tests/renderer/HelpPanel.test.tsx`, any `tests/shared/lesson.test.ts` cases for `extractLessonText`
- Modify: `e2e/lessons.spec.ts` (section G), `README.md` (the Lessons line)

**Interfaces:**
- Produces: `LessonFiles` without `paste`, `copyPrompt` and `notice`; `LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile'>`; `useLessonFiles(api, lesson, forSave)` (the `mapTitles` parameter is gone); `LessonListProps` without `onCopyPrompt`, `onPaste` and `notice`. `ControlApi` no longer has `readClipboardText` / `writeClipboardText`; `IPC` no longer has `readClipboardText` / `writeClipboardText`.
- The video files (`videos/scripts/00-overview.ts`, `12-lessons-ai.ts`, `videos/tool/*`) still mention the old buttons and the clipboard stand-in. Leave them: Task 8 rewrites them. They must still typecheck (they only use strings and the e2e stand-in, which stays for now).

- [ ] **Step 1: Change the tests first**

In `tests/renderer/LessonList.test.tsx`:
- Remove `notice: null`, `onCopyPrompt: vi.fn()` and `onPaste: vi.fn()` from `props()`.
- Change the button check to `for (const b of ['New', 'Open…', 'Save', 'Save As…']) expect(out).toContain(`>${b}<`)` (keep the existing assertion form on that line) and add `expect(out).not.toContain('Copy AI prompt')` and `expect(out).not.toContain('Paste lesson')`.
- Change the empty-lesson text check to `'No lesson open. Click <strong>New</strong> or <strong>Open…</strong>, or use'`.
- Delete the test that clicks Copy AI prompt (the `button('Copy AI prompt')` / `onCopyPrompt` case).
- Delete any test that passes or checks `notice`.

In `tests/renderer/useLessonFiles.test.tsx`:
- Remove `readClipboardText` and `writeClipboardText` from `fakeApi`.
- Call `useLessonFiles(api, lesson, l => l)` (no map titles).
- Delete the paste and copy-prompt tests (`'pastes the code block of a chatbot answer…'` and any test naming paste, clipboard or prompt).

In `tests/renderer/HelpPanel.test.tsx`, in `'explains lessons'`: replace `'Copy AI prompt'` and `'Paste lesson'` with nothing yet (Task 7 adds the Export text), and add after the loop:

```tsx
    expect(out).not.toContain('Copy AI prompt')
    expect(out).not.toContain('Paste lesson')
    expect(out).not.toContain('chatbot')
```

In `tests/shared/lesson.test.ts` (if it exists): delete the `extractLessonText` cases and its import.

Delete `tests/shared/aiPrompt.test.ts`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/renderer/LessonList.test.tsx tests/renderer/useLessonFiles.test.tsx tests/renderer/HelpPanel.test.tsx`
Expected: FAIL (the buttons and the Help paragraph are still there; type errors on the changed `useLessonFiles` call).

- [ ] **Step 3: Remove the code**

`src/renderer/src/control/useLessonFiles.ts` becomes:

```ts
import { useRef, useState } from 'react'
import type { ControlApi } from '../../../shared/api'
import { formatLesson, parseLesson, titleFromPath, type Lesson } from '../../../shared/lesson'
import { emptyLesson } from '../../../shared/lessonEdit'
import type { LessonControl } from './useLesson'

export type LessonFilesApi = Pick<ControlApi, 'openLessonFile' | 'saveLessonFile'>

export interface LessonFiles {
  error: string | null
  asking: string | null
  newLesson(): void
  open(): void
  save(): Promise<boolean>
  saveAs(): Promise<boolean>
  answer(answer: 'save' | 'discard' | 'cancel'): void
}

/** New, Open…, Save and Save As…, asking first before unsaved changes are replaced. */
export function useLessonFiles(api: LessonFilesApi, lesson: LessonControl, forSave: (l: Lesson) => Lesson): LessonFiles {
```

Then keep the body as it is, but delete: the `notice` state and every `setNotice` call, `pasteText`, the `paste` and `copyPrompt` entries, the `COPIED` constant and the `lessonPrompt` / `extractLessonText` imports. `replaceWith` no longer calls `setNotice(null)`.

`src/renderer/src/control/LessonList.tsx`:
- Remove `notice`, `onCopyPrompt` and `onPaste` from `LessonListProps`.
- Remove the two buttons and the `{p.notice && …}` line.
- The empty text becomes:

```tsx
        <p className="muted">
          No lesson open. Click <strong>New</strong> or <strong>Open…</strong>, or use <strong>Add to lesson</strong> while you
          read.
        </p>
```

`src/renderer/src/control/ControlScreen.tsx`:
- Delete the `mapTitles` memo (if nothing else uses it).
- Call `useLessonFiles(api(), lesson, l => withCatalogTitles(l, maps ?? []))`.
- Remove the `notice`, `onCopyPrompt` and `onPaste` props from `<LessonList>`.

`src/renderer/src/control/HelpPanel.tsx`: delete the whole `<li>` that starts `<strong>Copy AI prompt</strong>` (three lines of text and the `<li>` / `</li>`).

`src/shared/lesson.ts`: delete `extractLessonText` and the `FENCED` regular expression it uses (check nothing else uses `FENCED`).

Delete `src/shared/aiPrompt.ts`.

Clipboard IPC (nothing else in the app uses it):
- `src/shared/ipc.ts`: delete `readClipboardText` and `writeClipboardText`.
- `src/shared/api.ts`: delete both methods.
- `src/preload/index.ts`: delete both lines.
- `src/main/ipc.ts`: delete both `ipcMain.handle` lines and remove `clipboard` from the `electron` import.
- `tests/helpers/fakeControlApi.ts`: delete both fakes.

`README.md`: in the Lessons line (line 26), remove the sentence about Copy AI prompt / Paste lesson / chatbots, keeping the rest of the line.

- [ ] **Step 4: Replace the e2e chatbot section**

In `e2e/lessons.spec.ts`:
- Delete the `COPIED` constant, `setClipboard` and `getClipboard` helpers, and the `standIns.installClipboardStandIn(app)` call in `launch()`.
- Rename `CHATBOT_ANSWER` to `GOOD_SAMARITAN` and make it a lesson file, not a chatbot answer:

```ts
const GOOD_SAMARITAN = [
  'Lesson: The Good Samaritan',
  '> About forty minutes. Opening prayer first.',
  'luke 10:25-29',
  '> Ask the class: who is my neighbour today?',
  'luke 10:30-37',
  '> The priest and the Levite passed by on the other side.',
  `map: ${PALESTINE}`,
  '> Trace the road down from Jerusalem to Jericho.',
  'lev 19:18',
  'luke 10:99',
  'map: The Road to Jericho',
  '> Show the steep descent.',
  'jn 15:13',
].join('\r\n')
```

- Replace the whole `test.describe('G. Chatbot', …)` block with:

```ts
test.describe('G. A lesson file with problems', () => {
  test('G1-G2', async () => {
    const samaritan = join(work, 'The Good Samaritan.txt')
    await test.step('G1 open a lesson file: title, steps, opening note and notes', async () => {
      writeFileSync(samaritan, `${GOOD_SAMARITAN}\r\n`)
      await stubDialogs({ open: samaritan })
      await button('Open…').click()
      if (await button("Don't save").isVisible()) await button("Don't save").click()
      await expect(title()).toHaveText('The Good Samaritan')
      await expect(stepLabels()).toHaveText([
        '1. Luke 10:25-29',
        '2. Luke 10:30-37',
        `3. 🗺 ${PALESTINE}`,
        '4. Leviticus 19:18',
        '5. luke 10:99',
        '6. 🗺 The Road to Jericho',
        '7. John 15:13',
      ])
      await expect(lists().locator('.lesson__opening')).toHaveText('About forty minutes. Opening prayer first.')
      await expect(step(2).locator('.lesson-step__note')).toHaveText('The priest and the Levite passed by on the other side.')
    })
    await test.step('G2 ⚠ marks with a reason on hover (bad reference; Map not found: "…")', async () => {
      await expect(lists().locator('.lesson-step .warn')).toHaveCount(2)
      await step(5).locator('.warn').hover()
      await expect(step(5).locator('.warn')).toHaveAttribute('title', /\S/)
      await expect(step(6).locator('.warn')).toHaveAttribute('title', 'Map not found: "The Road to Jericho"')
    })
  })
})
```

(Use the file's existing helpers: `title`, `stepLabels`, `step`, `lists`, `button`, `stubDialogs`, `work`. Add `writeFileSync` to the `node:fs` import if it is not there.)

- In section H's setup step, the lesson is no longer unsaved when it is opened again, so delete the line `await button("Don't save").click()` that follows `await button('Open…').click()` there.
- Update the comment at the top of the file: drop the G2 "stays manual" line and the clipboard mention in the stand-ins line.

- [ ] **Step 5: Run the tests**

Run: `npm test` then `npm run typecheck`
Expected: all pass. (`grep -rn "readClipboardText\|aiPrompt\|extractLessonText\|onCopyPrompt" src tests` prints nothing.)

Run: `npm run build` then `npx playwright test e2e/lessons.spec.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/shared/lesson.ts src/renderer/src/control/useLessonFiles.ts src/renderer/src/control/LessonList.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/HelpPanel.tsx src/main/ipc.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts tests/helpers/fakeControlApi.ts tests/renderer/LessonList.test.tsx tests/renderer/useLessonFiles.test.tsx tests/renderer/HelpPanel.test.tsx e2e/lessons.spec.ts README.md
git rm src/shared/aiPrompt.ts tests/shared/aiPrompt.test.ts
git commit -m "feat(lessons): remove Copy AI prompt and Paste lesson"
```

(Also add `tests/shared/lesson.test.ts` if you changed it.)

---

### Task 2: Shared export types, request check and map crop

**Files:**
- Create: `src/shared/lessonExport.ts`
- Test: `tests/shared/lessonExport.test.ts`

**Interfaces:**
- Produces:
  - `type LessonExportFormat = 'docx' | 'pdf'`
  - `interface LessonExportPrefs { format: LessonExportFormat; includeNotes: boolean; open: boolean }`
  - `const DEFAULT_LESSON_EXPORT_PREFS: LessonExportPrefs` = `{ format: 'docx', includeNotes: true, open: true }`
  - `interface LessonExportRequest extends LessonExportPrefs { lesson: Lesson }`
  - `type LessonExportResult = { kind: 'saved'; fileName: string; openError: string | null } | { kind: 'canceled' } | { kind: 'error'; message: string }`
  - `normalizeLessonExportRequest(raw: unknown): LessonExportRequest | null`
  - `interface PixelRect { x: number; y: number; width: number; height: number }`
  - `cropRect(view: MapView | null, width: number, height: number): PixelRect`
  - `const MAX_PICTURE_WIDTH = 1600`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { cropRect, DEFAULT_LESSON_EXPORT_PREFS, normalizeLessonExportRequest } from '../../src/shared/lessonExport'

const LESSON = { title: 'Ruth', opening: 'Hi', steps: [{ kind: 'passage', text: 'ruth 1:16', note: 'Read slowly' }] }

describe('normalizeLessonExportRequest', () => {
  it('keeps a good request', () => {
    expect(normalizeLessonExportRequest({ lesson: LESSON, format: 'pdf', includeNotes: false, open: false })).toEqual({
      lesson: LESSON,
      format: 'pdf',
      includeNotes: false,
      open: false,
    })
  })

  it('uses the defaults for missing or odd choices', () => {
    const r = normalizeLessonExportRequest({ lesson: LESSON, format: 'exe', includeNotes: 'yes' })
    expect(r).toMatchObject({ format: 'docx', includeNotes: true, open: true })
    expect(DEFAULT_LESSON_EXPORT_PREFS).toEqual({ format: 'docx', includeNotes: true, open: true })
  })

  it('refuses anything that is not a lesson with steps', () => {
    expect(normalizeLessonExportRequest(null)).toBeNull()
    expect(normalizeLessonExportRequest({ format: 'pdf' })).toBeNull()
    expect(normalizeLessonExportRequest({ lesson: { ...LESSON, steps: [] } })).toBeNull()
  })

  it('drops anything extra, such as a path', () => {
    const r = normalizeLessonExportRequest({ lesson: LESSON, format: 'pdf', path: 'C:\\Windows\\x.exe' })
    expect(Object.keys(r!).sort()).toEqual(['format', 'includeNotes', 'lesson', 'open'])
  })
})

describe('cropRect', () => {
  it('is the whole picture when there is no view', () => {
    expect(cropRect(null, 1000, 800)).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })

  it('turns a view (fractions of the map) into whole pixels', () => {
    expect(cropRect({ cx: 0.5, cy: 0.25, w: 0.5, h: 0.25 }, 1000, 800)).toEqual({ x: 250, y: 100, width: 500, height: 200 })
  })

  it('keeps the rectangle inside the picture', () => {
    expect(cropRect({ cx: 0.95, cy: 0.02, w: 0.2, h: 0.1 }, 1000, 800)).toEqual({ x: 800, y: 0, width: 200, height: 80 })
    expect(cropRect({ cx: 0.5, cy: 0.5, w: 2, h: 2 }, 1000, 800)).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/shared/lessonExport.test.ts`
Expected: FAIL, cannot find module `../../src/shared/lessonExport`.

- [ ] **Step 3: Write the module**

```ts
import { normalizeKeptLesson, type Lesson } from './lesson'
import type { MapView } from './maps'

export type LessonExportFormat = 'docx' | 'pdf'

/** The Export lesson dialog's choices. */
export interface LessonExportPrefs {
  format: LessonExportFormat
  includeNotes: boolean
  /** Open the file in Word or the PDF reader once it is saved. */
  open: boolean
}

export const DEFAULT_LESSON_EXPORT_PREFS: LessonExportPrefs = { format: 'docx', includeNotes: true, open: true }

export interface LessonExportRequest extends LessonExportPrefs {
  lesson: Lesson
}

/** openError: why Windows could not open the saved file; null when it opened or was not asked to. */
export type LessonExportResult =
  | { kind: 'saved'; fileName: string; openError: string | null }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** Checks a request sent by the window; null when it is not a lesson with at least one step. */
export function normalizeLessonExportRequest(raw: unknown): LessonExportRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const kept = normalizeKeptLesson({ lesson: r.lesson })
  if (!kept || kept.lesson.steps.length === 0) return null
  return {
    lesson: kept.lesson,
    format: r.format === 'pdf' ? 'pdf' : 'docx',
    includeNotes: r.includeNotes !== false,
    open: r.open !== false,
  }
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

/** Exported map pictures are shrunk to this width at most. */
export const MAX_PICTURE_WIDTH = 1600

/** The part of a width × height picture that a saved map view shows, in whole pixels, kept inside the picture. */
export function cropRect(view: MapView | null, width: number, height: number): PixelRect {
  if (!view) return { x: 0, y: 0, width, height }
  const w = Math.max(1, Math.min(width, Math.round(view.w * width)))
  const h = Math.max(1, Math.min(height, Math.round(view.h * height)))
  const x = Math.min(Math.max(0, Math.round((view.cx - view.w / 2) * width)), width - w)
  const y = Math.min(Math.max(0, Math.round((view.cy - view.h / 2) * height)), height - h)
  return { x, y, width: w, height: h }
}
```

Check `normalizeKeptLesson`'s behaviour against the test: it trims the title and keeps the note and opening. If the "keeps a good request" test fails only because `normalizeKeptLesson` rewrites a field (for example trims), adjust the test input, not the function.

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run tests/shared/lessonExport.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lessonExport.ts tests/shared/lessonExport.test.ts
git commit -m "feat(lessons): lesson export request and map crop"
```

---

### Task 3: Build the neutral lesson document

**Files:**
- Create: `src/main/lessonExport/lessonDoc.ts`
- Test: `tests/main/lessonDoc.test.ts`

**Interfaces:**
- Consumes: `stepLabel`, `findMap` from `src/shared/lessonCheck.ts`; `parseReferences` from `src/shared/parser.ts`; `Lesson` from `src/shared/lesson.ts`; `MapEntry`, `MapView` from `src/shared/maps.ts`; `BibleIndex`, `BibleVerse`, `VerseSpan` from `src/shared/types.ts`.
- Produces:

```ts
export interface MapPicture { jpeg: Buffer; width: number; height: number }
export type LessonBlock =
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'verses'; verses: { number: string; text: string }[] }
  | { kind: 'picture'; picture: MapPicture }
  | { kind: 'credit'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'missing' }
export interface LessonDoc { title: string; blocks: LessonBlock[] }
export interface LessonDocSources {
  index: BibleIndex
  getVerses(span: VerseSpan): BibleVerse[]
  maps: MapEntry[]
  picture(map: MapEntry, view: MapView | null): MapPicture | null
}
export const NOT_FOUND = '(not found)'
export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: LessonDocSources): LessonDoc
```

Rules: the opening note (if notes are on and it is not blank) comes first. Each step: a level 1 heading with `stepLabel(step, index, maps)`; then for a passage with no parse errors, one `verses` block per reference group (preceded by a level 2 heading with the group's label when the step has more than one group); verse numbers are `"16"`, or `"3:16"` when the group spans chapters; for a found map with a picture, `picture` then `credit` (the map's `credit`); otherwise `missing`; then the step's note (if notes are on and it is not blank). Notes are trimmed.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it, vi } from 'vitest'
import { buildLessonDoc, type LessonDocSources } from '../../src/main/lessonExport/lessonDoc'
import type { Lesson } from '../../src/shared/lesson'
import type { BibleVerse, VerseSpan } from '../../src/shared/types'
import { fakeIndex } from '../helpers/fakeIndex'
import { SMITH_CHRIST } from '../helpers/fakeMaps'

const JPEG = Buffer.from([0xff, 0xd8, 0xff])

function sources(): LessonDocSources {
  return {
    index: fakeIndex,
    getVerses: (s: VerseSpan): BibleVerse[] => {
      const out: BibleVerse[] = []
      for (let c = s.startChapter; c <= s.endChapter; c++) {
        const from = c === s.startChapter ? s.startVerse : 1
        const to = c === s.endChapter ? s.endVerse : fakeIndex.verseCount(s.bookId, c)
        for (let v = from; v <= to; v++) out.push({ bookId: s.bookId, chapter: c, verse: v, text: `text ${c}:${v}`, redLetter: [] })
      }
      return out
    },
    maps: [SMITH_CHRIST],
    picture: vi.fn(() => ({ jpeg: JPEG, width: 800, height: 600 })),
  }
}

const LESSON: Lesson = {
  title: 'Shepherds',
  opening: '  Pray first.  ',
  steps: [
    { kind: 'passage', text: 'ps 23:1-2', note: 'Read slowly' },
    { kind: 'map', name: 'palestine in the time of christ', view: { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 }, note: '' },
    { kind: 'passage', text: 'jn 3:36-4:1', note: '' },
    { kind: 'passage', text: 'jn 99:1', note: 'Never shown' },
    { kind: 'map', name: 'The Road to Jericho', view: null, note: '' },
  ],
}

describe('buildLessonDoc', () => {
  it('lays out the title, opening note, steps, verses, map picture, credit and notes in order', () => {
    const src = sources()
    const doc = buildLessonDoc(LESSON, true, src)
    expect(doc.title).toBe('Shepherds')
    expect(doc.blocks).toEqual([
      { kind: 'note', text: 'Pray first.' },
      { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
      { kind: 'verses', verses: [{ number: '1', text: 'text 23:1' }, { number: '2', text: 'text 23:2' }] },
      { kind: 'note', text: 'Read slowly' },
      { kind: 'heading', level: 1, text: 'Palestine in the time of Christ' },
      { kind: 'picture', picture: { jpeg: JPEG, width: 800, height: 600 } },
      { kind: 'credit', text: SMITH_CHRIST.credit },
      { kind: 'heading', level: 1, text: 'John 3:36-4:1' },
      { kind: 'verses', verses: [{ number: '3:36', text: 'text 3:36' }, { number: '4:1', text: 'text 4:1' }] },
      { kind: 'heading', level: 1, text: 'jn 99:1' },
      { kind: 'missing' },
      { kind: 'note', text: 'Never shown' },
      { kind: 'heading', level: 1, text: 'The Road to Jericho' },
      { kind: 'missing' },
    ])
    expect(src.picture).toHaveBeenCalledWith(SMITH_CHRIST, { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 })
  })

  it('leaves every note out when notes are off', () => {
    const doc = buildLessonDoc(LESSON, false, sources())
    expect(doc.blocks.some(b => b.kind === 'note')).toBe(false)
  })

  it('gives each part of a step with several references its own small heading', () => {
    const doc = buildLessonDoc({ title: 'T', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16; ps 23:1', note: '' }] }, true, sources())
    expect(doc.blocks.map(b => (b.kind === 'heading' ? `${b.level} ${b.text}` : b.kind))).toEqual([
      '1 John 3:16, Psalms 23:1',
      '2 John 3:16',
      'verses',
      '2 Psalms 23:1',
      'verses',
    ])
  })

  it('shows a found map with no picture as not found', () => {
    const src = { ...sources(), picture: () => null }
    const doc = buildLessonDoc({ title: 'T', opening: '', steps: [{ kind: 'map', name: SMITH_CHRIST.title, view: null, note: '' }] }, true, src)
    expect(doc.blocks).toEqual([{ kind: 'heading', level: 1, text: SMITH_CHRIST.title }, { kind: 'missing' }])
  })
})
```

The exact labels come from `stepLabel` and `parseReferences`. If a label differs only in form (for example `Psalm` instead of `Psalms`), use what `stepLabel` gives — run `stepLabel` on the input to see — and change the expected text, not the code.

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/main/lessonDoc.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the module**

```ts
import type { Lesson } from '../../shared/lesson'
import { findMap, stepLabel } from '../../shared/lessonCheck'
import type { MapEntry, MapView } from '../../shared/maps'
import { parseReferences } from '../../shared/parser'
import type { BibleIndex, BibleVerse, VerseSpan } from '../../shared/types'

export interface MapPicture {
  jpeg: Buffer
  /** Pixels. */
  width: number
  height: number
}

/** One piece of an exported lesson, in reading order. Both writers draw the same blocks. */
export type LessonBlock =
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'verses'; verses: { number: string; text: string }[] }
  | { kind: 'picture'; picture: MapPicture }
  | { kind: 'credit'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'missing' }

export interface LessonDoc {
  title: string
  blocks: LessonBlock[]
}

/** Where verse text and map pictures come from (the Bible database and the maps folder in the app). */
export interface LessonDocSources {
  index: BibleIndex
  getVerses(span: VerseSpan): BibleVerse[]
  maps: MapEntry[]
  /** The map's picture cropped to the view; null when it cannot be read. */
  picture(map: MapEntry, view: MapView | null): MapPicture | null
}

/** What a step that cannot be shown says in the document. */
export const NOT_FOUND = '(not found)'

/** The lesson as headings, verses, pictures and notes. Notes (the opening note too) only when includeNotes is on. */
export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: LessonDocSources): LessonDoc {
  const blocks: LessonBlock[] = []
  const note = (text: string) => {
    if (includeNotes && text.trim()) blocks.push({ kind: 'note', text: text.trim() })
  }
  note(lesson.opening)
  for (const step of lesson.steps) {
    blocks.push({ kind: 'heading', level: 1, text: stepLabel(step, src.index, src.maps) })
    if (step.kind === 'map') {
      const map = findMap(step.name, src.maps)
      const picture = map ? src.picture(map, step.view) : null
      if (map && picture) blocks.push({ kind: 'picture', picture }, { kind: 'credit', text: map.credit })
      else blocks.push({ kind: 'missing' })
    } else {
      const parsed = parseReferences(step.text, src.index)
      if (parsed.errors.length > 0 || parsed.groups.length === 0) blocks.push({ kind: 'missing' })
      else {
        for (const g of parsed.groups) {
          if (parsed.groups.length > 1) blocks.push({ kind: 'heading', level: 2, text: g.label })
          const spansChapters = g.startChapter !== g.endChapter
          blocks.push({
            kind: 'verses',
            verses: src.getVerses(g).map(v => ({ number: spansChapters ? `${v.chapter}:${v.verse}` : `${v.verse}`, text: v.text })),
          })
        }
      }
    }
    note(step.note)
  }
  return { title: lesson.title, blocks }
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run tests/main/lessonDoc.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/lessonExport/lessonDoc.ts tests/main/lessonDoc.test.ts
git commit -m "feat(lessons): build an exported lesson as headings, verses, pictures and notes"
```

---

### Task 4: The PDF writer

**Files:**
- Create: `src/main/lessonExport/lessonPdf.ts`
- Test: `tests/main/lessonPdf.test.ts`

**Interfaces:**
- Consumes: `LessonDoc`, `NOT_FOUND` from `./lessonDoc`; `PAGE` from `src/shared/exportLayout.ts` (`{ width: 612, height: 792, margin: 54 }`).
- Produces: `lessonPdf(doc: LessonDoc, compress?: boolean): Promise<Buffer>` (compress defaults to true; tests pass false so `tests/helpers/pdfText.ts` can read the text).

Look: Times fonts built into every PDF reader (as Export the Bible does), so nothing is embedded. Title 20 pt bold; level 1 heading 14 pt bold; level 2 heading 12 pt bold; verse number 8 pt bold followed by the verse in 11 pt; notes 11 pt italic, dark grey `#444444`; credit 8 pt italic; `(not found)` 11 pt italic. A picture fills the text width (612 − 2 × 54 = 504 pt) unless that makes it taller than the page's text height (792 − 2 × 54 = 684 pt), in which case it is scaled to that height; it starts a new page when it does not fit on the current one.

- [ ] **Step 1: Write the failing test**

A real JPEG is needed for pdfkit. Make a tiny one in the test with the 1×1 base64 constant below (a valid baseline JPEG).

```ts
import { describe, expect, it } from 'vitest'
import type { LessonDoc } from '../../src/main/lessonExport/lessonDoc'
import { lessonPdf } from '../../src/main/lessonExport/lessonPdf'
import { pdfText } from '../helpers/pdfText'

export const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
)

const DOC: LessonDoc = {
  title: 'Shepherds',
  blocks: [
    { kind: 'note', text: 'Pray first.' },
    { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
    { kind: 'verses', verses: [{ number: '1', text: 'The LORD is my shepherd; I shall not want.' }] },
    { kind: 'heading', level: 1, text: 'Palestine in the time of Christ' },
    { kind: 'picture', picture: { jpeg: TINY_JPEG, width: 1, height: 1 } },
    { kind: 'credit', text: 'Map: G. A. Smith' },
    { kind: 'heading', level: 1, text: 'jn 99:1' },
    { kind: 'missing' },
  ],
}

describe('lessonPdf', () => {
  it('writes a PDF with the title, headings, verses, notes, credit and not found', async () => {
    const pdf = await lessonPdf(DOC, false)
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const text = pdfText(pdf).join('|')
    for (const s of ['Shepherds', 'Pray first.', 'Psalms 23:1-2', 'The LORD is my shepherd; I shall not want.', 'Map: G. A. Smith', '(not found)']) {
      expect(text).toContain(s)
    }
  })

  it('has one image for each picture', async () => {
    const pdf = await lessonPdf(DOC, false)
    expect(pdf.toString('latin1').match(/\/Subtype \/Image/g)).toHaveLength(1)
  })
})
```

If the base64 above does not decode to a JPEG pdfkit accepts (pdfkit throws "Unknown image format"), make the fixture instead with `sharp`-free means: copy a small JPEG from `resources/maps` is NOT allowed in a unit test (71 MB folder; slow). Instead, put a small valid JPEG (under 2 KB, made with any image tool, plain colour) in `tests/fixtures/tiny.jpg` and read it with `readFileSync`. Note which you used in the report.

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/main/lessonPdf.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the module**

```ts
import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import { NOT_FOUND, type LessonDoc } from './lessonDoc'

const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin
const TEXT_HEIGHT = PAGE.height - 2 * PAGE.margin
const BOTTOM = PAGE.height - PAGE.margin

/** The lesson as a PDF on Letter pages, in the Times fonts every PDF reader has. */
export async function lessonPdf(doc: LessonDoc, compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: PAGE.margin, compress, info: { Title: doc.title } })
  const done = buffer(pdf)
  const para = (font: string, size: number, text: string, color = 'black') =>
    pdf.font(font).fontSize(size).fillColor(color).text(text, { width: TEXT_WIDTH })

  para('Times-Bold', 20, doc.title)
  for (const b of doc.blocks) {
    pdf.moveDown(0.5)
    switch (b.kind) {
      case 'heading':
        para('Times-Bold', b.level === 1 ? 14 : 12, b.text)
        break
      case 'verses':
        for (const v of b.verses) {
          pdf.font('Times-Bold').fontSize(8).fillColor('black').text(`${v.number} `, { width: TEXT_WIDTH, continued: true })
          pdf.font('Times-Roman').fontSize(11).text(v.text)
        }
        break
      case 'picture': {
        const { width, height } = b.picture
        const scale = Math.min(TEXT_WIDTH / width, TEXT_HEIGHT / height)
        const w = width * scale
        const h = height * scale
        if (pdf.y + h > BOTTOM) pdf.addPage()
        pdf.image(b.picture.jpeg, PAGE.margin, pdf.y, { width: w, height: h })
        pdf.y += h
        break
      }
      case 'credit':
        para('Times-Italic', 8, b.text)
        break
      case 'note':
        para('Times-Italic', 11, b.text, '#444444')
        break
      case 'missing':
        para('Times-Italic', 11, NOT_FOUND)
        break
    }
  }
  pdf.end()
  return done
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run tests/main/lessonPdf.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/lessonExport/lessonPdf.ts tests/main/lessonPdf.test.ts
git commit -m "feat(lessons): write an exported lesson as a PDF"
```

(Add `tests/fixtures/tiny.jpg` if you made one.)

---

### Task 5: The Word writer

**Files:**
- Modify: `package.json`, `package-lock.json` (add `docx` to `dependencies`, `fflate` to `devDependencies`)
- Create: `src/main/lessonExport/lessonDocx.ts`
- Test: `tests/main/lessonDocx.test.ts`

**Interfaces:**
- Consumes: `LessonDoc`, `NOT_FOUND` from `./lessonDoc`.
- Produces: `lessonDocx(doc: LessonDoc): Promise<Buffer>`.

Look: real Word styles, so the document can be edited: the title uses the Title style, level 1 headings Heading 1, level 2 Heading 2. A verse is one paragraph: the number bold and raised (superscript), then the text. Notes are italic paragraphs (one per line of the note). The credit is italic at 8 pt. `(not found)` is italic. A picture is 624 px wide (6.5 inches, the text width of a Letter page with 1-inch margins) unless that makes it taller than 864 px (9 inches), in which case it is scaled to 864 px tall.

- [ ] **Step 1: Install the packages**

Run: `npm install docx@^9.18.0` then `npm install --save-dev fflate@^0.8.2`
Then check that the main bundle can load it (electron-vite keeps dependencies outside the bundle, so Node must `require` it):
Run: `node -e "const d=require('docx'); console.log(typeof d.Packer.toBuffer)"`
Expected: `function`. If it fails because of an ES-module-only dependency, stop and report it (do not switch libraries on your own).

`package.json` uses LF line endings; keep them.

- [ ] **Step 2: Write the failing test**

```ts
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { LessonDoc } from '../../src/main/lessonExport/lessonDoc'
import { lessonDocx } from '../../src/main/lessonExport/lessonDocx'

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])

const DOC: LessonDoc = {
  title: 'Shepherds',
  blocks: [
    { kind: 'note', text: 'Pray first.\nThen sing.' },
    { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
    { kind: 'heading', level: 2, text: 'Psalms 23:1' },
    { kind: 'verses', verses: [{ number: '1', text: 'The LORD is my shepherd; I shall not want.' }] },
    { kind: 'picture', picture: { jpeg: JPEG, width: 800, height: 600 } },
    { kind: 'credit', text: 'Map: G. A. Smith' },
    { kind: 'missing' },
  ],
}

async function unzip(doc: LessonDoc) {
  const files = unzipSync(new Uint8Array(await lessonDocx(doc)))
  return { xml: strFromU8(files['word/document.xml']), names: Object.keys(files) }
}

describe('lessonDocx', () => {
  it('writes a Word file with the title, headings, verse, notes, credit and not found', async () => {
    const { xml } = await unzip(DOC)
    for (const s of ['Shepherds', 'Psalms 23:1-2', 'The LORD is my shepherd; I shall not want.', 'Pray first.', 'Then sing.', 'Map: G. A. Smith', '(not found)']) {
      expect(xml).toContain(s)
    }
    expect(xml).toContain('w:val="Title"')
    expect(xml).toContain('w:val="Heading1"')
    expect(xml).toContain('w:val="Heading2"')
  })

  it('keeps each picture in the file', async () => {
    const { names } = await unzip(DOC)
    expect(names.filter(n => n.startsWith('word/media/'))).toHaveLength(1)
  })
})
```

- [ ] **Step 3: Run it to see it fail**

Run: `npx vitest run tests/main/lessonDocx.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 4: Write the module**

```ts
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx'
import { NOT_FOUND, type LessonDoc } from './lessonDoc'

/** Pixels at 96 per inch: the text width and height of a Letter page with 1-inch margins. */
const MAX_WIDTH = 624
const MAX_HEIGHT = 864

const italic = (text: string, size?: number) => new Paragraph({ children: [new TextRun({ text, italics: true, size })] })

/** The lesson as a Word document with real headings, so it can be edited. */
export async function lessonDocx(doc: LessonDoc): Promise<Buffer> {
  const children: Paragraph[] = [new Paragraph({ text: doc.title, heading: HeadingLevel.TITLE })]
  for (const b of doc.blocks) {
    switch (b.kind) {
      case 'heading':
        children.push(new Paragraph({ text: b.text, heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2 }))
        break
      case 'verses':
        for (const v of b.verses) {
          children.push(new Paragraph({ children: [new TextRun({ text: `${v.number} `, bold: true, superScript: true }), new TextRun(v.text)] }))
        }
        break
      case 'picture': {
        const scale = Math.min(MAX_WIDTH / b.picture.width, MAX_HEIGHT / b.picture.height)
        const transformation = { width: Math.round(b.picture.width * scale), height: Math.round(b.picture.height * scale) }
        children.push(new Paragraph({ children: [new ImageRun({ type: 'jpg', data: b.picture.jpeg, transformation })] }))
        break
      }
      case 'credit':
        children.push(italic(b.text, 16))
        break
      case 'note':
        for (const line of b.text.split(/\r?\n/)) children.push(italic(line))
        break
      case 'missing':
        children.push(italic(NOT_FOUND))
        break
    }
  }
  return Packer.toBuffer(new Document({ title: doc.title, sections: [{ children }] }))
}
```

(`size` in docx is half-points: 16 = 8 pt. If the installed docx version's `ImageRun` options differ, follow its type definitions; keep the behaviour above.)

- [ ] **Step 5: Run it to see it pass**

Run: `npx vitest run tests/main/lessonDocx.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/main/lessonExport/lessonDocx.ts tests/main/lessonDocx.test.ts
git commit -m "feat(lessons): write an exported lesson as a Word document"
```

---

### Task 6: Saving, opening, and the main-process call

**Files:**
- Create: `src/main/lessonExport/exportLesson.ts`, `src/main/lessonExport/mapPicture.ts`
- Modify: `src/main/ipc.ts`, `src/main/index.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/exportLesson.test.ts`

**Interfaces:**
- Consumes: Task 2's `LessonExportRequest`, `LessonExportResult`, `LessonExportFormat`, `cropRect`, `MAX_PICTURE_WIDTH`, `normalizeLessonExportRequest`; Task 3's `buildLessonDoc`, `LessonDocSources`, `MapPicture`; Task 4's `lessonPdf`; Task 5's `lessonDocx`; `safeFileName` from `src/main/lessonFiles.ts`; `mapPicturePath(dir, maps, id)` from `src/main/mapCatalog.ts`.
- Produces:
  - `interface LessonExportDeps { sources: LessonDocSources; askPath(suggestedName: string, format: LessonExportFormat): Promise<string | null>; openPath(path: string): Promise<string> }`
  - `exportLesson(request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult>`
  - `loadMapPicture(dir: string, map: MapEntry, view: MapView | null): MapPicture | null`
  - `IPC.exportLesson = 'lesson:export'`; `ControlApi.exportLesson(request: LessonExportRequest): Promise<LessonExportResult>`
  - `MainContext.mapsDir: string`

- [ ] **Step 1: Write the failing test**

```ts
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { exportLesson, type LessonExportDeps } from '../../src/main/lessonExport/exportLesson'
import type { LessonExportRequest } from '../../src/shared/lessonExport'
import { fakeIndex } from '../helpers/fakeIndex'

const REQUEST: LessonExportRequest = {
  lesson: { title: 'Ruth: chapter 1?', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16', note: 'Hi' }] },
  format: 'pdf',
  includeNotes: true,
  open: true,
}

function deps(outPath: string | null, openResult = ''): LessonExportDeps {
  return {
    sources: {
      index: fakeIndex,
      getVerses: () => [{ bookId: 43, chapter: 3, verse: 16, text: 'For God so loved the world', redLetter: [] }],
      maps: [],
      picture: () => null,
    },
    askPath: vi.fn(async () => outPath),
    openPath: vi.fn(async () => openResult),
  }
}

const dir = () => mkdtempSync(join(tmpdir(), 'lesson-export-'))

describe('exportLesson', () => {
  it('suggests the title as a file name, writes the file and opens only that file', async () => {
    const out = join(dir(), 'Ruth.pdf')
    const d = deps(out)
    const r = await exportLesson(REQUEST, d)
    expect(d.askPath).toHaveBeenCalledWith('Ruth chapter 1.pdf', 'pdf')
    expect(r).toEqual({ kind: 'saved', fileName: 'Ruth.pdf', openError: null })
    expect(readFileSync(out).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(d.openPath).toHaveBeenCalledTimes(1)
    expect(d.openPath).toHaveBeenCalledWith(out)
  })

  it('writes Word files too', async () => {
    const out = join(dir(), 'Ruth.docx')
    const d = deps(out)
    await exportLesson({ ...REQUEST, format: 'docx' }, d)
    expect(d.askPath).toHaveBeenCalledWith('Ruth chapter 1.docx', 'docx')
    expect(readFileSync(out).subarray(0, 2).toString('latin1')).toBe('PK')
  })

  it('does not open the file when not asked to', async () => {
    const d = deps(join(dir(), 'Ruth.pdf'))
    await exportLesson({ ...REQUEST, open: false }, d)
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('reports that Windows could not open the file, and keeps the file', async () => {
    const out = join(dir(), 'Ruth.pdf')
    const r = await exportLesson(REQUEST, deps(out, 'No application is associated'))
    expect(r).toEqual({ kind: 'saved', fileName: 'Ruth.pdf', openError: 'No application is associated' })
    expect(existsSync(out)).toBe(true)
  })

  it('does nothing when the save dialog is cancelled', async () => {
    const d = deps(null)
    expect(await exportLesson(REQUEST, d)).toEqual({ kind: 'canceled' })
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('leaves no half-written file and keeps the old one when the file cannot be written', async () => {
    const folder = dir()
    const out = join(folder, 'Ruth.pdf')
    // A folder where the file should go makes the final rename fail.
    const blocked = join(folder, 'blocked.pdf')
    writeFileSync(out, 'old')
    const { mkdirSync } = await import('node:fs')
    mkdirSync(blocked)
    const r = await exportLesson(REQUEST, deps(blocked))
    expect(r.kind).toBe('error')
    expect(readdirSync(folder).sort()).toEqual(['Ruth.pdf', 'blocked.pdf'])
    expect(readFileSync(out, 'utf8')).toBe('old')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/main/exportLesson.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write `exportLesson.ts`**

```ts
import { rename, rm, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import type { LessonExportFormat, LessonExportRequest, LessonExportResult } from '../../shared/lessonExport'
import { safeFileName } from '../lessonFiles'
import { buildLessonDoc, type LessonDocSources } from './lessonDoc'
import { lessonDocx } from './lessonDocx'
import { lessonPdf } from './lessonPdf'

export interface LessonExportDeps {
  sources: LessonDocSources
  /** The save dialog: the chosen path, or null when cancelled. */
  askPath(suggestedName: string, format: LessonExportFormat): Promise<string | null>
  /** Opens a file in its usual program: '' when it opened, otherwise why not (as shell.openPath answers). */
  openPath(path: string): Promise<string>
}

/** Asks where to save, writes the lesson there (whole or not at all), then opens it if asked. */
export async function exportLesson(request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult> {
  const outPath = await deps.askPath(`${safeFileName(request.lesson.title)}.${request.format}`, request.format)
  if (!outPath) return { kind: 'canceled' }
  const part = `${outPath}.part`
  try {
    const doc = buildLessonDoc(request.lesson, request.includeNotes, deps.sources)
    const bytes = request.format === 'pdf' ? await lessonPdf(doc) : await lessonDocx(doc)
    await writeFile(part, bytes)
    await rename(part, outPath)
  } catch (e) {
    await rm(part, { force: true })
    return { kind: 'error', message: (e as Error).message }
  }
  const openError = request.open ? (await deps.openPath(outPath)) || null : null
  return { kind: 'saved', fileName: basename(outPath), openError }
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run tests/main/exportLesson.test.ts`
Expected: PASS. (On Windows, renaming over a directory fails with EPERM, which is what the last test relies on. If it does not fail on this machine, make the rename fail another way that needs no special rights, and say how in the report.)

- [ ] **Step 5: Write `mapPicture.ts`** (Electron only; not unit-tested — Task 9's e2e covers it)

```ts
import { nativeImage } from 'electron'
import { cropRect, MAX_PICTURE_WIDTH } from '../../shared/lessonExport'
import type { MapEntry, MapView } from '../../shared/maps'
import { mapPicturePath } from '../mapCatalog'
import type { MapPicture } from './lessonDoc'

/** The map's picture cropped to the saved view, at most MAX_PICTURE_WIDTH wide, as JPEG; null when it cannot be read. */
export function loadMapPicture(dir: string, map: MapEntry, view: MapView | null): MapPicture | null {
  const file = mapPicturePath(dir, [map], map.id)
  if (!file) return null
  const image = nativeImage.createFromPath(file)
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  let part = image.crop(cropRect(view, width, height))
  if (part.getSize().width > MAX_PICTURE_WIDTH) part = part.resize({ width: MAX_PICTURE_WIDTH, quality: 'good' })
  const size = part.getSize()
  return { jpeg: part.toJPEG(85), width: size.width, height: size.height }
}
```

Read `src/main/mapCatalog.ts` first and call `mapPicturePath` with the arguments it really takes.

- [ ] **Step 6: Wire the call**

`src/shared/ipc.ts`: add `exportLesson: 'lesson:export',` next to `saveLessonFile`.

`src/shared/api.ts`: import `LessonExportRequest`, `LessonExportResult` from `./lessonExport` and add, after `saveLessonFile`:

```ts
  /** Asks where to save, writes the lesson as Word or PDF, and opens it if asked. */
  exportLesson(request: LessonExportRequest): Promise<LessonExportResult>
```

`src/preload/index.ts`: add `exportLesson: request => ipcRenderer.invoke(IPC.exportLesson, request),` after `saveLessonFile`.

`tests/helpers/fakeControlApi.ts`: add `exportLesson: vi.fn(async () => ({ kind: 'canceled' as const })),`.

`src/main/ipc.ts`:
- Add `mapsDir: string` to `MainContext` (comment: `/** The folder with the map pictures. */`).
- Import `shell` from `electron`, `normalizeLessonExportRequest` and `LessonExportResult` from `../shared/lessonExport`, `exportLesson` from `./lessonExport/exportLesson`, `loadMapPicture` from `./lessonExport/mapPicture`.
- Add, after the `saveLessonFile` handler:

```ts
  ipcMain.handle(IPC.exportLesson, async (_e, raw: unknown): Promise<LessonExportResult> => {
    const request = normalizeLessonExportRequest(raw)
    if (!request) return { kind: 'error', message: 'This lesson has no steps to export.' }
    return exportLesson(request, {
      sources: {
        index: createIndex(ctx.bible.verseCounts()),
        getVerses: span => ctx.bible.getVerses(span),
        maps: ctx.maps,
        picture: (map, view) => loadMapPicture(ctx.mapsDir, map, view),
      },
      askPath: async (suggestedName, format) => {
        const options: Electron.SaveDialogOptions = {
          title: 'Export lesson',
          defaultPath: suggestedName,
          filters: [format === 'pdf' ? { name: 'PDF files', extensions: ['pdf'] } : { name: 'Word documents', extensions: ['docx'] }],
        }
        const parent = ctx.getControl()
        const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
        return pick.canceled || !pick.filePath ? null : pick.filePath
      },
      // Only the file just written: the window never names a path to open.
      openPath: path => shell.openPath(path),
    })
  })
```

`src/main/index.ts`: pass `mapsDir: mapsDir()` in the `registerIpc({ … })` call.

- [ ] **Step 7: Check everything**

Run: `npm test` and `npm run typecheck`
Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add src/main/lessonExport/exportLesson.ts src/main/lessonExport/mapPicture.ts src/main/ipc.ts src/main/index.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts tests/helpers/fakeControlApi.ts tests/main/exportLesson.test.ts
git commit -m "feat(lessons): save an exported lesson and open it"
```

---

### Task 7: The Export… button, the dialog, and Help

**Files:**
- Create: `src/renderer/src/control/LessonExportDialog.tsx`
- Modify: `src/renderer/src/control/LessonList.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/HelpPanel.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/LessonExportDialog.test.tsx`, `tests/renderer/LessonList.test.tsx`, `tests/renderer/HelpPanel.test.tsx`

**Interfaces:**
- Consumes: Task 2's `LessonExportPrefs`, `LessonExportResult`, `DEFAULT_LESSON_EXPORT_PREFS`; Task 6's `ControlApi.exportLesson`; `withCatalogTitles` from `src/shared/lessonCheck.ts`.
- Produces:
  - `LessonListProps.onExport(): void` — the Export… button, after Save As…, disabled unless a lesson with at least one step is open.
  - `LessonExportDialog` props: `{ problemCount: number; prefs: LessonExportPrefs; onPrefs(prefs: LessonExportPrefs): void; onExport(prefs: LessonExportPrefs): Promise<LessonExportResult>; onClose(): void }`

Dialog behaviour:
- Title **Export lesson**. A Format fieldset with radios **Word (.docx)** and **PDF**; tick boxes **Include my notes** and **Open it when saved**; buttons **Export…** and **Cancel** (Cancel reads **Close** once something was saved).
- Every change calls `onPrefs` (ControlScreen keeps them while the app runs).
- Export… with `problemCount > 0` first shows the warning (Global Constraints wording) with **Export anyway** and **Back** buttons in place of Export… and Cancel; Back returns without exporting.
- While exporting, the controls are disabled. Result: `Saved: <file name>`, plus `. Windows could not open it: <reason>` when `openError` is set; `Could not export: <message>` on error; nothing on cancel.
- Esc closes the dialog unless it is exporting, and goes no further (same capture-phase listener as `ExportPanel`).

- [ ] **Step 1: Write the failing tests**

`tests/renderer/LessonExportDialog.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LessonExportDialog } from '../../src/renderer/src/control/LessonExportDialog'
import { DEFAULT_LESSON_EXPORT_PREFS, type LessonExportPrefs, type LessonExportResult } from '../../src/shared/lessonExport'
import { settle } from '../helpers/renderHook'

let root: Root | null = null
let host: HTMLElement
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

function mount(o: { problemCount?: number; result?: LessonExportResult; prefs?: LessonExportPrefs } = {}) {
  const p = {
    problemCount: o.problemCount ?? 0,
    prefs: o.prefs ?? DEFAULT_LESSON_EXPORT_PREFS,
    onPrefs: vi.fn(),
    onExport: vi.fn(async () => o.result ?? ({ kind: 'saved', fileName: 'Ruth.docx', openError: null } as LessonExportResult)),
    onClose: vi.fn(),
  }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<LessonExportDialog {...p} />))
  return p
}
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
const labelled = (text: string) =>
  [...host.querySelectorAll('label')].find(l => l.textContent?.trim() === text)!.querySelector('input') as HTMLInputElement

describe('LessonExportDialog', () => {
  it('shows the choices, starting at Word, with notes and open ticked', () => {
    mount()
    expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Export lesson')
    expect(labelled('Word (.docx)').checked).toBe(true)
    expect(labelled('PDF').checked).toBe(false)
    expect(labelled('Include my notes').checked).toBe(true)
    expect(labelled('Open it when saved').checked).toBe(true)
    expect(button('Export…')).toBeTruthy()
    expect(button('Cancel')).toBeTruthy()
  })

  it('reports each change of choice', async () => {
    const p = mount()
    await settle(() => labelled('PDF').click())
    expect(p.onPrefs).toHaveBeenLastCalledWith({ format: 'pdf', includeNotes: true, open: true })
    await settle(() => labelled('Include my notes').click())
    expect(p.onPrefs).toHaveBeenLastCalledWith({ format: 'docx', includeNotes: false, open: true })
  })

  it('exports with the choices and shows Saved, then Close', async () => {
    const p = mount({ prefs: { format: 'pdf', includeNotes: false, open: false } })
    await settle(() => button('Export…')!.click())
    expect(p.onExport).toHaveBeenCalledWith({ format: 'pdf', includeNotes: false, open: false })
    expect(host.textContent).toContain('Saved: Ruth.docx')
    expect(button('Close')).toBeTruthy()
  })

  it('says when Windows could not open the file', async () => {
    mount({ result: { kind: 'saved', fileName: 'Ruth.pdf', openError: 'No program' } })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain('Saved: Ruth.pdf. Windows could not open it: No program')
  })

  it('shows the error when it could not export', async () => {
    mount({ result: { kind: 'error', message: 'The file is open in Word' } })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain('Could not export: The file is open in Word')
  })

  it('warns first about steps that cannot be shown', async () => {
    const p = mount({ problemCount: 2 })
    await settle(() => button('Export…')!.click())
    expect(p.onExport).not.toHaveBeenCalled()
    expect(host.textContent).toContain(`2 steps can't be shown (⚠). They will appear as "not found". Export anyway?`)
    await settle(() => button('Back')!.click())
    expect(button('Export…')).toBeTruthy()
    await settle(() => button('Export…')!.click())
    await settle(() => button('Export anyway')!.click())
    expect(p.onExport).toHaveBeenCalledTimes(1)
  })

  it('uses one step in the warning for a single problem', async () => {
    mount({ problemCount: 1 })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain(`1 step can't be shown (⚠). It will appear as "not found". Export anyway?`)
  })

  it('closes with Cancel or Esc', async () => {
    const p = mount()
    await settle(() => button('Cancel')!.click())
    expect(p.onClose).toHaveBeenCalledTimes(1)
    await settle(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })))
    expect(p.onClose).toHaveBeenCalledTimes(2)
  })
})
```

In `tests/renderer/LessonList.test.tsx`: add `onExport: vi.fn()` to `props()`, add `'Export…'` to the button list check, and add:

```tsx
  it('has Export… after Save As…, greyed out with no lesson or no steps', async () => {
    const p = props()
    await mount(p)
    await settle(() => button('Export…')!.click())
    expect(p.onExport).toHaveBeenCalled()
    await mount(props({ kept: { ...KEPT, lesson: { ...KEPT.lesson, steps: [] } } }))
    expect(button('Export…')!.disabled).toBe(true)
    await mount(props({ kept: null }))
    expect(button('Export…')!.disabled).toBe(true)
  })
```

In `tests/renderer/HelpPanel.test.tsx`, add to the `'explains lessons'` list: `'<strong>Export…</strong> saves the lesson as a Word document or a PDF'`, `'Include my notes'`, `'Open it when saved'`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run tests/renderer/LessonExportDialog.test.tsx tests/renderer/LessonList.test.tsx tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Write the dialog**

```tsx
import { useEffect, useRef, useState } from 'react'
import type { LessonExportFormat, LessonExportPrefs, LessonExportResult } from '../../../shared/lessonExport'

interface Props {
  /** Steps marked ⚠: they appear as "not found". */
  problemCount: number
  prefs: LessonExportPrefs
  onPrefs(prefs: LessonExportPrefs): void
  onExport(prefs: LessonExportPrefs): Promise<LessonExportResult>
  onClose(): void
}

const warning = (n: number) =>
  n === 1
    ? `1 step can't be shown (⚠). It will appear as "not found". Export anyway?`
    : `${n} steps can't be shown (⚠). They will appear as "not found". Export anyway?`

/** Export lesson: Word or PDF, with or without the teacher's notes, opened afterwards or not. */
export function LessonExportDialog({ problemCount, prefs: initial, onPrefs, onExport, onClose }: Props) {
  const [prefs, setPrefs] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [warning_, setWarning] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const change = (patch: Partial<LessonExportPrefs>) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    onPrefs(next)
  }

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

  const run = async () => {
    setWarning(false)
    setBusy(true)
    setStatus(null)
    try {
      const r = await onExport(prefs)
      if (r.kind === 'saved') {
        setSaved(true)
        setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      } else if (r.kind === 'error') setStatus(`Could not export: ${r.message}`)
    } catch (e) {
      setStatus(`Could not export: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const format = (value: LessonExportFormat, label: string) => (
    <label className="export-choice">
      <input type="radio" name="lesson-export-format" checked={prefs.format === value} onChange={() => change({ format: value })} />
      {label}
    </label>
  )
  const tick = (key: 'includeNotes' | 'open', label: string) => (
    <label className="export-choice export-choice--block">
      <input type="checkbox" checked={prefs[key]} onChange={e => change({ [key]: e.target.checked })} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Export lesson">
      <div className="help-panel export-panel lesson-export">
        <h2>Export lesson</h2>
        <fieldset disabled={busy || warning_}>
          <legend>Format</legend>
          {format('docx', 'Word (.docx)')}
          {format('pdf', 'PDF')}
          {tick('includeNotes', 'Include my notes')}
          {tick('open', 'Open it when saved')}
        </fieldset>
        {warning_ ? (
          <div className="button-row confirm-row">
            <span>{warning(problemCount)}</span>
            <button type="button" className="btn" autoFocus onClick={() => void run()}>
              Export anyway
            </button>
            <button type="button" className="btn" onClick={() => setWarning(false)}>
              Back
            </button>
          </div>
        ) : (
          <div className="button-row">
            <button
              type="button"
              className="btn"
              autoFocus
              disabled={busy}
              onClick={() => (problemCount > 0 ? setWarning(true) : void run())}
            >
              Export…
            </button>
            <button type="button" className="btn" disabled={busy} onClick={onClose}>
              {saved ? 'Close' : 'Cancel'}
            </button>
          </div>
        )}
        {status && <p className="muted" role="status">{status}</p>}
      </div>
    </div>
  )
}
```

(Name the state `askAnyway` rather than `warning_` if you prefer; keep the behaviour.)

- [ ] **Step 4: Add the button and wire it**

`LessonList.tsx`: add `onExport(): void` to `LessonListProps` and, after Save As…:

```tsx
          <button type="button" className="btn" disabled={steps.length === 0} onClick={p.onExport}>
            Export…
          </button>
```

(`steps` is `p.kept?.lesson.steps ?? []`, so no lesson also means disabled.)

`ControlScreen.tsx`:
- State next to the other dialogs: `const [lessonExportOpen, setLessonExportOpen] = useState(false)` and `const [lessonExportPrefs, setLessonExportPrefs] = useState(DEFAULT_LESSON_EXPORT_PREFS)`.
- Add `lessonExportOpen` to `dialogOpen`.
- Pass `onExport={() => setLessonExportOpen(true)}` to `<LessonList>`.
- Render after the `ExportPanel` block:

```tsx
      {lessonExportOpen && lesson.kept && (
        <LessonExportDialog
          problemCount={lessonProblems.filter(Boolean).length}
          prefs={lessonExportPrefs}
          onPrefs={setLessonExportPrefs}
          onExport={prefs => api().exportLesson({ lesson: withCatalogTitles(lesson.kept!.lesson, maps ?? []), ...prefs })}
          onClose={() => setLessonExportOpen(false)}
        />
      )}
```

`control.css`: if the dialog needs anything beyond the `export-panel` styles (for example a narrower width), add a `.lesson-export` rule next to `.export-panel`; keep it small.

`HelpPanel.tsx`: where the AI paragraph was (after the format `<li>`), add:

```tsx
          <li>
            <strong>Export…</strong> saves the lesson as a Word document or a PDF: the title, each passage with its verses, each map
            as a picture (zoomed as you saved it), and your notes. Untick <strong>Include my notes</strong> for a handout for the
            class. <strong>Open it when saved</strong> opens the file in Word or your PDF reader. Steps marked ⚠ appear as
            &quot;not found&quot;.
          </li>
```

- [ ] **Step 5: Run the tests**

Run: `npm test` and `npm run typecheck`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/LessonExportDialog.tsx src/renderer/src/control/LessonList.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/HelpPanel.tsx src/renderer/src/control/control.css tests/renderer/LessonExportDialog.test.tsx tests/renderer/LessonList.test.tsx tests/renderer/HelpPanel.test.tsx
git commit -m "feat(lessons): Export… button and the Export lesson dialog"
```

---

### Task 8: The instruction videos

**Files:**
- Delete: `videos/scripts/12-lessons-ai.ts`
- Create: `videos/scripts/12-lessons-export.ts`
- Modify: `videos/scripts/index.ts`, `videos/list.ts`, `videos/scripts/00-overview.ts` (scene 15 only), `videos/tool/demo.ts`, `videos/tool/model.ts`, `videos/tool/director.ts`, `videos/tool/app.ts`, `e2e/support/standIns.ts`, `videos/voiceover.md` (regenerated), `videos/README.md` if it names video 12
- Test: `npm run videos:check` (the existing catalogue and script checks), `npm test`

**Interfaces:**
- Consumes: Task 7's Export… button and dialog (names and labels as in Global Constraints); Task 9 adds `stubOpenPath` to `e2e/support/standIns.ts` — this task adds it first if Task 9 has not (see Step 3).
- Produces: `videos/list.ts` entry `{ number: 12, slug: 'lessons-export', title: 'Lessons 2: saving a lesson as Word or PDF', target: '1½ min', topics: ['lessons'] }`; `SCRIPTS['12-lessons-export']`.

Keep video 00's scene count the same: the user has already recorded 00-01 to 00-12, and the voiceover files are named by scene number. Scene 15 (the chatbot scene) is rewritten in place. Video 11 does not mention the chatbot video; leave it.

- [ ] **Step 1: Remove the clipboard stand-in**

The app no longer has clipboard calls (Task 1). Remove:
- `installClipboardStandIn`, `setClipboard`, `getClipboard` and the `clip` field from `e2e/support/standIns.ts` (and the clipboard sentence from its top comment; `g.e2e ??= { dialogs: [] }`).
- The `installClipboardStandIn(app)` call and import in `videos/tool/app.ts`.
- `setClipboard` from the `Director` interface in `videos/tool/model.ts` and from `videos/tool/director.ts`.
- `DEMO_CHATBOT_ANSWER` from `videos/tool/demo.ts`.

- [ ] **Step 2: Stand in for opening files**

Video 12 must not open Word on the recording machine. Add to `e2e/support/standIns.ts` (if Task 9 has not already):

```ts
/** Replaces shell.openPath so no program starts; records the paths the app asked to open in globalThis.e2e.opened. */
export async function stubOpenPath(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], opened: [] }
    g.e2e.opened = []
    shell.openPath = async (path: string) => {
      g.e2e.opened.push(path)
      return ''
    }
  })
}

/** The paths the app asked to open since the last stubOpenPath. */
export function openedPaths(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.opened)
}
```

with `opened: string[]` added to `E2eState`. In `videos/tool/app.ts`, call `await stubOpenPath(app)` where the clipboard stand-in was installed.

- [ ] **Step 3: Write video 12**

`videos/scripts/12-lessons-export.ts` — read `11-lessons-build.ts` and `13-lessons-teach.ts` first for the setup pattern (`workFolder`, `writeDemoLesson`, opening the lesson before recording) and use the same. The demo lesson is `DEMO_LESSON` (The Good Shepherd: Psalm 23, John 10:11-16, the Palestine map, Luke 15:3-7). Scenes (10–40 words each; plain, accurate wording):

```ts
import { join } from 'node:path'
import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'
import { workFolder } from '../tool/workFolder'
import { helpAt, verseBox } from './ui'

const lists = (d: Director) => d.page.getByRole('region', { name: 'Lists' })
const dialog = (d: Director) => d.page.getByRole('dialog', { name: 'Export lesson' })

export const lessonsExport: VideoScript = {
  async setup(d) {
    // Same as video 13's setup: open Lists, the Lesson tab, and the demo lesson (adapt to the helpers that file uses).
    await verseBox(d).waitFor()
    const head = lists(d).getByRole('button', { name: /Lists/ })
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
    await lists(d).getByRole('tab', { name: 'Lesson' }).click()
    const file = writeDemoLesson(d.work)
    await d.stubDialogs({ open: file })
    await lists(d).getByRole('button', { name: 'Open…', exact: true }).click()
    await d.stubDialogs({ save: join(d.work, 'The Good Shepherd.docx') })
  },
  scenes: [
    {
      narration:
        'This video shows how to save a lesson as a Word document or a PDF: your own teaching notes, or a handout for the class.',
    },
    {
      narration: 'Open the lesson in the Lesson tab, then click Export, next to Save As. The Export lesson window opens.',
      run: async d => {
        await d.click(lists(d).getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(900)
      },
    },
    {
      narration:
        'Choose Word if you want to change the text afterwards, or PDF for a file that looks the same everywhere. Each passage comes with its verses, and each map as a picture.',
      run: async d => {
        await d.point(dialog(d).getByLabel('Word (.docx)'))
        await d.pause(900)
        await d.point(dialog(d).getByLabel('PDF'))
        await d.pause(900)
      },
    },
    {
      narration:
        'Include my notes puts your notes under each step, for you as the teacher. Untick it to make a handout for the class without them.',
      run: async d => {
        await d.click(dialog(d).getByLabel('Include my notes'))
        await d.pause(700)
        await d.click(dialog(d).getByLabel('Include my notes'))
      },
    },
    {
      narration:
        'Open it when saved opens the file straight away, in Word or in your PDF reader. Click Export, choose where to save it, and the app tells you it is saved.',
      run: async d => {
        await d.point(dialog(d).getByLabel('Open it when saved'))
        await d.click(dialog(d).getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(1500)
        await d.point(dialog(d).getByText(/^Saved:/))
      },
    },
    {
      narration:
        'A step marked with a warning cannot be shown, so it appears as not found, and the app asks before saving. You will find this in Help, under Lessons and the Recent list.',
      run: async d => {
        await d.click(dialog(d).getByRole('button', { name: 'Close', exact: true }))
        await helpAt(d, 'Lessons and the Recent list')
      },
    },
  ],
}
```

`workFolder` and `join` are only needed if the setup pattern you copy uses them; remove unused imports. The saved file goes to `d.work`, which is inside `videos/recordings` (never a path with the user's Windows name).

`videos/scripts/index.ts`: replace the `lessonsAi` import and the `'12-lessons-ai': lessonsAi` entry with `lessonsExport` / `'12-lessons-export': lessonsExport`.

`videos/list.ts`: replace the video 12 line with the entry under **Produces**.

- [ ] **Step 4: Rewrite overview scene 15**

In `videos/scripts/00-overview.ts`, replace the chatbot scene (the one whose narration starts `'A chatbot can write a lesson for you.`) with:

```ts
    {
      narration:
        'Export saves a lesson as a Word document or a PDF, with the verses and the maps, and your notes if you want them. Untick the notes for a handout.',
      run: async d => {
        const lists = d.page.getByRole('region', { name: 'Lists' })
        await d.click(lists.getByRole('button', { name: 'Export…', exact: true }))
        await d.pause(900)
        await d.point(d.page.getByRole('dialog', { name: 'Export lesson' }).getByLabel('Include my notes'))
        await d.pause(600)
        await d.click(d.page.getByRole('dialog', { name: 'Export lesson' }).getByRole('button', { name: 'Cancel', exact: true }))
      },
    },
```

Check the scenes before and after it: the scene before leaves a lesson open with at least one step (so Export… is enabled), and the scene after starts by clicking a step. If the lesson is empty at that point, say so in the report and point at the button instead of clicking it.

- [ ] **Step 5: Regenerate the voiceover script and check**

Run: `npm run videos:voiceover`
Expected: `videos/voiceover.md` has `## 12 · Lessons 2: saving a lesson as Word or PDF` and the new 00-15 text, and no `chatbot`, `Copy AI prompt` or `Paste lesson` (check with `grep -n -i "chatbot\|AI prompt\|Paste lesson" videos/voiceover.md` — no output).

Run: `npm run videos:check` (or the check command `videos/README.md` names), `npm test`, `npm run typecheck`
Expected: all pass.

If `videos/README.md` names the old video 12, update that line.

Do not touch `videos/audio`. Old generated files `videos/out/12-lessons-ai.*` are git-ignored build output: delete them with `rm -f videos/out/12-lessons-ai.*` so `check-videos` does not see a stale video, and note it in the report. Do not record or build videos in this task (the user records audio first).

- [ ] **Step 6: Commit**

```bash
git add videos/scripts/12-lessons-export.ts videos/scripts/index.ts videos/list.ts videos/scripts/00-overview.ts videos/tool/demo.ts videos/tool/model.ts videos/tool/director.ts videos/tool/app.ts e2e/support/standIns.ts videos/voiceover.md
git rm videos/scripts/12-lessons-ai.ts
git commit -m "feat(videos): video 12 shows lesson export; overview scene 15 too"
```

(Add `videos/README.md` if changed.)

---

### Task 9: End-to-end export test

**Files:**
- Modify: `e2e/lessons.spec.ts`, `e2e/support/standIns.ts` (only if `stubOpenPath` is not there yet; see Task 8 Step 2 for its code)

**Interfaces:**
- Consumes: Task 7's dialog; `stubOpenPath(app)` and `openedPaths(app)` from `e2e/support/standIns.ts`; the Good Samaritan lesson file written in section G (`join(work, 'The Good Samaritan.txt')`, 2 ⚠ steps, one found map).

- [ ] **Step 1: Write the test**

Add after section K:

```ts
test.describe('L. Export', () => {
  test('L1-L4', async () => {
    const samaritan = join(work, 'The Good Samaritan.txt')
    const exportDialog = () => page.getByRole('dialog', { name: 'Export lesson' })
    await test.step('(setup: open the Good Samaritan lesson; no program opens files)', async () => {
      await standIns.stubOpenPath(app)
      await openLists()
      await stubDialogs({ open: samaritan })
      await button('Open…').click()
      if (await button("Don't save").isVisible()) await button("Don't save").click()
      await expect(title()).toHaveText('The Good Samaritan')
    })
    await test.step('L1 Export… asks about the 2 ⚠ steps, then saves a Word file and opens it', async () => {
      const docx = join(work, 'Samaritan notes.docx')
      await stubDialogs({ save: docx })
      await button('Export…').click()
      await expect(exportDialog().getByLabel('Word (.docx)')).toBeChecked()
      await exportDialog().getByRole('button', { name: 'Export…' }).click()
      await expect(exportDialog()).toContainText(`2 steps can't be shown (⚠). They will appear as "not found". Export anyway?`)
      await exportDialog().getByRole('button', { name: 'Export anyway' }).click()
      await expect(exportDialog()).toContainText('Saved: Samaritan notes.docx')
      expect((await dialogs())[0].defaultPath).toBe('The Good Samaritan.docx')
      const bytes = readFileSync(docx)
      expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK')
      expect(bytes.length).toBeGreaterThan(50_000) // the map picture is in it
      expect(await standIns.openedPaths(app)).toEqual([docx])
    })
    await test.step('L2 a PDF handout without notes, not opened', async () => {
      const pdf = join(work, 'Samaritan handout.pdf')
      await stubDialogs({ save: pdf })
      await standIns.stubOpenPath(app)
      await exportDialog().getByLabel('PDF').check()
      await exportDialog().getByLabel('Include my notes').uncheck()
      await exportDialog().getByLabel('Open it when saved').uncheck()
      await exportDialog().getByRole('button', { name: 'Export…' }).click()
      await exportDialog().getByRole('button', { name: 'Export anyway' }).click()
      await expect(exportDialog()).toContainText('Saved: Samaritan handout.pdf')
      expect(readFileSync(pdf).subarray(0, 5).toString('latin1')).toBe('%PDF-')
      expect(await standIns.openedPaths(app)).toEqual([])
    })
    await test.step('L3 the choices are kept when the dialog opens again', async () => {
      await exportDialog().getByRole('button', { name: 'Close' }).click()
      await button('Export…').click()
      await expect(exportDialog().getByLabel('PDF')).toBeChecked()
      await expect(exportDialog().getByLabel('Include my notes')).not.toBeChecked()
      await expect(exportDialog().getByLabel('Open it when saved')).not.toBeChecked()
    })
    await test.step('L4 Esc closes the dialog and leaves the lesson alone', async () => {
      await page.keyboard.press('Escape')
      await expect(exportDialog()).toHaveCount(0)
      await expect(title()).toHaveText('The Good Samaritan')
    })
  })
})
```

Use the file's own helpers (`openLists`, `button`, `title`, `stubDialogs`, `dialogs`, `work`, `page`, `app`); add `readFileSync` to the `node:fs` import if needed. If `button('Export…')` matches the dialog's own Export… button too once the dialog is open, scope the Lesson list one with `lists()`.

- [ ] **Step 2: Run it**

Run: `npm run build` then `npx playwright test e2e/lessons.spec.ts`
Expected: PASS.

Then the whole e2e suite: `npm run e2e`
Expected: all pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/lessons.spec.ts
git commit -m "test(e2e): export a lesson to Word and PDF"
```

(Add `e2e/support/standIns.ts` if you changed it.)

---

### Task 10: Packaged check

**Files:** none changed unless a problem is found.

- [ ] **Step 1: Build an unpacked copy and check docx is packed**

Run: `npx electron-vite build && npx electron-builder --win --dir`
Then: `npx asar list release/win-unpacked/resources/app.asar | grep -c "node_modules/docx/"`
Expected: a number above 0 (docx ships). Also `npx asar list release/win-unpacked/resources/app.asar | grep -c "node_modules/fflate/"` may be above 0 (docx needs it at run time).

- [ ] **Step 2: Start it and export once by hand-free check**

Run the packaged app with Playwright as `e2e/lessons.spec.ts` does, but pointed at `release/win-unpacked/BibleDisplay.exe`, or simply start `release/win-unpacked/BibleDisplay.exe` and confirm it opens without an error dialog, then close it (only the process you started). Report what you did.

- [ ] **Step 3: Report**

No commit unless something had to change. If `package.json` `build.files` needed a change for docx to ship, commit that with `fix(build): ship docx in the installer`.

---

## Self-review notes

- Spec Part 1 → Task 1 (code, Help, tests, e2e) and Task 8 (video stand-ins). Part 2 → Tasks 2–7, 9, 10. Part 3 → Task 8. Video 11 needs no change (it does not mention the chatbot video); recorded audio 00-01…00-12 is unaffected because scene 15 is replaced in place.
- The "Open it when saved" choice, the opening of only the written file and the "no program" message → Tasks 2, 6 and 7.
- The neutral document carries a level on headings so a multi-reference step can label each part.
