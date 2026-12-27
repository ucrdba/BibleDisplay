# Teacher View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While presenting, the teacher sees on one screen what the class sees, the step's note in large letters, the next step, and the time left.

**Architecture:** `TeacherView` lies over the study window, which stays mounted and is made inert behind it. It draws what `usePresenting`, `useLesson` and the settings already hold, and steps, blanks and scrolls through the same functions as today, so it never sends anything itself. The clock's words are a pure rule worked out from the time now and the end time.

**Tech Stack:** Electron 44, React 19, TypeScript 7, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-teacher-view-design.md`

All the code below was built and run in a copy of the project while this plan was written: types clean, every unit test and every real app test passing, and its pictures looked at in light, dark, a narrow window and without a lesson.

## Global Constraints

- Opening it, closing it and setting its clock send nothing to the display. `usePresenting` stays the only code that does so.
- Esc in it closes it and clears nothing, does not count as the first of two, and does nothing more while held down. `/` goes back to the verse box.
- It can be open only while presenting, and never together with another of the app's windows (Help, Settings, practice…).
- In the study window every key keeps its meaning.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/classClock.test.ts`. Types: `npm run typecheck`.

---

### Task 1: The time left, and what is remembered

**Files:** Create `src/shared/classClock.ts`; modify `src/shared/studyPrefs.ts`; tests `tests/shared/classClock.test.ts`, `tests/shared/studyPrefs.test.ts`.

**Interfaces — Produces:** `classTime(ends: string, now: Date): { text: string; soon: boolean }`, `clockText(now)`, `isClassEnd(v): v is string`; `StudyPrefs.classEnds: string | null`, `StudyPrefs.teacherNoteSize: number`, `stepNoteSize(size, 1 | -1)`.

- [ ] **Step 1: Write the failing tests.** `tests/shared/classClock.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { classTime, isClassEnd } from '../../src/shared/classClock'

const now = (h: number, m: number, s = 0) => new Date(2026, 11, 27, h, m, s)

describe('the time left in class', () => {
  it('rounds the minutes up, and stands out for the last five', () => {
    expect(classTime('10:45', now(10, 22))).toEqual({ text: '23 minutes left', soon: false })
    expect(classTime('10:45', now(10, 22, 30))).toEqual({ text: '23 minutes left', soon: false })
    expect(classTime('10:45', now(10, 39))).toEqual({ text: '6 minutes left', soon: false })
    expect(classTime('10:45', now(10, 40))).toEqual({ text: '5 minutes left', soon: true })
    expect(classTime('10:45', now(10, 44, 59))).toEqual({ text: '1 minute left', soon: true })
  })

  it('says when class is over, and by how much', () => {
    expect(classTime('10:45', now(10, 45))).toEqual({ text: 'Class is over', soon: true })
    expect(classTime('10:45', now(10, 45, 59)).text).toBe('Class is over')
    expect(classTime('10:45', now(10, 46)).text).toBe('1 minute over')
    expect(classTime('10:45', now(11, 45, 59)).text).toBe('60 minutes over')
  })

  it('shows only the end time more than three hours before it or an hour after', () => {
    expect(classTime('10:45', now(7, 45)).text).toBe('180 minutes left')
    for (const t of [now(7, 44), now(11, 46), now(20, 0)]) expect(classTime('10:45', t)).toEqual({ text: expect.stringMatching(/^Class ends 10:45/), soon: false })
  })

  it('works over midnight', () => {
    expect(classTime('00:15', now(23, 50)).text).toBe('25 minutes left')
    expect(classTime('23:50', now(0, 5)).text).toBe('15 minutes over')
  })

  it('takes only a real time', () => {
    for (const good of ['00:00', '10:45', '23:59']) expect(isClassEnd(good)).toBe(true)
    for (const bad of ['', '24:00', '9:30', '10:60', '10:45:00', null, 1045]) expect(isClassEnd(bad)).toBe(false)
  })
})
```

```diff
--- a/tests/shared/studyPrefs.test.ts
+++ b/tests/shared/studyPrefs.test.ts
@@ -1,5 +1,5 @@
 import { describe, expect, it } from 'vitest'
 import { DEFAULT_COLUMN_WIDTHS } from '../../src/shared/columns'
-import { DEFAULT_STUDY_PREFS, normalizeStudyPrefs, stepReadingSize } from '../../src/shared/studyPrefs'
+import { DEFAULT_STUDY_PREFS, normalizeStudyPrefs, stepNoteSize, stepReadingSize } from '../../src/shared/studyPrefs'
 
 describe('normalizeStudyPrefs', () => {
@@ -20,8 +20,18 @@
       studyOrder: ['notes', 'maps', 'display', 'harmony', 'strongs', 'crossrefs', 'commentary', 'dictionary'],
       planTitle: 'Our church',
+      classEnds: '10:45',
+      teacherNoteSize: 40,
     }
     expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
   })
 
+  it('keeps only a real end of class, and a note size that can be read', () => {
+    expect(normalizeStudyPrefs({})).toMatchObject({ classEnds: null, teacherNoteSize: 28 })
+    expect(normalizeStudyPrefs({ classEnds: '25:00', teacherNoteSize: 500 })).toMatchObject({ classEnds: null, teacherNoteSize: 72 })
+    expect(normalizeStudyPrefs({ classEnds: 1045, teacherNoteSize: 'big' })).toMatchObject({ classEnds: null, teacherNoteSize: 28 })
+    expect(stepNoteSize(28, 1)).toBe(32)
+    expect(stepNoteSize(18, -1)).toBe(18)
+  })
+
   it('forgets an event that is not in the harmony', () => {
     const { harmony, front } = normalizeStudyPrefs({ harmony: '999', front: 'harmony' })
```

- [ ] **Step 2:** Run both. Expected: they fail, the module and the settings are not there.
- [ ] **Step 3: The rule**, in `src/shared/classClock.ts`

```ts
const MINUTE = 60_000
/** The end time is kept from week to week, so the time left shows only around it. */
const SHOWN_BEFORE = 180
const SHOWN_AFTER = 60
/** The last minutes of class stand out. */
const NEARLY_OVER = 5

/** "HH:MM", as a time box gives it. */
export const isClassEnd = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

export interface ClassTime {
  text: string
  /** The last minutes, or past the end. */
  soon: boolean
}

export const clockText = (now: Date) => now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const at = (ends: string, now: Date, day: number) => {
  const [h, m] = ends.split(':').map(Number)
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, h, m)
}

/** What to say of the time left until class ends. Worked out from the time each time, never counted down. */
export function classTime(ends: string, now: Date): ClassTime {
  // Yesterday's and tomorrow's too: a class can end after midnight.
  for (const day of [0, -1, 1]) {
    const left = at(ends, now, day).getTime() - now.getTime()
    if (left > SHOWN_BEFORE * MINUTE || left <= -(SHOWN_AFTER + 1) * MINUTE) continue
    if (left > 0) {
      const n = Math.ceil(left / MINUTE)
      return { text: `${n} ${n === 1 ? 'minute' : 'minutes'} left`, soon: n <= NEARLY_OVER }
    }
    const over = Math.floor(-left / MINUTE)
    return { text: over === 0 ? 'Class is over' : `${over} ${over === 1 ? 'minute' : 'minutes'} over`, soon: true }
  }
  return { text: `Class ends ${clockText(at(ends, now, 0))}`, soon: false }
}
```

```diff
--- a/src/shared/studyPrefs.ts
+++ b/src/shared/studyPrefs.ts
@@ -4,4 +4,5 @@
 import { FIRST_CHAPTER, normalizeChapter, type ChapterRef } from './chapters'
 import { normalizeStudyOrder, type StudySection } from './studyOrder'
+import { isClassEnd } from './classClock'
 import { entryById } from './harmony'
 import type { MapView } from './maps'
@@ -68,4 +69,8 @@
   /** The title of a printed reading plan. */
   planTitle: string
+  /** When class ends ("10:45"), for the teacher view's clock, or null. */
+  classEnds: string | null
+  /** The size of the note in the teacher view. */
+  teacherNoteSize: number
 }
 
@@ -73,4 +78,7 @@
 export const READING_SIZE_MAX = 60
 const READING_SIZE_STEP = 2
+const NOTE_SIZE_MIN = 18
+const NOTE_SIZE_MAX = 72
+const NOTE_SIZE_STEP = 4
 
 export const DEFAULT_STUDY_PREFS: StudyPrefs = {
@@ -93,4 +101,6 @@
   studyOrder: normalizeStudyOrder(null),
   planTitle: DEFAULT_PLAN_TITLE,
+  classEnds: null,
+  teacherNoteSize: 28,
 }
 
@@ -99,4 +109,8 @@
 export const stepReadingSize = (size: number, dir: 1 | -1) => clampSize(size + dir * READING_SIZE_STEP)
 
+const clampNote = (n: number) => Math.min(NOTE_SIZE_MAX, Math.max(NOTE_SIZE_MIN, Math.round(n)))
+
+export const stepNoteSize = (size: number, dir: 1 | -1) => clampNote(size + dir * NOTE_SIZE_STEP)
+
 type Obj = Record<string, unknown>
 const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})
@@ -139,4 +153,7 @@
     studyOrder: normalizeStudyOrder(r.studyOrder),
     planTitle: typeof r.planTitle === 'string' ? r.planTitle.slice(0, PLAN_TITLE_MAX) : D.planTitle,
+    classEnds: isClassEnd(r.classEnds) ? r.classEnds : null,
+    teacherNoteSize:
+      typeof r.teacherNoteSize === 'number' && Number.isFinite(r.teacherNoteSize) ? clampNote(r.teacherNoteSize) : D.teacherNoteSize,
   }
 }
```

- [ ] **Step 4:** Run both and `npm run typecheck`. Everything passes.
- [ ] **Step 5:** Commit: `feat(teacher view): the time left in class`.

### Task 2: The teacher view

**Files:** Create in `src/renderer/src/control/`: `ClassClock.tsx`, `useNextStep.ts`, `TeacherView.tsx`, `teacherView.css`. Modify in the same folder: `keys.ts`, `PreviewPanel.tsx`, `PresentBar.tsx`, `ControlScreen.tsx`. Tests: `tests/renderer/TeacherView.test.tsx`, `tests/renderer/themeCss.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:** key actions `{ type: 'teacher' }` (T) and `{ type: 'verseBox' }` (/); `PreviewPanel` takes `markName?`; `PresentBar` takes `onTeacher?`; `useNextStep(step, index, maps): { groups, map }`.

- [ ] **Step 1: Write the failing tests.** `tests/renderer/TeacherView.test.tsx`

```tsx
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson } from '../../src/shared/lesson'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { EXODUS } from '../helpers/fakeMaps'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 27, 10, 22) }))
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

const LESSON: KeptLesson = {
  lesson: {
    title: 'The Exodus',
    opening: 'Pray first.',
    steps: [
      { kind: 'passage', text: 'ps 23:1-2', note: 'Read slowly.\nAsk who the shepherd is.' },
      { kind: 'map', name: EXODUS.title, view: null, note: 'Trace the route.' },
      { kind: 'passage', text: 'ps 999', note: '' },
      { kind: 'passage', text: 'jn 3:16', note: '' },
    ],
  },
  path: null,
  dirty: false,
}
type Api = Awaited<ReturnType<typeof openStudyWindow>>
const sent = (api: Api) => (api.present.mock.lastCall![0] as DisplayState).groups.map(g => g.label)
const teacher = () => find('.teacher')
const part = (name: string) => find(`.teacher section[aria-label="${name}"]`)
const inTeacher = (label: string) => (all('.teacher button') as HTMLButtonElement[]).find(b => b.textContent?.trim() === label || b.title === label)

async function teach(overrides: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getMapCatalog: vi.fn(async () => [EXODUS]),
    getStudyPrefs: vi.fn(async () => DEFAULT_STUDY_PREFS),
    ...overrides,
  })
  await click(button('Present ▶'))
  await click(button('Teacher view'))
  return api
}

describe('opening and closing the teacher view', () => {
  it('can be opened only while presenting, with the button or T, but not by typing', async () => {
    await openStudyWindow()
    ;(document.activeElement as HTMLElement).blur()
    await press('t')
    expect(teacher()).toBeNull()
    expect(button('Teacher view')).toBeUndefined()
    await click(button('Present ▶'))
    find(VERSE_BOX)!.focus()
    await press('t', {}, find(VERSE_BOX)!)
    expect(teacher()).toBeNull()
    find(VERSE_BOX)!.blur()
    await press('t')
    expect(teacher()).not.toBeNull()
    // The window behind cannot be used, but it is still there.
    expect(find('.control')!.hasAttribute('inert')).toBe(true)
    await click(button('Back to study window'))
    expect(teacher()).toBeNull()
    expect(find('.control')!.hasAttribute('inert')).toBe(false)
  })

  it('goes back with Esc, which clears nothing and is not the first of two', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await click(button('Teacher view'))
    const times = api.present.mock.calls.length
    await press('Escape')
    expect(teacher()).toBeNull()
    // Still held down.
    await press('Escape', { repeat: true })
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('jn 3:16')
    expect(api.present.mock.calls.length).toBe(times)
    expect(sent(api)).toEqual(['John 3:16'])
    await press('Escape')
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('')
    expect(document.activeElement).not.toBe(find(VERSE_BOX))
    await press('Escape')
    expect(document.activeElement).toBe(find(VERSE_BOX))
  })

  it('goes to the verse box with /, and the class sees no change', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await click(button('Teacher view'))
    const times = api.present.mock.calls.length
    await press('/')
    expect(teacher()).toBeNull()
    const box = find<HTMLInputElement>(VERSE_BOX)!
    expect(document.activeElement).toBe(box)
    expect([box.value, box.selectionStart, box.selectionEnd]).toEqual(['jn 3:16', 0, 7])
    expect(api.present.mock.calls.length).toBe(times)
  })

  it('closes when the display closes, and does not come back with the next one', async () => {
    let ended = () => {}
    await teach({ onPresentingEnded: vi.fn((cb: () => void) => ((ended = cb), () => {})) })
    expect(teacher()).not.toBeNull()
    await settle(() => ended())
    expect(teacher()).toBeNull()
    await click(button('Present ▶'))
    expect(teacher()).toBeNull()
  })

  it('gives way to Help and to Search', async () => {
    await teach()
    await press('F1')
    expect(teacher()).toBeNull()
    expect(find('.help, [aria-label="Help"]')).not.toBeNull()
    await press('Escape')
    expect(teacher()).toBeNull()
    await press('t')
    await press('f', { ctrlKey: true })
    expect(teacher()).toBeNull()
  })
})

describe('teaching from it', () => {
  it('shows the note, the step and the next one, and N, P and the buttons step the lesson', async () => {
    const api = await teach()
    expect(find('.teacher__step')!.textContent).toBe('4 steps · The Exodus')
    expect(part('My note')!.textContent).toContain('Pray first.')
    expect(part('Next')!.textContent).toContain('Psalms 23:1-2')
    await press('n')
    expect(sent(api)).toEqual(['Psalms 23:1-2'])
    expect(find('.teacher__step')!.textContent).toBe('Step 1 of 4 · The Exodus')
    expect(find('.teacher__words p')!.textContent).toBe('Read slowly.\nAsk who the shepherd is.')
    expect(part('The class sees')!.textContent).toContain('Psalms 23:1-2')
    // The next one is a map.
    expect(part('Next')!.querySelector('img')!.alt).toBe(EXODUS.title)
    await click(inTeacher('Next ›'))
    expect((api.present.mock.lastCall![0] as DisplayState).map!.id).toBe(EXODUS.id)
    // The one after it does not exist: known before getting there.
    expect(part('Next')!.querySelector('.warn')).not.toBeNull()
    await press('n')
    expect(part('My note')!.querySelector('.warn')).not.toBeNull()
    await press('PageDown')
    expect(sent(api)).toEqual(['John 3:16'])
    expect(part('My note')!.textContent).toContain('No note for this step')
    expect(part('Next')!.textContent).toBe('Last step')
    expect(inTeacher('Next ›')!.disabled).toBe(true)
    await press('p')
    await press('p')
    expect(find('.teacher__step')!.textContent).toBe('Step 2 of 4 · The Exodus')
  })

  it('never shows the verses of another step as the next', async () => {
    const waiting: { text: string; done(): void }[] = []
    const lesson = { ...LESSON.lesson, steps: ['ps 1:1', 'ps 2:1', 'ps 3:1'].map(text => ({ kind: 'passage' as const, text, note: '' })) }
    await teach({
      getLesson: vi.fn(async () => ({ ...LESSON, lesson })),
      loadGroups: vi.fn((refs: RefGroup[]) => new Promise(done => waiting.push({ text: refs[0].label, done: () => done(fakeGroups(refs)) }))) as ControlApi['loadGroups'],
    })
    const finish = (label: string) => settle(() => waiting.filter(w => w.text === label).forEach(w => w.done()))
    await finish('Psalms 1:1')
    expect(find('.teacher__verses')!.textContent).not.toBe('')
    await press('n')
    expect(part('Next')!.textContent).toContain('Psalms 2:1')
    expect(find('.teacher__verses')!.textContent).toBe('')
    await press('n')
    expect(part('Next')!.textContent).toContain('Psalms 3:1')
    await finish('Psalms 2:1')
    expect(find('.teacher__verses')!.textContent).toBe('')
    await finish('Psalms 3:1')
    expect(find('.teacher__verses')!.textContent).not.toBe('')
  })

  it('scrolls the display with the arrows, blanks it, and does not send', async () => {
    const api = await teach()
    await press('n')
    api.scroll.mockClear()
    await press('ArrowDown')
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'lineDown' })
    await click(inTeacher('Scroll the display down'))
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'pageDown' })
    await press('b')
    expect((api.present.mock.lastCall![0] as DisplayState).blank).toBe(true)
    expect(find('.teacher__shown')!.textContent).toContain('blank')
    await press('b')
    const times = api.present.mock.calls.length
    await press('Enter', { ctrlKey: true })
    expect(api.present.mock.calls.length).toBe(times)
  })

  it('keeps its place in the lesson when something else is on the display', async () => {
    const api = await teach()
    await press('n')
    await press('/')
    await show('rom 8:28')
    expect(sent(api)).toEqual(['Romans 8:28'])
    await click(button('Teacher view'))
    expect(find('.teacher__shown')!.textContent).toBe('Romans 8:28')
    expect(find('.teacher__step')!.textContent).toContain('Step 1 of 4')
    expect(part('Next')!.querySelector('img')).not.toBeNull()
  })

  it('without a lesson shows only the display and the clock', async () => {
    await teach({ getLesson: vi.fn(async () => null) })
    expect(part('The class sees')).not.toBeNull()
    expect(part('My note')).toBeNull()
    expect(part('Next')).toBeNull()
    expect(inTeacher('Next ›')).toBeUndefined()
    expect(find('.class-clock__time')!.textContent).toMatch(/^10:22/)
  })

  it('remembers the size of the note', async () => {
    const api = await teach()
    await click(inTeacher('Bigger note'))
    expect(find('.teacher__words')!.style.fontSize).toBe('32px')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ teacherNoteSize: 32 }))
  })
})

describe('the clock', () => {
  it('is set by a click, kept with Enter, left with Esc, and cleared', async () => {
    const api = await teach()
    const times = api.present.mock.calls.length
    const left = () => find('.class-clock__left')!
    expect(left().textContent).toBe('Set when class ends')
    await click(left())
    await type('.class-clock input', '10:45')
    await press('Enter', {}, find('.class-clock input')!)
    expect(left().textContent).toBe('23 minutes left')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ classEnds: '10:45' }))
    await click(left())
    await type('.class-clock input', '11:00')
    await press('Escape', {}, find('.class-clock input')!)
    expect(teacher()).not.toBeNull()
    expect(left().textContent).toBe('23 minutes left')
    // A click elsewhere keeps it.
    await click(left())
    await type('.class-clock input', '10:25')
    await settle(() => inTeacher('Blank')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })))
    expect(left().textContent).toBe('3 minutes left')
    expect(left().className).toContain('is-soon')
    await click(left())
    await click(inTeacher('Clear'))
    expect(left().textContent).toBe('Set when class ends')
    expect(api.present.mock.calls.length).toBe(times)
  })
})
```

```diff
--- a/tests/renderer/themeCss.test.ts
+++ b/tests/renderer/themeCss.test.ts
@@ -7,7 +7,7 @@
 
 /** The Strong's preview rule must match the display's, which has no theme, so it keeps its own see-through yellow. */
-const withoutPreviewRule = (text: string) => text.replace(/\r?\n\r?\n::highlight\(strongs-preview\) \{[^}]*\}/, '')
+const withoutPreviewRule = (text: string) => text.replace(/\r?\n\r?\n::highlight\(strongs-(preview|teacher)\) \{[^}]*\}/, '')
 
-describe.each(['control.css', 'reading.css'])('%s', name => {
+describe.each(['control.css', 'reading.css', 'teacherView.css'])('%s', name => {
   it('uses only colors that change with Light and Dark', () => {
     // Shadows are black in both looks, so lines that draw one are allowed.
```

- [ ] **Step 2:** Run them. Expected: they fail, there is no Teacher view button and no stylesheet.
- [ ] **Step 3: The clock**, `src/renderer/src/control/ClassClock.tsx`

```tsx
import { useEffect, useRef, useState } from 'react'
import { classTime, clockText, isClassEnd } from '../../../shared/classClock'

interface Props {
  /** When class ends ("10:45"), or null. */
  ends: string | null
  onEnds(ends: string | null): void
}

/** The time of day, and the time left until class ends. The class never sees it. */
export function ClassClock({ ends, onEnds }: Props) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => {
      const next = new Date()
      setNow(was => (Math.floor(was.getTime() / 60_000) === Math.floor(next.getTime() / 60_000) ? was : next))
    }, 1000)
    return () => clearInterval(timer)
  }, [])
  /** What is in the time box, while it is open. */
  const [draft, setDraft] = useState<string | null>(null)
  const box = useRef<HTMLSpanElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (draft !== null) input.current?.focus()
  }, [draft !== null])

  const keep = () => {
    if (isClassEnd(draft) && draft !== ends) onEnds(draft)
    setDraft(null)
  }
  const left = ends === null ? null : classTime(ends, now)
  return (
    <div className="class-clock">
      <span className="class-clock__time">{clockText(now)}</span>
      {draft === null ? (
        <button
          type="button"
          className={`class-clock__left${left?.soon ? ' is-soon' : ''}`}
          title="Set when class ends"
          onClick={() => {
            setNow(new Date())
            setDraft(ends ?? '')
          }}
        >
          {left?.text ?? 'Set when class ends'}
        </button>
      ) : (
        <span
          className="class-clock__set"
          ref={box}
          onBlur={e => !box.current?.contains(e.relatedTarget) && keep()}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'BUTTON') return
            // Esc closes only this box, not the teacher view.
            e.preventDefault()
            if (e.key === 'Enter') keep()
            else setDraft(null)
          }}
        >
          <label>
            Class ends <input ref={input} type="time" value={draft} onChange={e => setDraft(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onEnds(null)
              setDraft(null)
            }}
          >
            Clear
          </button>
        </span>
      )}
    </div>
  )
}
```

- [ ] **Step 4: The next step**, `src/renderer/src/control/useNextStep.ts`

```ts
import { useEffect, useState } from 'react'
import type { BibleIndex } from '../../../shared/types'
import type { LessonStep } from '../../../shared/lesson'
import { findMap } from '../../../shared/lessonCheck'
import type { MapEntry } from '../../../shared/maps'
import { parseReferences } from '../../../shared/parser'
import type { DisplayGroup } from '../../../shared/types'

export interface NextStep {
  /** Its verses, once they are loaded. */
  groups: DisplayGroup[]
  map: MapEntry | null
}

/** What the next step of the lesson will show. */
export function useNextStep(step: LessonStep | undefined, index: BibleIndex | null, maps: MapEntry[]): NextStep {
  const text = step?.kind === 'passage' ? step.text : null
  const [loaded, setLoaded] = useState<{ text: string; groups: DisplayGroup[] } | null>(null)
  useEffect(() => {
    if (text === null || !index) return
    const refs = parseReferences(text, index).groups
    if (refs.length === 0) return
    let wanted = true
    window.bible.control
      .loadGroups(refs)
      .then(groups => wanted && setLoaded({ text, groups }))
      // Its reference still shows.
      .catch(() => {})
    return () => {
      wanted = false
    }
  }, [text, index])
  return {
    // Never the verses of another step.
    groups: loaded && loaded.text === text ? loaded.groups : [],
    map: step?.kind === 'map' ? (findMap(step.name, maps) ?? null) : null,
  }
}
```

- [ ] **Step 5: The view**, `src/renderer/src/control/TeacherView.tsx`

```tsx
import { useEffect, useRef } from 'react'
import type { Lesson } from '../../../shared/lesson'
import { mapUrl, type MapEntry } from '../../../shared/maps'
import type { BibleIndex } from '../../../shared/types'
import { shownLabel } from '../../../shared/presenting'
import { stepNoteSize, type Theme } from '../../../shared/studyPrefs'
import type { Styles } from '../../../shared/styles'
import { themeVars } from '../../../shared/theme'
import type { DisplayInfo, ScrollCommand } from '../../../shared/types'
import { ClassClock } from './ClassClock'
import { PreviewPanel } from './PreviewPanel'
import './teacherView.css'
import { useNextStep } from './useNextStep'
import type { Presenting } from './usePresenting'

interface Props {
  theme: Theme
  presenting: Presenting
  styles: Styles
  info: DisplayInfo
  scrollTop: number
  lesson: Lesson | null
  /** The step being taught, or null before the first. */
  current: number | null
  labels: string[]
  problems: (string | null)[]
  index: BibleIndex | null
  maps: MapEntry[]
  noteSize: number
  onNoteSize(size: number): void
  ends: string | null
  onEnds(ends: string | null): void
  onStep(dir: 1 | -1): void
  onScroll(cmd: ScrollCommand): void
  onScale(dir: 1 | -1): void
  onBack(): void
}

/** Over the study window while presenting: what the class sees, the step's note, what comes next, and the time. */
export function TeacherView(p: Props) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus(), [])
  const { shown, blank, reading } = p.presenting
  const steps = p.lesson?.steps ?? []
  const at = p.current
  const step = at === null ? undefined : steps[at]
  const nextAt = at === null ? 0 : at + 1
  const next = useNextStep(steps[nextAt], p.index, p.maps)
  const teaching = steps.length > 0
  const onMap = shown.map !== null
  const note = at === null ? p.lesson?.opening : step?.note
  const problem = at === null ? null : p.problems[at]
  return (
    <div
      ref={root}
      className={`teacher${teaching ? '' : ' teacher--alone'}`}
      role="region"
      aria-label="Teacher view"
      tabIndex={-1}
      style={{ ...themeVars(p.theme), colorScheme: p.theme }}
      // A clicked button does not keep the focus, so the space bar and Enter do not press it again.
      onMouseDown={e => {
        const el = e.target as HTMLElement
        if (el.closest('.class-clock') || !el.closest('button')) return
        e.preventDefault()
        root.current?.focus()
      }}
    >
      <header className="teacher__top">
        <ClassClock ends={p.ends} onEnds={p.onEnds} />
        {teaching && (
          <span className="teacher__step">
            <strong>{at === null ? `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}` : `Step ${at + 1} of ${steps.length}`}</strong> ·{' '}
            {p.lesson!.title}
          </span>
        )}
      </header>
      <main className="teacher__main">
        <section className="teacher__class" aria-label="The class sees">
          <h2>The class sees</h2>
          <div className="teacher__picture">
            <PreviewPanel
              groups={shown.groups}
              strongs={shown.strongs}
              map={shown.map}
              reading={reading}
              hidden={shown.hidden}
              columns={shown.columns}
              styles={p.styles}
              blank={blank}
              info={p.info}
              scrollTop={p.scrollTop}
              onScroll={p.onScroll}
              markName="strongs-teacher"
            />
          </div>
          <p className="teacher__shown">{shownLabel(shown, blank)}</p>
        </section>
        {teaching && (
          <>
            <section className="teacher__note" aria-label="My note">
              <h2>
                My note
                <button type="button" className="btn" title="Smaller note" onClick={() => p.onNoteSize(stepNoteSize(p.noteSize, -1))}>
                  A−
                </button>
                <button type="button" className="btn" title="Bigger note" onClick={() => p.onNoteSize(stepNoteSize(p.noteSize, 1))}>
                  A+
                </button>
              </h2>
              {/* A new step's note starts at its top. */}
              <div key={at} className="teacher__words" style={{ fontSize: p.noteSize }}>
                {problem && <p className="warn">⚠ {problem}</p>}
                {note ? (
                  <p>{note}</p>
                ) : (
                  !problem && <p className="muted">{at === null ? 'Press N or Next to begin.' : 'No note for this step'}</p>
                )}
              </div>
            </section>
            <section className="teacher__next" aria-label="Next">
              {nextAt >= steps.length ? (
                <h2>Last step</h2>
              ) : (
                <>
                  <h2>
                    Next: <strong>{p.labels[nextAt]}</strong>
                  </h2>
                  {p.problems[nextAt] ? (
                    <p className="warn">⚠ {p.problems[nextAt]}</p>
                  ) : next.map ? (
                    <img src={mapUrl(next.map.id)} alt={next.map.title} draggable={false} />
                  ) : (
                    <p className="teacher__verses">
                      {next.groups.flatMap(g => g.verses).map(v => (
                        <span key={`${v.bookId}.${v.chapter}.${v.verse}`}>
                          <sup>{v.verse}</sup>
                          {v.text}{' '}
                        </span>
                      ))}
                    </p>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </main>
      <footer className="teacher__bar">
        {teaching && (
          <>
            <button type="button" className="btn" title="The step before (P)" disabled={at === null || at === 0} onClick={() => p.onStep(-1)}>
              ‹ Previous
            </button>
            <button type="button" className="btn btn--primary" title="The next step (N)" disabled={nextAt >= steps.length} onClick={() => p.onStep(1)}>
              Next ›
            </button>
          </>
        )}
        <button type="button" className={blank ? 'btn btn--active' : 'btn'} title="Hide what the class sees, or bring it back (B)" onClick={p.presenting.toggleBlank}>
          {blank ? 'Unblank' : 'Blank'}
        </button>
        <button type="button" className="btn" title="Scroll the display up" disabled={onMap} onClick={() => p.onScroll({ kind: 'pageUp' })}>
          ▲
        </button>
        <button type="button" className="btn" title="Scroll the display down" disabled={onMap} onClick={() => p.onScroll({ kind: 'pageDown' })}>
          ▼
        </button>
        <button type="button" className="btn" title="Smaller text on the display" disabled={onMap} onClick={() => p.onScale(-1)}>
          A−
        </button>
        <button type="button" className="btn" title="Bigger text on the display" disabled={onMap} onClick={() => p.onScale(1)}>
          A+
        </button>
        <span className="teacher__space" />
        <button type="button" className="btn" title="Back to the study window (Esc). Press / to go to the verse box." onClick={p.onBack}>
          Back to study window
        </button>
      </footer>
    </div>
  )
}
```

and its looks, `src/renderer/src/control/teacherView.css`

```css
/* Over the study window, which stays as it is behind. */
.teacher {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 14px;
  background: var(--bg);
  color: var(--text);
  font-size: 15px;
  outline: none;
}

.teacher .btn {
  min-height: 36px;
  font-size: 15px;
}

.teacher h2 {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--muted);
}

.teacher h2 strong {
  font-size: 20px;
  color: var(--text);
}

.teacher__top {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 24px;
}

.teacher__step {
  min-width: 0;
  overflow: hidden;
  font-size: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.class-clock {
  display: flex;
  align-items: center;
  gap: 20px;
}

.class-clock__time {
  font-size: 40px;
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.class-clock__left {
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 22px;
  cursor: pointer;
}

.class-clock__left:hover {
  border-color: var(--border);
}

.class-clock__left.is-soon {
  background: var(--error);
  color: var(--on-error);
  font-weight: 700;
}

.class-clock__set {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
}

.class-clock__set input {
  font: inherit;
  color: var(--text);
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 4px;
}

.teacher__main {
  display: grid;
  flex: 1;
  grid-template: minmax(0, 3fr) minmax(0, 2fr) / minmax(0, 9fr) minmax(0, 11fr);
  gap: 10px;
  min-height: 0;
}

.teacher--alone .teacher__main {
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
}

.teacher__main > section {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 10px 14px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 8px;
}

.teacher__class {
  grid-row: 1 / -1;
}

.teacher__picture {
  display: flex;
  flex: 1;
  min-height: 0;
}

.teacher__shown {
  flex: none;
  margin: 8px 0 0;
  font-size: 18px;
  font-weight: 600;
  text-align: center;
}

.teacher__shown::first-letter {
  text-transform: uppercase;
}

.teacher__words {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.teacher__words p {
  margin: 0;
  white-space: pre-wrap;
}

.teacher__verses {
  flex: 1;
  min-height: 0;
  margin: 0;
  overflow: hidden;
  font-family: Georgia, serif;
  font-size: 19px;
  line-height: 1.45;
}

.teacher__verses sup {
  margin-right: 3px;
  font-size: 0.65em;
  color: var(--number);
}

.teacher__next img {
  flex: 1;
  min-height: 0;
  object-fit: contain;
  object-position: left top;
}

.teacher__bar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 8px;
}

.teacher__space {
  flex: 1;
}

@media (max-width: 899px) {
  .teacher__main {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }

  .teacher__main > section {
    flex: none;
  }

  .teacher__class {
    height: 45vh;
  }

  .teacher__next {
    max-height: 40vh;
  }

  .teacher--alone .teacher__class {
    flex: 1;
  }
}

::highlight(strongs-teacher) {
  background-color: rgba(255, 214, 0, 0.35);
}
```

- [ ] **Step 6: The keys, the button, and joining it to the study window**

```diff
--- a/src/renderer/src/control/keys.ts
+++ b/src/renderer/src/control/keys.ts
@@ -11,4 +11,6 @@
   | { type: 'audio' }
   | { type: 'lessonStep'; dir: 1 | -1 }
+  | { type: 'teacher' }
+  | { type: 'verseBox' }
 
 export interface KeyInfo {
@@ -60,4 +62,9 @@
     case 'P':
       return { type: 'lessonStep', dir: -1 }
+    case 't':
+    case 'T':
+      return { type: 'teacher' }
+    case '/':
+      return { type: 'verseBox' }
     default:
       return null
```

```diff
--- a/src/renderer/src/control/PreviewPanel.tsx
+++ b/src/renderer/src/control/PreviewPanel.tsx
@@ -35,4 +35,6 @@
   /** An event from the harmony, side by side there. */
   columns?: DisplayColumns
+  /** The name its word mark is painted under; each picture needs its own. */
+  markName?: 'strongs-preview' | 'strongs-teacher'
 }
 
@@ -55,4 +57,5 @@
   hidden,
   columns,
+  markName = 'strongs-preview',
 }: Props) {
   const outer = useRef<HTMLDivElement>(null)
@@ -126,10 +129,10 @@
     const m = strongs?.mark
     setHighlight(
-      'strongs-preview',
+      markName,
       viewport.current && m && !blank ? verseTextRange(viewport.current, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
     )
   }, [strongs, groups, map, blank, styles])
 
-  useEffect(() => () => setHighlight('strongs-preview', null), [])
+  useEffect(() => () => setHighlight(markName, null), [])
 
   return (
```

```diff
--- a/src/renderer/src/control/PresentBar.tsx
+++ b/src/renderer/src/control/PresentBar.tsx
@@ -13,8 +13,10 @@
   onScroll(cmd: ScrollCommand): void
   onScale(dir: 1 | -1): void
+  /** Left out while it cannot be opened. */
+  onTeacher?(): void
 }
 
 /** Controls for the display, shown only while presenting. */
-export function PresentBar({ presenting: p, empty, followAudio, onFollowAudio, onScroll, onScale }: Props) {
+export function PresentBar({ presenting: p, empty, followAudio, onFollowAudio, onScroll, onScale, onTeacher }: Props) {
   const label = shownLabel(p.shown, p.blank)
   // Scrolling and text size apply only to verses.
@@ -78,4 +80,13 @@
         A+
       </button>
+      <button
+        type="button"
+        className="btn"
+        title="What the class sees, your note, the next step and the time, for you alone (T)"
+        disabled={!onTeacher}
+        onClick={onTeacher}
+      >
+        Teacher view
+      </button>
       <button type="button" className="btn" title="Stop presenting and close the display" onClick={p.stop}>
         Stop
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -24,5 +24,5 @@
 import { DEFAULT_SEARCH_PREFS, hitReference, parseSearchPrefix, type SearchPrefs, type SearchQuery } from '../../../shared/search'
 import { lookupTarget, strongsAt, type VersePoint } from '../../../shared/strongs'
-import { DEFAULT_STUDY_PREFS, stepReadingSize } from '../../../shared/studyPrefs'
+import { DEFAULT_STUDY_PREFS, stepNoteSize, stepReadingSize } from '../../../shared/studyPrefs'
 import { stepScale, type Styles } from '../../../shared/styles'
 import { themeVars } from '../../../shared/theme'
@@ -86,4 +86,5 @@
   type StrongsView,
 } from './strongsState'
+import { TeacherView } from './TeacherView'
 import { TextStyleDialog } from './TextStyleDialog'
 import { useBibleIndex } from './useBibleIndex'
@@ -932,4 +933,30 @@
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
   const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen
+  // The teacher view covers the study window. Whatever opens a window, or ends presenting, closes it.
+  const [teacherOpen, setTeacherOpen] = useState(false)
+  const canTeach = presenting.presenting && styles !== null && !dialogOpen && !helpOpen
+  const teaching = teacherOpen && canTeach
+  useEffect(() => {
+    if (!canTeach) setTeacherOpen(false)
+  }, [canTeach])
+  /** What to do once the study window can be used again. */
+  const afterTeacher = useRef<(() => void) | null>(null)
+  const openTeacher = () => {
+    // Finishes a note or a name that is being written.
+    ;(document.activeElement as HTMLElement | null)?.blur()
+    setTeacherOpen(true)
+  }
+  const closeTeacher = (then?: () => void) => {
+    afterTeacher.current = then ?? null
+    setTeacherOpen(false)
+  }
+  useEffect(() => {
+    if (teaching) return
+    afterTeacher.current?.()
+    afterTeacher.current = null
+  }, [teaching])
+  const scrollDisplay = (cmd: ScrollCommand) => api().scroll(cmd)
+  const scaleDisplay = (dir: 1 | -1) => styles && updateStyles({ ...styles, scale: stepScale(styles.scale, dir) })
+  const sizeNote = (teacherNoteSize: number) => updatePrefs({ teacherNoteSize })
   // Esc first drops dragged words (and their toolbar); only the next Esc clears.
   const dropWords = () => {
@@ -937,4 +964,9 @@
     setWords([])
   }
+  const typeVerse = () => {
+    focusVerseBox()
+    verseInputRef.current?.select()
+  }
+  const teacherKeys = { typeVerse, teaching, canTeach, openTeacher, closeTeacher, stepNote: (dir: 1 | -1) => sizeNote(stepNoteSize(prefs.teacherNoteSize, dir)) }
   const latest = useRef({
     presenting,
@@ -953,4 +985,5 @@
     lessonKeys,
     stepLesson,
+    ...teacherKeys,
   })
   latest.current = {
@@ -970,4 +1003,5 @@
     lessonKeys,
     stepLesson,
+    ...teacherKeys,
   }
 
@@ -975,6 +1009,10 @@
   /** The key pressed before this one, so that Esc twice can be told from Esc once. */
   const lastKey = useRef('')
+  /** Esc closed the teacher view and is still held down: it must not go on to clear the verses. */
+  const escHeld = useRef(false)
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
+      if (!e.repeat) escHeld.current = false
+      else if (escHeld.current) return
       const escAgain = e.key === 'Escape' && lastKey.current === 'Escape'
       lastKey.current = e.key
@@ -998,9 +1036,28 @@
       }
       if (!action) return
+      if (cur.teaching) {
+        e.preventDefault()
+        if (action.type === 'clear') {
+          // It closes the teacher view and does nothing else, nor does it count as the first of two.
+          cur.closeTeacher()
+          lastKey.current = ''
+          escHeld.current = true
+        } else if (action.type === 'verseBox') cur.closeTeacher(cur.typeVerse)
+        else if (action.type === 'search') cur.closeTeacher(cur.openSearch)
+        else if (action.type === 'help') setHelpOpen(true)
+        else if (action.type === 'scroll') cur.presenting.shown.map === null && api().scroll(action.cmd)
+        else if (action.type === 'scale') cur.stepNote(action.dir)
+        else if (action.type === 'audio') cur.toggleAudio()
+        else if (action.type === 'lessonStep') cur.stepLesson(action.dir)
+        else if (action.type === 'toggleBlank') cur.presenting.toggleBlank()
+        // Send does nothing: what would be sent is out of sight.
+        return
+      }
+      if (action.type === 'verseBox' || (action.type === 'teacher' && !cur.canTeach)) return
       e.preventDefault()
       // A key from a section's own window that opens something in the study window brings the study
       // window forward first, so it does not open behind the pop-out. (Ctrl+F with Search popped out
       // brings that pop-out forward instead; the other shortcuts need no window in front.)
-      const opensHere = action.type === 'help' || (action.type === 'search' && !popoutsRef.current.out.search)
+      const opensHere = action.type === 'help' || action.type === 'teacher' || (action.type === 'search' && !popoutsRef.current.out.search)
       const from = keyDocument(e.target)
       if (opensHere && from && from !== document) window.focus()
@@ -1016,4 +1073,5 @@
       }
       else if (action.type === 'help') setHelpOpen(true)
+      else if (action.type === 'teacher') cur.openTeacher()
       else if (action.type === 'search') cur.openSearch()
       else if (action.type === 'send') cur.presenting.send()
@@ -1217,5 +1275,5 @@
   return (
     <PopoutHostContext.Provider value={popoutHost}>
-      <div className="control" style={{ ...themeVars(prefs.theme), colorScheme: prefs.theme }}>
+      <div className="control" inert={teaching} style={{ ...themeVars(prefs.theme), colorScheme: prefs.theme }}>
         <div className="toolbar">
           <div className="toolbar__verses">
@@ -1284,6 +1342,7 @@
             followAudio={prefs.followAudio}
             onFollowAudio={audioState && player.status !== 'unset' ? on => updatePrefs({ followAudio: on }) : undefined}
-            onScroll={cmd => api().scroll(cmd)}
-            onScale={dir => styles && updateStyles({ ...styles, scale: stepScale(styles.scale, dir) })}
+            onScroll={scrollDisplay}
+            onScale={scaleDisplay}
+            onTeacher={canTeach ? openTeacher : undefined}
           />
         )}
@@ -1588,4 +1647,27 @@
         ))}
       </div>
+      {teaching && (
+        <TeacherView
+          theme={prefs.theme}
+          presenting={presenting}
+          styles={styles}
+          info={info}
+          scrollTop={scrollTop}
+          lesson={lesson.kept?.lesson ?? null}
+          current={lesson.current}
+          labels={lessonLabels}
+          problems={lessonProblems}
+          index={index}
+          maps={maps ?? []}
+          noteSize={prefs.teacherNoteSize}
+          onNoteSize={sizeNote}
+          ends={prefs.classEnds}
+          onEnds={classEnds => updatePrefs({ classEnds })}
+          onStep={stepLesson}
+          onScroll={scrollDisplay}
+          onScale={scaleDisplay}
+          onBack={() => closeTeacher()}
+        />
+      )}
     </PopoutHostContext.Provider>
   )
```

- [ ] **Step 7:** Run `npm test` and `npm run typecheck`. Everything passes.
- [ ] **Step 8:** Commit: `feat(teacher view): what the class sees, your note, the next step and the time`.

### Task 3: The real app

**Files:** Create `e2e/teacher-view.spec.ts`.

- [ ] **Step 1: Write the test** `e2e/teacher-view.spec.ts`

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { ControlApi } from '../src/shared/api'
import type { KeptLesson } from '../src/shared/lesson'

/* The teacher view, driving the real app built by `npm run e2e`, with the real Bible and the real display window. */

const ROOT = resolve(__dirname, '..')
const LONG = Array.from({ length: 30 }, (_, i) => `${i + 1}. Ask what they would have done.`).join('\n')
const LESSON: KeptLesson = {
  lesson: {
    title: 'The Feeding of the Five Thousand',
    opening: 'Pray first.',
    steps: [
      { kind: 'passage', text: 'mk 6:30-44', note: 'Ask: why does Mark mention the green grass?\nRead Psalm 23:2 together.' },
      { kind: 'map', name: 'Palestine in the time of Christ', view: null, note: LONG },
      { kind: 'passage', text: 'jn 6:1-13', note: '' },
    ],
  },
  path: null,
  dirty: false,
}
let app: ElectronApplication
let page: Page
let display: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const size = (width: number, height: number) =>
  app.evaluate(({ BrowserWindow }, s) => {
    const win = BrowserWindow.getAllWindows().find(w => !w.webContents.getURL().includes('display'))!
    win.unmaximize()
    win.setContentSize(s.width, s.height)
  }, { width, height })
const teacher = () => page.getByRole('region', { name: 'Teacher view' })
const part = (name: string) => teacher().getByRole('region', { name, exact: true })
const inTeacher = (name: string) => teacher().getByRole('button', { name, exact: true })
const verseBox = () => page.locator('.ref-input__input')
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
  await page.evaluate(kept => (window as unknown as { bible: { control: ControlApi } }).bible.control.setLesson(kept), LESSON)
  await page.waitForTimeout(300)
  await app.close()
  await launch()
  await size(1366, 700)
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a lesson is taught from the teacher view, and the class sees each step', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  display = await opened
  await page.bringToFront()
  await page.getByRole('button', { name: 'Teacher view' }).click()
  await expect(teacher()).toBeVisible()
  await expect(part('My note')).toContainText('Pray first.')
  await picture(page, 'start')
  await page.keyboard.press('n')
  await expect(display.locator('body')).toContainText('And the apostles gathered themselves together')
  await expect(teacher()).toContainText('Step 1 of 3')
  await expect(part('My note').getByText('green grass')).toBeInViewport({ ratio: 1 })
  await expect(part('Next').getByRole('img')).toBeInViewport({ ratio: 1 })
  await expect(part('The class sees').locator('.preview__frame')).toBeInViewport({ ratio: 1 })
  for (const name of ['Next ›', 'Back to study window', 'Set when class ends']) await expect(inTeacher(name)).toBeInViewport({ ratio: 1 })
  await picture(page, 'step-1')
  await page.keyboard.press('PageDown')
  await expect(display.locator('img')).toBeVisible()
  await expect(part('Next')).toContainText('John 6:1-13')
  await expect(part('Next').getByText('After these things Jesus went over the sea')).toBeInViewport()
  // A long note scrolls in its own place.
  expect(await part('My note').locator('.teacher__words').evaluate(e => e.scrollHeight > e.clientHeight)).toBe(true)
  await picture(page, 'step-2')
  await inTeacher('Next ›').click()
  await expect(display.locator('body')).toContainText('After these things Jesus went over the sea')
  await expect(part('Next')).toHaveText('Last step')
  // A clicked button lets go, so the space bar does not press it again.
  await page.keyboard.press('b')
  await expect(display.locator('body')).not.toContainText('After these things')
  await page.keyboard.press('b')
  await expect(display.locator('body')).toContainText('After these things')
})

test('the arrows scroll the class, and Esc and / go back without changing anything', async () => {
  await page.keyboard.press('p')
  await page.keyboard.press('p')
  for (let i = 0; i < 4; i++) await inTeacher('A+').last().click()
  const top = () => display.evaluate(() => Math.max(0, ...[...document.querySelectorAll('*')].map(e => e.scrollTop)))
  await expect(display.locator('body')).toContainText('And the apostles gathered')
  const before = await top()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect.poll(top).toBeGreaterThan(before)
  await page.keyboard.press('Escape')
  await expect(teacher()).toHaveCount(0)
  await expect(display.locator('body')).toContainText('And the apostles gathered')
  await expect(verseBox()).toHaveValue('mk 6:30-44')
  await page.keyboard.press('t')
  await expect(teacher()).toBeVisible()
  // Nothing behind it can be reached with Tab.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !document.activeElement?.closest('.control'))).toBe(true)
  }
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.keyboard.press('/')
  await expect(verseBox()).toBeFocused()
  await page.keyboard.type('rom 8:28')
  await expect(verseBox()).toHaveValue('rom 8:28')
  await page.keyboard.press('Enter')
  await expect(display.locator('body')).toContainText('all things work together')
})

test('the end of class is kept, and it is readable in the dark, narrow, and without a lesson', async () => {
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.getByRole('button', { name: 'Teacher view' }).click()
  await inTeacher('Set when class ends').click()
  const end = await page.evaluate(() => {
    const d = new Date(Date.now() + 4 * 60_000)
    return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
  })
  await teacher().getByLabel('Class ends').fill(end)
  await page.keyboard.press('Enter')
  await expect(teacher().locator('.class-clock__left')).toHaveText(/^[34] minutes left$/)
  await picture(page, 'dark')
  await size(860, 700)
  await picture(page, 'narrow')
  await size(1366, 700)
  await display.close()
  await expect(teacher()).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { bible: { control: ControlApi } }).bible.control.setLesson(null))
  await page.waitForTimeout(300)
  await app.close()
  await launch()
  await size(1366, 700)
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  await opened
  await page.bringToFront()
  await page.getByRole('button', { name: 'Teacher view' }).click()
  // Remembered from before the restart.
  await expect(teacher().locator('.class-clock__left')).toContainText(/left|over/)
  await expect(part('My note')).toHaveCount(0)
  await picture(page, 'no-lesson')
})
```

- [ ] **Step 2:** `npx electron-vite build`, then `npx playwright test e2e/teacher-view.spec.ts`. All 3 pass. Look at every picture it takes.
- [ ] **Step 3: Prove the tests can fail.** Break each of these, see a test fail, and put it back: in `ControlScreen.tsx` leave out `lastKey.current = ''`, then the `escHeld` return, then `inert`; let `useNextStep` give `loaded.groups` whatever its text; in `classClock.ts` use `Math.floor` for the minutes left.
- [ ] **Step 4:** Commit: `test(teacher view): the teacher view in the real app`.

### Task 4: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the failing test**, and see it fail

```diff
--- a/tests/renderer/HelpPanel.test.tsx
+++ b/tests/renderer/HelpPanel.test.tsx
@@ -250,4 +250,9 @@
   })
 
+  it('explains the teacher view', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['Teacher view', 'My note', 'Set when class ends', '<kbd>/</kbd>']) expect(out).toContain(text)
+  })
+
   it('explains the harmony of the Gospels', () => {
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
```

- [ ] **Step 2: The help, the README and the release notes** (`date` is the day the installer is built)

```diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -211,4 +211,7 @@
           </li>
           <li>
+            <kbd>T</kbd> = the teacher view, while presenting; in it, <kbd>Esc</kbd> = back, and <kbd>/</kbd> = back to the verse box
+          </li>
+          <li>
             <kbd>B</kbd> = Blank / unblank the display
           </li>
@@ -921,4 +924,28 @@
         </p>
 
+        <h3>Teacher view</h3>
+        <p>
+          While presenting, click <strong>Teacher view</strong> or press <kbd>T</kbd>. It fills this window with what you need while
+          you teach; the class never sees it. Maximize the window to fill your screen.
+        </p>
+        <ul>
+          <li>
+            <strong>The class sees</strong> is a picture of the display. <strong>My note</strong> is the lesson step&apos;s private
+            note, in large letters; A− and A+ beside it change its size. <strong>Next</strong> is the lesson&apos;s next step.
+          </li>
+          <li>
+            <kbd>N</kbd>, <kbd>P</kbd>, <kbd>B</kbd> and a presentation clicker work as always. Here <kbd>↑</kbd> and <kbd>↓</kbd>{' '}
+            scroll the display.
+          </li>
+          <li>
+            Click <strong>Set when class ends</strong> beside the clock to see the minutes left. They stand out for the last 5
+            minutes, and never make a sound. The time is kept for next week.
+          </li>
+          <li>
+            <kbd>Esc</kbd> goes back to the study window and clears nothing. <kbd>/</kbd> goes back with the cursor in the verse box,
+            ready for a reference. The display stays as it is.
+          </li>
+        </ul>
+
         <h3>Presenting on a second monitor</h3>
         {watch('presenting')}
```

```diff
--- a/README.md
+++ b/README.md
@@ -53,4 +53,5 @@
 - **Blank** or **B** hides the verses for a moment and shows the logo (or the blank screen). **▲ ▼** scroll the display, as does the mouse wheel over its small picture. **A− A+** change its text size.
 - Tick **Show on display** in Strong's to send the open entry too, in a band under the verses, with the word tinted.
+- **Teacher view** (or **T**): fills the study window with what the class sees, the lesson step's private note in large letters, the next step, and a clock with the minutes left until a time you set. **Esc** goes back and clears nothing; **/** goes back to the verse box. The class never sees it.
 - **Stop** closes the display, so that monitor shows the Windows desktop. For a short pause use **Blank**.
 
```

```diff
--- a/src/shared/releaseNotes.ts
+++ b/src/shared/releaseNotes.ts
@@ -9,4 +9,13 @@
 export const RELEASE_NOTES: ReleaseNote[] = [
   {
+    version: '0.1.39',
+    date: '2026-12-26',
+    changes: [
+      'Teacher view: while presenting, see what the class sees, your note in large letters, the next step of the lesson and the time on one screen. Click Teacher view or press T.',
+      'Set when class ends, and the teacher view shows the minutes left.',
+      'In the teacher view, Esc goes back to the study window, and / goes straight to the verse box.',
+    ],
+  },
+  {
     version: '0.1.38',
     date: '2026-12-26',
```

- [ ] **Step 3: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `teacher-view harmony memory-verses reading-plan handouts study-order dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes.
- [ ] **Step 4:** Commit: `docs(teacher view): help, README and release notes`.
- [ ] **Step 5:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
