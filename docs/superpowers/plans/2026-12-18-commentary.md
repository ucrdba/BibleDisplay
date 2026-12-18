# Commentary, Online Resources and Resizable Columns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can read Jamieson-Fausset-Brown or Matthew Henry's Concise commentary on the verse they clicked, open their saved online commentaries at the current chapter, and widen the study window's side columns by dragging their edges.

**Architecture:** Part 1 adds a pure column-width model (`src/shared/columns.ts`) saved in the study preferences and a `ColumnHandle` separator between the columns. Part 2 adds an import (`data/lib/commentary/`) that reads CrossWire's public-domain SWORD modules (zlib-compressed OSIS text indexed by KJV verse slots) into a `commentary` table in `resources/bible.db`; the main process looks notes up by verse and the study window shows them in a new Commentary section that follows the same verse as Cross-references. Part 3 adds user-managed links (`src/shared/resourceLinks.ts`) kept in `user.db`, edited in Settings, shown as buttons in the Commentary section and opened by the main process with `shell.openExternal`.

**Tech Stack:** Electron 44, electron-vite, React 19, TypeScript, better-sqlite3, fflate (already a dev dependency; used by the import only), node:zlib, Vitest (run under Electron as Node), Playwright `_electron`.

**Spec:** `docs/superpowers/specs/2026-12-18-commentary-design.md`

## Global Constraints

- Code style: no semicolons, single quotes, 2-space indent, lines up to about 130 columns. Keep each file's existing line endings (most files are CRLF; `package.json`, `src/main/ipc.ts` and `e2e/lessons.spec.ts` are LF). New files: CRLF.
- Never `git add -A` or `git add .`; add files by name. The untracked files `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp` and `docs/superpowers/plans/additional features.txt` stay untracked.
- Every commit message ends with a `Co-Authored-By:` trailer naming the model that wrote the commit.
- Never touch `videos/audio/` and never run `npm run videos`. No instruction-video changes in this work.
- The commentary is never sent to the monitor or projector (the display window).
- The window never sends a web address to open: it sends a saved link's id and a chapter; the main process builds the address from the saved link and opens it with `shell.openExternal` only if it starts with `http://` or `https://`.
- Column limits: a side column is at least 220 px; the reading pane keeps at least 360 px; standard widths are Find 290 px and Study 320 px; a folded column is 30 px; arrow keys move an edge 16 px.
- Links: names up to 40 characters, addresses up to 500, at most 20 links.
- Commentary credit lines, exactly: `Jamieson, Fausset and Brown, 1871 · public domain` and `Matthew Henry, Concise Commentary, 1706–1721 · public domain`.
- Messages, exactly: "Click a verse to see its commentary.", "No note on this verse.", "No commentary is installed.", "Could not open the link.", "The address must start with http:// or https://".
- Run single test files with `npm test -- <path>`; the whole suite with `npm test`; types with `npm run typecheck`.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/columns.ts` (new) | Column widths, limits, fitting the columns to the window, the grid template |
| `src/shared/studyPrefs.ts` | Gains `columns: ColumnWidths` and `commentary: CommentaryWork` |
| `src/renderer/src/control/ColumnHandle.tsx` (new) | The draggable, keyboard-movable edge between two columns |
| `src/shared/commentary.ts` (new) | Commentary ids, names, credits, the note type, and reading a note's text into runs |
| `data/lib/commentary/noteText.ts` (new) | OSIS markup to note text (`**bold**`, `*italic*`, paragraphs) |
| `data/lib/commentary/sword.ts` (new) | Reading a SWORD zCom/zCom4 module's index and blocks; KJV verse slots |
| `data/lib/commentary/buildCommentary.ts` (new) | Module zip → notes → the `commentary` table |
| `data/lib/commentary/checkCommentary.ts` (new) | What is wrong with the real database's commentary |
| `data/import-commentaries.ts`, `scripts/check-commentary.ts` (new) | Command-line entry points |
| `COMMENTARY-SOURCES.txt` (new) | Where the texts come from; shipped with the app |
| `src/main/bibleDb.ts` | `hasCommentary`, `commentary(work, verse)`, `commentaryCount(work)` |
| `src/renderer/src/control/useCommentary.ts`, `CommentaryPanel.tsx` (new) | Loading and showing a verse's notes |
| `src/shared/resourceLinks.ts` (new) | Links: defaults, codes, filling an address, checks, normalizing |
| `src/main/openLink.ts` (new) | Opening a saved link safely |
| `src/main/userDb.ts` | `getLinks()` / `setLinks()` |
| `src/renderer/src/control/OnlineResources.tsx`, `useLinks.ts` (new) | The Settings list and editor; the links state |
| `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `tests/helpers/fakeControlApi.ts` | `getCommentary`, `getLinks`, `setLinks`, `openLink` |
| `src/renderer/src/control/ControlScreen.tsx`, `control.css` | Wiring and styles |
| `e2e/commentary.spec.ts` (new), `e2e/support/standIns.ts` | End-to-end check |

---

### Task 1: Column widths model

**Files:**
- Create: `src/shared/columns.ts`
- Modify: `src/shared/studyPrefs.ts`
- Test: `tests/shared/columns.test.ts` (new), `tests/shared/studyPrefs.test.ts`

**Interfaces:**
- Produces: `ColumnWidths { find: number; study: number }`, `Folds { find: boolean; study: boolean }`, constants `DEFAULT_COLUMN_WIDTHS`, `MIN_SIDE`, `MAX_SIDE`, `MIN_READING`, `FOLDED_WIDTH`, `EDGE`, `KEY_STEP`; functions `normalizeColumnWidths(raw: unknown): ColumnWidths`, `fitColumns(total: number, want: ColumnWidths, folds: Folds): ColumnWidths`, `maxSide(total: number, other: number): number`, `columnTemplate(shown: ColumnWidths): string`; `StudyPrefs.columns: ColumnWidths`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/columns.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  columnTemplate,
  DEFAULT_COLUMN_WIDTHS,
  fitColumns,
  maxSide,
  MIN_SIDE,
  normalizeColumnWidths,
} from '../../src/shared/columns'

const OPEN = { find: false, study: false }

describe('normalizeColumnWidths', () => {
  it('keeps whole widths in range and rounds them', () => {
    expect(normalizeColumnWidths({ find: 300, study: 410.6 })).toEqual({ find: 300, study: 411 })
  })

  it('puts the standard width back for anything else', () => {
    expect(normalizeColumnWidths(null)).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeColumnWidths({ find: 100, study: 5000 })).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeColumnWidths({ find: '300', study: Number.NaN })).toEqual(DEFAULT_COLUMN_WIDTHS)
  })
})

describe('fitColumns', () => {
  it('uses the wanted widths when they fit', () => {
    expect(fitColumns(1600, { find: 290, study: 320 }, OPEN)).toEqual({ find: 290, study: 320 })
  })

  it('shows a folded column as its strip', () => {
    expect(fitColumns(1600, { find: 290, study: 320 }, { find: true, study: false })).toEqual({ find: 30, study: 320 })
    expect(fitColumns(1600, { find: 290, study: 320 }, { find: true, study: true })).toEqual({ find: 30, study: 30 })
  })

  it('shrinks the side columns, in proportion to their room above the minimum, before the reading pane', () => {
    // 886 = 2 edges (16) + reading minimum (360) + 510 for the sides, which want 610.
    expect(fitColumns(886, { find: 290, study: 320 }, OPEN)).toEqual({ find: 249, study: 261 })
  })

  it('never shrinks a side column below the minimum', () => {
    expect(fitColumns(700, { find: 290, study: 320 }, OPEN)).toEqual({ find: MIN_SIDE, study: MIN_SIDE })
    expect(fitColumns(600, { find: 500, study: 320 }, { find: false, study: true })).toEqual({ find: MIN_SIDE, study: 30 })
  })

  it('leaves the widths alone before the window has been measured', () => {
    expect(fitColumns(0, { find: 500, study: 600 }, OPEN)).toEqual({ find: 500, study: 600 })
  })
})

describe('maxSide', () => {
  it('leaves the other column, both edges and the reading minimum', () => {
    expect(maxSide(1600, 320)).toBe(904)
    expect(maxSide(500, 320)).toBe(MIN_SIDE)
  })
})

describe('columnTemplate', () => {
  it('lays out the two side columns, two edges and the reading pane', () => {
    expect(columnTemplate({ find: 300, study: 400 })).toBe('300px 8px minmax(0, 1fr) 8px 400px')
  })
})
```

Add to `tests/shared/studyPrefs.test.ts` (inside its existing `describe`, importing `DEFAULT_COLUMN_WIDTHS` from `../../src/shared/columns` and `normalizeStudyPrefs`, `DEFAULT_STUDY_PREFS` as the file already does):

```ts
  it('keeps the column widths, or the standard ones', () => {
    expect(DEFAULT_STUDY_PREFS.columns).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeStudyPrefs({ columns: { find: 350, study: 400 } }).columns).toEqual({ find: 350, study: 400 })
    expect(normalizeStudyPrefs({ columns: 'wide' }).columns).toEqual(DEFAULT_COLUMN_WIDTHS)
  })
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/shared/columns.test.ts tests/shared/studyPrefs.test.ts`
Expected: FAIL (module `columns` not found; `columns` undefined).

- [ ] **Step 3: Write `src/shared/columns.ts`**

```ts
/** The widths of the study window's side columns: Find on the left, Study on the right. The reading pane takes the rest. */
export interface ColumnWidths {
  find: number
  study: number
}

/** Which side columns are folded to a strip. */
export interface Folds {
  find: boolean
  study: boolean
}

export const DEFAULT_COLUMN_WIDTHS: ColumnWidths = { find: 290, study: 320 }
/** An open side column is never narrower than this. */
export const MIN_SIDE = 220
/** Saved widths above this are treated as damaged. */
export const MAX_SIDE = 1200
/** The reading pane always keeps this much. */
export const MIN_READING = 360
/** A folded column's strip. */
export const FOLDED_WIDTH = 30
/** The edge between two columns, which is also the drag handle. */
export const EDGE = 8
/** How far an arrow key moves an edge. */
export const KEY_STEP = 16

const side = (n: unknown, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) && n >= MIN_SIDE && n <= MAX_SIDE ? Math.round(n) : fallback

export function normalizeColumnWidths(raw: unknown): ColumnWidths {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  return { find: side(r.find, DEFAULT_COLUMN_WIDTHS.find), study: side(r.study, DEFAULT_COLUMN_WIDTHS.study) }
}

/**
 * The widths to show in a window whose columns area is `total` wide. When the wanted widths leave the reading pane less than
 * its minimum, the open side columns give up room, each in proportion to what it has above its own minimum. Before the
 * window has been measured (`total` 0) the wanted widths are used.
 */
export function fitColumns(total: number, want: ColumnWidths, folds: Folds): ColumnWidths {
  const find = folds.find ? FOLDED_WIDTH : want.find
  const study = folds.study ? FOLDED_WIDTH : want.study
  if (total <= 0) return { find, study }
  const over = find + study - (total - 2 * EDGE - MIN_READING)
  if (over <= 0) return { find, study }
  const spareFind = folds.find ? 0 : Math.max(0, find - MIN_SIDE)
  const spareStudy = folds.study ? 0 : Math.max(0, study - MIN_SIDE)
  const spare = spareFind + spareStudy
  if (spare <= 0) return { find, study }
  const cut = Math.min(over, spare)
  const cutFind = Math.round((cut * spareFind) / spare)
  return { find: find - cutFind, study: study - (cut - cutFind) }
}

/** The widest a side column may be dragged: the room left after the other column (as shown), both edges and the reading pane. */
export function maxSide(total: number, other: number): number {
  return Math.max(MIN_SIDE, total - other - 2 * EDGE - MIN_READING)
}

/** The columns' grid-template-columns: Find, an edge, the reading pane, an edge, Study. */
export function columnTemplate(shown: ColumnWidths): string {
  return `${shown.find}px ${EDGE}px minmax(0, 1fr) ${EDGE}px ${shown.study}px`
}
```

- [ ] **Step 4: Add `columns` to the study preferences**

In `src/shared/studyPrefs.ts`:
- import: `import { DEFAULT_COLUMN_WIDTHS, normalizeColumnWidths, type ColumnWidths } from './columns'`
- in `interface StudyPrefs`, after `lessonKeys: boolean`:

```ts
  /** The side columns' widths, as the user dragged them. */
  columns: ColumnWidths
```

- in `DEFAULT_STUDY_PREFS`, after `lessonKeys: true,`: `columns: DEFAULT_COLUMN_WIDTHS,`
- in `normalizeStudyPrefs`'s returned object, after the `lessonKeys` line: `columns: normalizeColumnWidths(r.columns),`

- [ ] **Step 5: Run the tests**

Run: `npm test -- tests/shared/columns.test.ts tests/shared/studyPrefs.test.ts`
Expected: PASS. Then run `npm test` and `npm run typecheck`. If a test compares a whole `StudyPrefs` object, add `columns: DEFAULT_COLUMN_WIDTHS` to its expected value.

- [ ] **Step 6: Commit**

```bash
git add src/shared/columns.ts src/shared/studyPrefs.ts tests/shared/columns.test.ts tests/shared/studyPrefs.test.ts
git commit -m "feat(columns): side column widths, limits and fitting"
```

(Add any other test file you had to touch by name.)

---

### Task 2: Draggable column edges

**Files:**
- Create: `src/renderer/src/control/ColumnHandle.tsx`
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/ColumnHandle.test.tsx` (new), `tests/renderer/ColumnsStudy.test.tsx` (new)

**Interfaces:**
- Consumes (Task 1): `ColumnWidths`, `DEFAULT_COLUMN_WIDTHS`, `fitColumns`, `maxSide`, `columnTemplate`, `MIN_SIDE`, `MAX_SIDE`, `KEY_STEP`, `StudyPrefs.columns`.
- Produces: `ColumnHandle` with props `{ column: 'find' | 'study'; label: string; width: number; min: number; max: number; onDrag(width: number): void; onSet(width: number | null): void }`. Its accessible name is `"<label> column width"` (`Find column width`, `Study column width`); `aria-valuenow` is the width shown.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/ColumnHandle.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ColumnHandle } from '../../src/renderer/src/control/ColumnHandle'

let root: Root
let host: HTMLDivElement
const onDrag = vi.fn()
const onSet = vi.fn()

function render(column: 'find' | 'study', width: number) {
  act(() =>
    root.render(<ColumnHandle column={column} label={column === 'find' ? 'Find' : 'Study'} width={width} min={220} max={600} onDrag={onDrag} onSet={onSet} />),
  )
}
const edge = () => host.querySelector<HTMLElement>('[role="separator"]')!
const pointer = (type: string, clientX: number) =>
  act(() => void edge().dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, button: 0 })))
const key = (k: string) => act(() => void edge().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onDrag.mockClear()
  onSet.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ColumnHandle', () => {
  it('is a focusable vertical separator named for its column', () => {
    render('find', 290)
    expect(edge().getAttribute('aria-label')).toBe('Find column width')
    expect(edge().getAttribute('aria-orientation')).toBe('vertical')
    expect(edge().getAttribute('aria-valuenow')).toBe('290')
    expect(edge().tabIndex).toBe(0)
  })

  it('drags Find wider to the right, and keeps the width when let go', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointermove', 160)
    expect(onDrag).toHaveBeenLastCalledWith(350)
    pointer('pointerup', 160)
    expect(onSet).toHaveBeenCalledWith(350)
  })

  it('drags the study column wider to the left', () => {
    render('study', 320)
    pointer('pointerdown', 500)
    pointer('pointermove', 450)
    expect(onDrag).toHaveBeenLastCalledWith(370)
  })

  it('stays within the limits', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointermove', 1000)
    expect(onDrag).toHaveBeenLastCalledWith(600)
    pointer('pointermove', -500)
    expect(onDrag).toHaveBeenLastCalledWith(220)
  })

  it('keeps nothing when the pointer did not move', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointerup', 100)
    expect(onSet).not.toHaveBeenCalled()
  })

  it('moves with the arrow keys and resets with Home or a double-click', () => {
    render('find', 290)
    key('ArrowRight')
    expect(onSet).toHaveBeenLastCalledWith(306)
    render('study', 320)
    key('ArrowLeft')
    expect(onSet).toHaveBeenLastCalledWith(336)
    key('Home')
    expect(onSet).toHaveBeenLastCalledWith(null)
    onSet.mockClear()
    act(() => void edge().dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(onSet).toHaveBeenCalledWith(null)
  })

  it('keeps its arrow keys from the study window', () => {
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)
    render('find', 290)
    key('ArrowRight')
    window.removeEventListener('keydown', onWindowKey)
    expect(onWindowKey).not.toHaveBeenCalled()
  })
})
```

`tests/renderer/ColumnsStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, closeStudyWindow, openStudyWindow } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const edges = () => all('[role="separator"]')
const edge = (name: string) => edges().find(e => e.getAttribute('aria-label') === `${name} column width`)!
const withColumns = (columns: StudyPrefs['columns']) => vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, columns }))
const lastSaved = (api: { setStudyPrefs: { mock: { calls: unknown[][] } } }) =>
  (api.setStudyPrefs.mock.calls.at(-1)![0] as StudyPrefs).columns

describe('resizable columns in the study window', () => {
  it('has an edge beside each open side column, at the saved widths', async () => {
    await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    expect(edges().map(e => e.getAttribute('aria-label'))).toEqual(['Find column width', 'Study column width'])
    expect(edge('Find').getAttribute('aria-valuenow')).toBe('300')
    expect(edge('Study').getAttribute('aria-valuenow')).toBe('400')
  })

  it('saves the width an arrow key gives', async () => {
    const api = await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    await settle(() => edge('Find').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    expect(lastSaved(api)).toEqual({ find: 316, study: 400 })
    expect(edge('Find').getAttribute('aria-valuenow')).toBe('316')
  })

  it('puts the standard width back on a double-click', async () => {
    const api = await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    await settle(() => edge('Study').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(lastSaved(api)).toEqual({ find: 300, study: 320 })
  })

  it('has no edge beside a folded column', async () => {
    await openStudyWindow({ getPanelCollapsed: vi.fn(async (panel: string) => panel === 'find' || panel === 'lists') })
    expect(edges().map(e => e.getAttribute('aria-label'))).toEqual(['Study column width'])
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/renderer/ColumnHandle.test.tsx tests/renderer/ColumnsStudy.test.tsx`
Expected: FAIL (no `ColumnHandle`; no separators).

- [ ] **Step 3: Write `src/renderer/src/control/ColumnHandle.tsx`**

```tsx
import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { KEY_STEP } from '../../../shared/columns'

interface Props {
  /** Find sits left of its edge; the study column sits right of its edge. */
  column: 'find' | 'study'
  /** "Find" or "Study". */
  label: string
  /** The width shown now. */
  width: number
  min: number
  max: number
  /** While dragging: the width to show, not saved yet. */
  onDrag(width: number): void
  /** The width to keep; null puts the standard width back. */
  onSet(width: number | null): void
}

/** The edge between a side column and the reading pane: drag it, or use ← → and Home; double-click for the standard width. */
export function ColumnHandle({ column, label, width, min, max, onDrag, onSet }: Props) {
  const drag = useRef<{ x: number; width: number; last: number } | null>(null)
  const clamp = (w: number) => Math.min(max, Math.max(min, Math.round(w)))
  // Moving right widens Find and narrows the study column.
  const sign = column === 'find' ? 1 : -1

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, width, last: width }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    d.last = clamp(d.width + sign * (e.clientX - d.x))
    onDrag(d.last)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (d && d.last !== d.width) onSet(d.last)
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      onSet(clamp(width + sign * (e.key === 'ArrowRight' ? 1 : -1) * KEY_STEP))
    } else if (e.key === 'Home') {
      e.preventDefault()
      e.stopPropagation()
      onSet(null)
    }
  }

  return (
    <div
      className="col-edge"
      role="separator"
      aria-orientation="vertical"
      aria-label={`${label} column width`}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Drag to change the width; double-click for the standard width"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => onSet(null)}
      onKeyDown={key}
    />
  )
}
```

- [ ] **Step 4: Wire the edges into `ControlScreen.tsx`**

Imports:

```ts
import { columnTemplate, DEFAULT_COLUMN_WIDTHS, fitColumns, MAX_SIDE, maxSide, MIN_SIDE, type ColumnWidths } from '../../../shared/columns'
import { ColumnHandle } from './ColumnHandle'
```

(`useCallback` and `useRef` are likely already imported from `react`; add them if not.)

After `const { folded, fold } = usePanels()` add:

```ts
  // The columns area's width, measured, so the side columns can give way in a narrow window.
  const [columnsWidth, setColumnsWidth] = useState(0)
  const columnsObserver = useRef<ResizeObserver | null>(null)
  const columnsRef = useCallback((el: HTMLDivElement | null) => {
    columnsObserver.current?.disconnect()
    columnsObserver.current = null
    if (!el) return
    columnsObserver.current = new ResizeObserver(([entry]) => setColumnsWidth(entry.contentRect.width))
    columnsObserver.current.observe(el)
  }, [])
  // While an edge is dragged its width is shown here and saved when it is let go.
  const [draggedWidths, setDraggedWidths] = useState<ColumnWidths | null>(null)
  const widths = draggedWidths ?? prefs.columns
  const shown = fitColumns(columnsWidth, widths, { find: folded.find, study: folded.study })
  const sideMax = (other: number) => (columnsWidth > 0 ? maxSide(columnsWidth, other) : MAX_SIDE)
  const setColumn = (column: keyof ColumnWidths, width: number | null) => {
    setDraggedWidths(null)
    updatePrefs({ columns: { ...prefs.columns, [column]: width ?? DEFAULT_COLUMN_WIDTHS[column] } })
  }
```

Change the columns `<div>` opening tag to:

```tsx
      <div
        ref={columnsRef}
        className={`columns${folded.find ? ' columns--find-folded' : ''}${folded.study ? ' columns--study-folded' : ''}`}
        style={{ gridTemplateColumns: columnTemplate(shown) }}
      >
```

Between the closing `</SidePanel>` of Find and `<ReadingPane`, add:

```tsx
        {folded.find ? (
          <div className="col-edge col-edge--off" />
        ) : (
          <ColumnHandle
            column="find"
            label="Find"
            width={shown.find}
            min={MIN_SIDE}
            max={sideMax(shown.study)}
            onDrag={w => setDraggedWidths({ ...widths, find: w })}
            onSet={w => setColumn('find', w)}
          />
        )}
```

Between the end of `<ReadingPane … />` and the study `<SidePanel`, add:

```tsx
        {folded.study ? (
          <div className="col-edge col-edge--off" />
        ) : (
          <ColumnHandle
            column="study"
            label="Study"
            width={shown.study}
            min={MIN_SIDE}
            max={sideMax(shown.find)}
            onDrag={w => setDraggedWidths({ ...widths, study: w })}
            onSet={w => setColumn('study', w)}
          />
        )}
```

- [ ] **Step 5: Styles in `control.css`**

Replace the `.columns` rule and delete the three `.columns--find-folded` / `.columns--study-folded` grid rules (the template now comes from the style attribute; keep the class names in the markup):

```css
.columns {
  display: grid;
  gap: 0;
  padding: 8px;
  flex: 1;
  min-height: 0;
}

/* The edge between two columns; the grid gives it 8px. */
.col-edge {
  cursor: col-resize;
  touch-action: none;
  border-radius: 3px;
}

.col-edge:hover,
.col-edge:focus-visible {
  background: var(--border);
  outline: none;
}

.col-edge--off,
.col-edge--off:hover {
  cursor: default;
  background: none;
}
```

- [ ] **Step 6: Run the tests**

Run: `npm test -- tests/renderer/ColumnHandle.test.tsx tests/renderer/ColumnsStudy.test.tsx`
Expected: PASS. Then `npm test` and `npm run typecheck`; all pass.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/ColumnHandle.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/ColumnHandle.test.tsx tests/renderer/ColumnsStudy.test.tsx
git commit -m "feat(columns): drag the edges of Find and Study to resize them"
```

---

### Task 3: The note text format

**Files:**
- Create: `src/shared/commentary.ts`, `data/lib/commentary/noteText.ts`
- Test: `tests/shared/commentary.test.ts` (new), `tests/data/noteText.test.ts` (new)

**Interfaces:**
- Produces in `src/shared/commentary.ts`: `type CommentaryWork = 'jfb' | 'mhc'`; `interface CommentaryInfo { id: CommentaryWork; short: string; name: string; credit: string }`; `COMMENTARIES: readonly CommentaryInfo[]` (JFB first); `isCommentaryWork(x: unknown): x is CommentaryWork`; `interface CommentaryNote { range: VerseSpan; text: string }`; `interface NoteRun { text: string; bold: boolean; italic: boolean }`; `noteParagraphs(note: string): NoteRun[][]`.
- Produces in `data/lib/commentary/noteText.ts`: `osisToNote(osis: string): string`.
- The note text format: paragraphs separated by a blank line (`\n\n`); `**…**` bold, `*…*` italic; a literal `*` or `\` is written `\*` / `\\`.

- [ ] **Step 1: Write the failing tests**

`tests/data/noteText.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { osisToNote } from '../../data/lib/commentary/noteText'

describe('osisToNote', () => {
  it('turns a JFB note into a bold heading and plain text', () => {
    const osis =
      '<div type="x-milestone" subType="x-preverse" sID="pv1"/><div sID="g1" type="x-p"/><div type="x-milestone" subType="x-preverse" eID="pv1"/>' +
      '<hi type="bold">14-16. And as Moses, &amp;c.--</hi>Here now, in <reference osisRef="John.3.12">Joh 3:12</reference>. <div eID="g1" type="x-p"/>'
    expect(osisToNote(osis)).toBe('**14-16. And as Moses, &c.--**Here now, in Joh 3:12.')
  })

  it('makes titles bold paragraphs and table rows lines of their own', () => {
    const osis =
      '<title type="x-s2">Chapter 3</title> <div sID="a" type="x-p"/> <div eID="a" type="x-p"/> <table> ' +
      "<row><cell>Christ's discourse with Nicodemus.</cell><cell>(1-21)</cell></row> </table> " +
      '<div sID="b" type="x-p"/><hi type="bold">Verses 1-8</hi> <div eID="b" type="x-p"/> Nicodemus was afraid.'
    expect(osisToNote(osis)).toBe("**Chapter 3**\n\nChrist's discourse with Nicodemus. (1-21)\n\n**Verses 1-8**\n\nNicodemus was afraid.")
  })

  it('keeps italics and escapes literal asterisks and backslashes', () => {
    expect(osisToNote('<hi type="italic">selah</hi> 2 * 3 \\ x')).toBe('*selah* 2 \\* 3 \\\\ x')
  })

  it('drops empty emphasis and notes that are only markup', () => {
    expect(osisToNote('<hi type="bold"></hi>Text')).toBe('Text')
    expect(osisToNote('<chapter n="3" osisID="John.3" sID="John.3"/> <div eID="g" type="x-p"/> <div eID="h" type="introduction"/> ')).toBe('')
  })

  it('reads character references', () => {
    expect(osisToNote('&#233;t&#xE9; &lt;b&gt; &quot;q&quot; &apos;')).toBe('été <b> "q" \'')
  })
})
```

`tests/shared/commentary.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { COMMENTARIES, isCommentaryWork, noteParagraphs } from '../../src/shared/commentary'

const run = (text: string, bold = false, italic = false) => ({ text, bold, italic })

describe('COMMENTARIES', () => {
  it('lists JFB, then Matthew Henry, with their credits', () => {
    expect(COMMENTARIES.map(c => [c.id, c.short, c.credit])).toEqual([
      ['jfb', 'JFB', 'Jamieson, Fausset and Brown, 1871 · public domain'],
      ['mhc', 'Matthew Henry', 'Matthew Henry, Concise Commentary, 1706–1721 · public domain'],
    ])
    expect(isCommentaryWork('mhc')).toBe(true)
    expect(isCommentaryWork('gill')).toBe(false)
  })
})

describe('noteParagraphs', () => {
  it('splits paragraphs and reads bold and italic', () => {
    expect(noteParagraphs('**Verses 1-8**\n\nNicodemus came *by night*.')).toEqual([
      [run('Verses 1-8', true)],
      [run('Nicodemus came '), run('by night', false, true), run('.')],
    ])
  })

  it('reads escaped asterisks and backslashes as text', () => {
    expect(noteParagraphs('2 \\* 3 \\\\ x')).toEqual([[run('2 * 3 \\ x')]])
  })

  it('drops empty paragraphs', () => {
    expect(noteParagraphs('One\n\n\n\nTwo\n\n')).toEqual([[run('One')], [run('Two')]])
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/data/noteText.test.ts tests/shared/commentary.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Write `src/shared/commentary.ts`**

```ts
import type { VerseSpan } from './types'

export type CommentaryWork = 'jfb' | 'mhc'

export interface CommentaryInfo {
  id: CommentaryWork
  /** The switch's label. */
  short: string
  name: string
  /** The line under the notes. */
  credit: string
}

export const COMMENTARIES: readonly CommentaryInfo[] = [
  { id: 'jfb', short: 'JFB', name: 'Jamieson, Fausset and Brown', credit: 'Jamieson, Fausset and Brown, 1871 · public domain' },
  {
    id: 'mhc',
    short: 'Matthew Henry',
    name: "Matthew Henry's Concise Commentary",
    credit: 'Matthew Henry, Concise Commentary, 1706–1721 · public domain',
  },
]

export const isCommentaryWork = (x: unknown): x is CommentaryWork => x === 'jfb' || x === 'mhc'

/**
 * One note and the verses it covers. Its text is paragraphs separated by a blank line, with **bold** and *italic* spans;
 * a literal * or \ is written \* or \\.
 */
export interface CommentaryNote {
  range: VerseSpan
  text: string
}

export interface NoteRun {
  text: string
  bold: boolean
  italic: boolean
}

/** A note's paragraphs, each as runs of plain, bold and italic text. */
export function noteParagraphs(note: string): NoteRun[][] {
  const paragraphs: NoteRun[][] = []
  for (const p of note.split(/\n{2,}/)) {
    const runs: NoteRun[] = []
    let bold = false
    let italic = false
    let text = ''
    const flush = () => {
      if (text) runs.push({ text, bold, italic })
      text = ''
    }
    for (let i = 0; i < p.length; i++) {
      const c = p[i]
      if (c === '\\' && i + 1 < p.length) {
        text += p[++i]
      } else if (c === '*') {
        flush()
        if (p[i + 1] === '*') {
          bold = !bold
          i++
        } else italic = !italic
      } else text += c
    }
    flush()
    if (runs.length > 0) paragraphs.push(runs)
  }
  return paragraphs
}
```

- [ ] **Step 4: Write `data/lib/commentary/noteText.ts`**

```ts
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole
    }
    return ENTITIES[e.toLowerCase()] ?? whole
  })
}

const escape = (s: string) => s.replace(/[\\*]/g, c => `\\${c}`)

/** Elements that start a new paragraph (their start, end or empty form alike). */
const BREAKS = new Set(['div', 'p', 'lb', 'row', 'table', 'lg', 'l', 'list', 'item'])
const PARAGRAPH = '\u0000'

/**
 * A SWORD module's OSIS note as note text: paragraphs separated by a blank line, **bold** and *italic* kept (a title
 * becomes a bold paragraph), references and every other element reduced to their text.
 */
export function osisToNote(osis: string): string {
  let out = ''
  const open: { mark: string; at: number; title: boolean }[] = []
  for (const [token] of osis.matchAll(/<[^>]*>|[^<]+/g)) {
    if (token[0] !== '<') {
      out += escape(decode(token))
      continue
    }
    const m = /^<(\/?)([\w:]+)([^>]*?)(\/?)>$/.exec(token)
    if (!m) continue
    const [, closing, name, attrs, empty] = m
    const type = /\btype="([^"]*)"/.exec(attrs)?.[1] ?? ''
    if (name === 'hi' || name === 'title') {
      if (empty) continue
      if (closing) {
        const span = open.pop()
        if (!span) continue
        // Emphasis around nothing is dropped.
        if (out.slice(span.at).trim() === '') out = out.slice(0, span.at - span.mark.length)
        else out += span.mark
        if (span.title) out += PARAGRAPH
        continue
      }
      const title = name === 'title'
      const mark = title || type === 'bold' ? '**' : type === 'italic' ? '*' : ''
      if (title) out += PARAGRAPH
      out += mark
      open.push({ mark, at: out.length, title })
    } else if (BREAKS.has(name)) out += PARAGRAPH
    else if (name === 'cell') out += ' '
  }
  return out
    .split(PARAGRAPH)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(p => p !== '')
    .join('\n\n')
}
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- tests/data/noteText.test.ts tests/shared/commentary.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/shared/commentary.ts data/lib/commentary/noteText.ts tests/shared/commentary.test.ts tests/data/noteText.test.ts
git commit -m "feat(commentary): note text with bold and italic, from OSIS markup"
```

---

### Task 4: Import the commentaries into the Bible database

**Files:**
- Create: `data/lib/commentary/sword.ts`, `data/lib/commentary/buildCommentary.ts`, `data/import-commentaries.ts`, `tests/helpers/swordFixture.ts`, `COMMENTARY-SOURCES.txt`
- Modify: `package.json` (script `import-commentaries`; ship `COMMENTARY-SOURCES.txt`), `resources/bible.db` (by running the import)
- Test: `tests/data/sword.test.ts` (new), `tests/data/buildCommentary.test.ts` (new)

**Interfaces:**
- Consumes (Task 3): `osisToNote`, `CommentaryWork`.
- Produces: `readZCom(files: ZComFiles, driver: 'zCom' | 'zCom4'): SwordEntry[]`; `testamentSlots(testament: 'ot' | 'nt', counts: Record<number, number[]>): (Slot | null)[]`; `buildCommentary(dbPath: string, modules: CommentaryModule[]): CommentaryReport[]`; the `commentary` table:

```sql
CREATE TABLE commentary (
  work TEXT NOT NULL, book_id INTEGER NOT NULL,
  start_chapter INTEGER NOT NULL, start_verse INTEGER NOT NULL,
  end_chapter INTEGER NOT NULL, end_verse INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX commentary_verse ON commentary (work, book_id, start_chapter, start_verse);
```

How a SWORD zCom module is laid out (checked against CrossWire's JFB 3.0 and MHCC 2.0 on 2026-12-18):
- The zip holds `mods.d/<name>.conf` (`ModDrv=zCom` or `zCom4`, `CompressType=ZIP`, `SourceType=OSIS`, `Versification=KJV`, `DataPath=./modules/comments/zcom/<name>/`) and, in DataPath, `ot.bzs ot.bzv ot.bzz nt.bzs nt.bzv nt.bzz`.
- `.bzs`: 12 bytes per block, little-endian `uint32 offset, uint32 compressedSize, uint32 size` into `.bzz`; each block is zlib data (`inflateSync`).
- `.bzv`: one record per verse slot, little-endian `uint32 block, uint32 offset, uint16 size` (zCom, 10 bytes) or `uint32 size` (zCom4, 12 bytes). Size 0 is an empty slot. Verses sharing one note repeat the same block/offset/size.
- Slot order per testament (OT books 1–39, NT books 40–66): two heading slots, then for each book one introduction slot, and for each chapter one introduction slot (verse 0) followed by its verses. With the real KJV verse counts this gives 24,115 OT and 8,246 NT slots, matching both modules.
- Matthew Henry leaves some verses empty after a section's first verses (John 3:9-21 are empty; the note on 3:1 runs on to verse 21), so for `mhc` an empty verse after a note in the same chapter takes that note. For `jfb` an empty verse has no note.

- [ ] **Step 1: Write the test fixture builder**

`tests/helpers/swordFixture.ts`:

```ts
import { strToU8, zipSync } from 'fflate'
import { deflateSync } from 'node:zlib'
import { testamentSlots } from '../../data/lib/commentary/sword'

/** A verse slot's content: a note's OSIS text, the same entry as the slot before ('link'), or nothing (null). */
export type FixtureEntry = string | 'link' | null

/** One testament's zCom files, every note in one zlib block. */
export function makeZCom(entries: FixtureEntry[], driver: 'zCom' | 'zCom4' = 'zCom') {
  const chunks: Buffer[] = []
  const records: [offset: number, size: number][] = []
  let offset = 0
  for (const e of entries) {
    if (e === 'link') records.push(records.at(-1) ?? [0, 0])
    else if (e === null) records.push([0, 0])
    else {
      const b = Buffer.from(e, 'utf8')
      chunks.push(b)
      records.push([offset, b.length])
      offset += b.length
    }
  }
  const bzz = deflateSync(Buffer.concat(chunks))
  const bzs = Buffer.alloc(12)
  bzs.writeUInt32LE(0, 0)
  bzs.writeUInt32LE(bzz.length, 4)
  bzs.writeUInt32LE(offset, 8)
  const size = driver === 'zCom4' ? 12 : 10
  const bzv = Buffer.alloc(records.length * size)
  records.forEach(([o, s], i) => {
    bzv.writeUInt32LE(0, i * size)
    bzv.writeUInt32LE(o, i * size + 4)
    if (size === 12) bzv.writeUInt32LE(s, i * size + 8)
    else bzv.writeUInt16LE(s, i * size + 8)
  })
  return { bzs, bzv, bzz }
}

/** The fixture Bible's chapters (tests/helpers/fixtureBible.ts): John 3:16-18 and 4:1, Mark 3:3. */
export const FIXTURE_COUNTS: Record<number, number[]> = { 41: [0, 0, 3], 43: [0, 0, 18, 1] }

/** A module zip like CrossWire's. `notes` is keyed "book.chapter.verse" (verse 0: introduction; chapter 0: the book's). */
export function makeModuleZip(o: {
  name: string
  driver?: 'zCom' | 'zCom4'
  counts?: Record<number, number[]>
  notes: Record<string, FixtureEntry>
  conf?: Record<string, string>
}): Uint8Array {
  const driver = o.driver ?? 'zCom'
  const dir = `modules/comments/zcom/${o.name}/`
  const conf = { ModDrv: driver, SourceType: 'OSIS', CompressType: 'ZIP', Versification: 'KJV', DataPath: `./${dir}`, ...o.conf }
  const files: Record<string, Uint8Array> = {
    [`mods.d/${o.name}.conf`]: strToU8(`[${o.name.toUpperCase()}]\n${Object.entries(conf).map(([k, v]) => `${k}=${v}`).join('\n')}\n`),
  }
  for (const t of ['ot', 'nt'] as const) {
    const entries = testamentSlots(t, o.counts ?? FIXTURE_COUNTS).map(s => (s ? (o.notes[`${s.book}.${s.chapter}.${s.verse}`] ?? null) : null))
    const z = makeZCom(entries, driver)
    files[`${dir}${t}.bzs`] = z.bzs
    files[`${dir}${t}.bzv`] = z.bzv
    files[`${dir}${t}.bzz`] = z.bzz
  }
  return zipSync(files)
}
```

- [ ] **Step 2: Write the failing tests**

`tests/data/sword.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { readZCom, SwordError, testamentSlots } from '../../data/lib/commentary/sword'
import { makeZCom } from '../helpers/swordFixture'

describe('testamentSlots', () => {
  it('has two headings, then each book’s introduction and each chapter’s introduction and verses', () => {
    const slots = testamentSlots('nt', { 40: [2], 41: [1, 1] })
    expect(slots.slice(0, 9)).toEqual([
      null,
      null,
      { book: 40, chapter: 0, verse: 0 },
      { book: 40, chapter: 1, verse: 0 },
      { book: 40, chapter: 1, verse: 1 },
      { book: 40, chapter: 1, verse: 2 },
      { book: 41, chapter: 0, verse: 0 },
      { book: 41, chapter: 1, verse: 0 },
      { book: 41, chapter: 1, verse: 1 },
    ])
    // Books 42-66 have no chapters here, so only their introduction slots follow Mark 2.
    expect(slots.length).toBe(2 + 4 + 5 + 25)
    expect(testamentSlots('ot', {}).length).toBe(2 + 39)
  })
})

describe('readZCom', () => {
  it('reads each slot’s note, empty slots and shared ones, for both index sizes', () => {
    for (const driver of ['zCom', 'zCom4'] as const) {
      const entries = readZCom(makeZCom([null, 'One', 'link', null, 'Two'], driver), driver)
      expect(entries.map(e => e.text)).toEqual(['', 'One', 'One', '', 'Two'])
      expect(entries[1]).toMatchObject({ block: 0, offset: 0, size: 3 })
      expect(entries[2]).toMatchObject({ block: 0, offset: 0, size: 3 })
      expect(entries[4]).toMatchObject({ block: 0, offset: 3, size: 3 })
    }
  })

  it('refuses index files of the wrong size', () => {
    const z = makeZCom(['One'], 'zCom')
    expect(() => readZCom(z, 'zCom4')).toThrow(SwordError)
  })
})
```

`tests/data/buildCommentary.test.ts`:

```ts
import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { buildCommentary, CommentaryBuildError } from '../../data/lib/commentary/buildCommentary'
import { verseChecksum } from '../../data/lib/strongs/buildStrongs'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

const JFB = makeModuleZip({
  name: 'jfb',
  driver: 'zCom4',
  notes: {
    '43.0.0': '<title type="main">JOHN</title>',
    '43.3.0': '<chapter n="3"/><title type="x-s">CHAPTER 3</title>',
    '43.3.14': '<hi type="bold">14-16. As Moses--</hi>lifted up',
    '43.3.15': 'link',
    '43.3.16': 'link',
    '43.3.17': 'Not to condemn.',
  },
})

const mhcNotes: Record<string, string | 'link' | null> = { '43.3.1': '<hi type="bold">Verses 1-8</hi> Nicodemus.', '43.4.1': 'Chapter four.' }
for (let v = 2; v <= 8; v++) mhcNotes[`43.3.${v}`] = 'link'
const MHC = makeModuleZip({ name: 'mhcc', notes: mhcNotes })

const rows = (path: string) => {
  const db = new Database(path, { readonly: true })
  try {
    return db
      .prepare(
        `SELECT work, book_id || ' ' || start_chapter || ':' || start_verse || '-' || end_chapter || ':' || end_verse AS range, text
         FROM commentary ORDER BY rowid`,
      )
      .all()
  } finally {
    db.close()
  }
}

describe('buildCommentary', () => {
  it('writes each note with the verses it covers, and leaves the verse text alone', () => {
    const path = makeFixtureBible()
    const db = new Database(path)
    const before = verseChecksum(db)
    db.close()

    const reports = buildCommentary(path, [
      { work: 'jfb', zip: JFB, emptyVersesJoinNote: false },
      { work: 'mhc', zip: MHC, emptyVersesJoinNote: true },
    ])

    expect(rows(path)).toEqual([
      { work: 'jfb', range: '43 1:1-1:1', text: '**JOHN**' },
      { work: 'jfb', range: '43 3:1-3:1', text: '**CHAPTER 3**' },
      { work: 'jfb', range: '43 3:14-3:16', text: '**14-16. As Moses--**lifted up' },
      { work: 'jfb', range: '43 3:17-3:17', text: 'Not to condemn.' },
      { work: 'mhc', range: '43 3:1-3:18', text: '**Verses 1-8**\n\nNicodemus.' },
      { work: 'mhc', range: '43 4:1-4:1', text: 'Chapter four.' },
    ])
    expect(reports).toEqual([
      { work: 'jfb', notes: 4, versesCovered: 6 },
      { work: 'mhc', notes: 2, versesCovered: 19 },
    ])
    const after = new Database(path, { readonly: true })
    expect(verseChecksum(after)).toEqual(before)
    after.close()
  })

  it('leaves empty verses without a note when they do not join the note before', () => {
    const path = makeFixtureBible()
    buildCommentary(path, [{ work: 'mhc', zip: MHC, emptyVersesJoinNote: false }])
    expect(rows(path).map(r => (r as { range: string }).range)).toEqual(['43 3:1-3:8', '43 4:1-4:1'])
  })

  it('replaces the table when run again', () => {
    const path = makeFixtureBible()
    buildCommentary(path, [{ work: 'jfb', zip: JFB, emptyVersesJoinNote: false }])
    buildCommentary(path, [{ work: 'jfb', zip: JFB, emptyVersesJoinNote: false }])
    expect(rows(path)).toHaveLength(4)
  })

  it('refuses modules it cannot read', () => {
    const path = makeFixtureBible()
    const build = (zip: Uint8Array) => () => buildCommentary(path, [{ work: 'jfb', zip, emptyVersesJoinNote: false }])
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { ModDrv: 'RawCom' } }))).toThrow(/ModDrv RawCom/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { Versification: 'NRSV' } }))).toThrow(/Versification NRSV/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { SourceType: 'ThML' } }))).toThrow(/SourceType ThML/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, counts: { 43: [0, 0, 17, 1] } }))).toThrow(/verse slots/)
    expect(build(new Uint8Array([1, 2, 3]))).toThrow(CommentaryBuildError)
  })
})
```

- [ ] **Step 3: Run them and see them fail**

Run: `npm test -- tests/data/sword.test.ts tests/data/buildCommentary.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 4: Write `data/lib/commentary/sword.ts`**

```ts
import { inflateSync } from 'node:zlib'

/** One verse slot of a SWORD commentary: where its note sits in the uncompressed blocks, and the note. */
export interface SwordEntry {
  block: number
  offset: number
  size: number
  text: string
}

export interface ZComFiles {
  /** *.bzs: 12 bytes per compressed block. */
  bzs: Uint8Array
  /** *.bzv: one record per verse slot (10 bytes in zCom, 12 in zCom4). */
  bzv: Uint8Array
  /** *.bzz: the zlib-compressed blocks. */
  bzz: Uint8Array
}

/** A verse slot in KJV versification: a book's introduction (chapter 0), a chapter's introduction (verse 0) or a verse. */
export interface Slot {
  book: number
  chapter: number
  verse: number
}

export class SwordError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SwordError'
  }
}

const buffer = (u: Uint8Array) => Buffer.from(u.buffer, u.byteOffset, u.byteLength)

/** Every verse slot of one testament of a zCom or zCom4 module whose blocks are zlib-compressed. */
export function readZCom(files: ZComFiles, driver: 'zCom' | 'zCom4'): SwordEntry[] {
  const bzs = buffer(files.bzs)
  const bzv = buffer(files.bzv)
  const bzz = buffer(files.bzz)
  const recordSize = driver === 'zCom4' ? 12 : 10
  if (bzs.length % 12 !== 0 || bzv.length % recordSize !== 0) throw new SwordError(`The ${driver} index files have the wrong size`)
  const blocks: Buffer[] = []
  for (let i = 0; i < bzs.length; i += 12) {
    const offset = bzs.readUInt32LE(i)
    const size = bzs.readUInt32LE(i + 4)
    if (offset + size > bzz.length) throw new SwordError(`Block ${i / 12} runs past the end of the data file`)
    blocks.push(inflateSync(bzz.subarray(offset, offset + size)))
  }
  const entries: SwordEntry[] = []
  for (let i = 0; i < bzv.length; i += recordSize) {
    const block = bzv.readUInt32LE(i)
    const offset = bzv.readUInt32LE(i + 4)
    const size = recordSize === 12 ? bzv.readUInt32LE(i + 8) : bzv.readUInt16LE(i + 8)
    if (size === 0) {
      entries.push({ block, offset, size, text: '' })
      continue
    }
    const data = blocks[block]
    if (!data || offset + size > data.length) throw new SwordError(`Verse slot ${i / recordSize} points outside its block`)
    entries.push({ block, offset, size, text: data.subarray(offset, offset + size).toString('utf8') })
  }
  return entries
}

/**
 * The verse slots of one testament in SWORD's order: two heading slots (null), then for each book its introduction, and
 * for each chapter its introduction and its verses. `counts[book]` lists each chapter's number of verses.
 */
export function testamentSlots(testament: 'ot' | 'nt', counts: Record<number, number[]>): (Slot | null)[] {
  const [first, last] = testament === 'ot' ? [1, 39] : [40, 66]
  const slots: (Slot | null)[] = [null, null]
  for (let book = first; book <= last; book++) {
    slots.push({ book, chapter: 0, verse: 0 })
    ;(counts[book] ?? []).forEach((verses, i) => {
      slots.push({ book, chapter: i + 1, verse: 0 })
      for (let verse = 1; verse <= verses; verse++) slots.push({ book, chapter: i + 1, verse })
    })
  }
  return slots
}
```

- [ ] **Step 5: Write `data/lib/commentary/buildCommentary.ts`**

```ts
import Database from 'better-sqlite3'
import { strFromU8, unzipSync } from 'fflate'
import type { CommentaryWork } from '../../../src/shared/commentary'
import { verseChecksum } from '../strongs/buildStrongs'
import { osisToNote } from './noteText'
import { readZCom, testamentSlots, type Slot, type SwordEntry, type ZComFiles } from './sword'

export interface CommentaryModule {
  work: CommentaryWork
  /** CrossWire's zip of the module (packages/rawzip). */
  zip: Uint8Array
  /** Empty verses after a note in the same chapter take that note (Matthew Henry's module leaves them empty). */
  emptyVersesJoinNote: boolean
}

export interface CommentaryRow {
  work: CommentaryWork
  book: number
  chapter: number
  startVerse: number
  endVerse: number
  text: string
}

export interface CommentaryReport {
  work: CommentaryWork
  notes: number
  /** Verses with a note, a verse counted once per note on it. */
  versesCovered: number
}

export class CommentaryBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CommentaryBuildError'
  }
}

/** The first value of each key=value line of a SWORD .conf file. */
export function parseConf(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\w+)=(.*)$/.exec(line.trim())
    if (m && !(m[1] in out)) out[m[1]] = m[2].trim()
  }
  return out
}

interface Module {
  driver: 'zCom' | 'zCom4'
  ot: ZComFiles | null
  nt: ZComFiles | null
}

function readModule(zip: Uint8Array): Module {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(zip)
  } catch (e) {
    throw new CommentaryBuildError(`The module is not a zip file (${(e as Error).message})`)
  }
  const confName = Object.keys(files).find(n => /^mods\.d\/[^/]+\.conf$/i.test(n))
  if (!confName) throw new CommentaryBuildError('The zip has no mods.d/*.conf: is it a SWORD module?')
  const conf = parseConf(strFromU8(files[confName]))
  const driver = conf.ModDrv
  if (driver !== 'zCom' && driver !== 'zCom4') throw new CommentaryBuildError(`ModDrv ${driver} is not supported (only zCom and zCom4)`)
  if ((conf.CompressType ?? '').toUpperCase() !== 'ZIP') throw new CommentaryBuildError(`CompressType ${conf.CompressType} is not supported (only ZIP)`)
  if ((conf.SourceType ?? '').toUpperCase() !== 'OSIS') throw new CommentaryBuildError(`SourceType ${conf.SourceType} is not supported (only OSIS)`)
  const versification = conf.Versification ?? 'KJV'
  if (versification !== 'KJV') throw new CommentaryBuildError(`Versification ${versification} is not supported (only KJV)`)
  const dir = (conf.DataPath ?? '').replace(/^\.\//, '').replace(/\/?$/, '/')
  const part = (t: 'ot' | 'nt'): ZComFiles | null => {
    const [bzs, bzv, bzz] = ['bzs', 'bzv', 'bzz'].map(ext => files[`${dir}${t}.${ext}`])
    return bzs && bzv && bzz ? { bzs, bzv, bzz } : null
  }
  return { driver, ot: part('ot'), nt: part('nt') }
}

/**
 * One testament's notes. Verses sharing one entry make one note; a book's or chapter's introduction is a note on the
 * chapter's first verse. A note never runs past its chapter.
 */
export function notesFromSlots(
  work: CommentaryWork,
  slots: (Slot | null)[],
  entries: SwordEntry[],
  emptyVersesJoinNote: boolean,
): CommentaryRow[] {
  if (entries.length !== slots.length) {
    throw new CommentaryBuildError(`The ${work} module has ${entries.length} verse slots where KJV versification has ${slots.length}`)
  }
  const rows: CommentaryRow[] = []
  let run: { row: CommentaryRow; key: string } | null = null
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]
    const entry = entries[i]
    if (!slot) continue
    if (slot.verse === 0) {
      run = null
      const text = entry.size > 0 ? osisToNote(entry.text) : ''
      if (text) rows.push({ work, book: slot.book, chapter: Math.max(1, slot.chapter), startVerse: 1, endVerse: 1, text })
      continue
    }
    const sameChapter = run !== null && run.row.book === slot.book && run.row.chapter === slot.chapter
    if (entry.size === 0) {
      if (run && sameChapter && emptyVersesJoinNote) run.row.endVerse = slot.verse
      else run = null
      continue
    }
    const key = `${entry.block}:${entry.offset}:${entry.size}`
    if (run && sameChapter && run.key === key) {
      run.row.endVerse = slot.verse
      continue
    }
    const text = osisToNote(entry.text)
    if (!text) {
      run = null
      continue
    }
    run = { row: { work, book: slot.book, chapter: slot.chapter, startVerse: slot.verse, endVerse: slot.verse, text }, key }
    rows.push(run.row)
  }
  return rows
}

const SCHEMA = `
DROP TABLE IF EXISTS commentary;
CREATE TABLE commentary (
  work TEXT NOT NULL, book_id INTEGER NOT NULL,
  start_chapter INTEGER NOT NULL, start_verse INTEGER NOT NULL,
  end_chapter INTEGER NOT NULL, end_verse INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX commentary_verse ON commentary (work, book_id, start_chapter, start_verse);
`

/** Replaces the commentary table in the Bible database with the notes of `modules`. */
export function buildCommentary(dbPath: string, modules: CommentaryModule[]): CommentaryReport[] {
  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const counts: Record<number, number[]> = {}
    const chapters = db.prepare('SELECT book_id, chapter, max(verse) FROM verses GROUP BY book_id, chapter').raw().all() as [number, number, number][]
    for (const [book, chapter, verses] of chapters) {
      const list = (counts[book] ??= [])
      while (list.length < chapter - 1) list.push(0)
      list[chapter - 1] = verses
    }

    const rows: CommentaryRow[] = []
    const reports: CommentaryReport[] = []
    for (const m of modules) {
      const module = readModule(m.zip)
      const mine: CommentaryRow[] = []
      for (const t of ['ot', 'nt'] as const) {
        const files = module[t]
        if (!files) throw new CommentaryBuildError(`The ${m.work} module has no ${t === 'ot' ? 'Old' : 'New'} Testament files`)
        mine.push(...notesFromSlots(m.work, testamentSlots(t, counts), readZCom(files, module.driver), m.emptyVersesJoinNote))
      }
      reports.push({ work: m.work, notes: mine.length, versesCovered: mine.reduce((n, r) => n + r.endVerse - r.startVerse + 1, 0) })
      rows.push(...mine)
    }

    db.transaction(() => {
      db.exec(SCHEMA)
      const insert = db.prepare('INSERT INTO commentary VALUES (?, ?, ?, ?, ?, ?, ?)')
      for (const r of rows) insert.run(r.work, r.book, r.chapter, r.startVerse, r.chapter, r.endVerse, r.text)
    })()
    db.exec('VACUUM')

    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new CommentaryBuildError('The verse text changed during the import')
    return reports
  } finally {
    db.close()
  }
}
```

- [ ] **Step 6: Run the tests**

Run: `npm test -- tests/data/sword.test.ts tests/data/buildCommentary.test.ts`
Expected: PASS.

- [ ] **Step 7: Write the import script, the sources file and the package scripts**

`data/import-commentaries.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildCommentary } from './lib/commentary/buildCommentary'

const SOURCE = join(process.cwd(), 'data', 'source', 'commentaries')
const DB = join(process.cwd(), 'resources', 'bible.db')
const DOWNLOADS = 'https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/'
const MODULES = [
  { work: 'jfb', file: 'JFB.zip', emptyVersesJoinNote: false },
  { work: 'mhc', file: 'MHCC.zip', emptyVersesJoinNote: true },
] as const

for (const path of [DB, ...MODULES.map(m => join(SOURCE, m.file))]) {
  if (!existsSync(path)) {
    console.error(`Not found: ${path}`)
    if (path !== DB) console.error(`Download ${DOWNLOADS}JFB.zip and ${DOWNLOADS}MHCC.zip into data/source/commentaries/`)
    process.exit(1)
  }
}

try {
  const reports = buildCommentary(
    DB,
    MODULES.map(m => ({ work: m.work, zip: readFileSync(join(SOURCE, m.file)), emptyVersesJoinNote: m.emptyVersesJoinNote })),
  )
  for (const r of reports) console.log(`${r.work}: ${r.notes} notes covering ${r.versesCovered} verses.`)
  console.log(`Wrote the commentary to ${DB}`)
} catch (e) {
  console.error((e as Error).message)
  process.exit(1)
}
```

`COMMENTARY-SOURCES.txt`:

```text
Commentaries in Bible Display

Jamieson, Fausset and Brown, Commentary Critical and Explanatory on the Whole Bible (1871).
Matthew Henry, Concise Commentary on the Whole Bible.

Both are in the public domain. The text comes from the CrossWire Bible Society's SWORD modules
JFB (version 3.0, 2021-02-15) and MHCC (version 2.0, 2021-02-14), both marked "DistributionLicense=Public Domain":
  https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=JFB
  https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=MHCC
```

In `package.json` (LF line endings), after the `import-crossrefs` script line:

```json
    "import-commentaries": "esbuild data/import-commentaries.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-commentaries.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-commentaries.cjs",
```

and in `build.extraResources`, after the `CROSSREFS-LICENSE.txt` entry:

```json
      {
        "from": "COMMENTARY-SOURCES.txt",
        "to": "COMMENTARY-SOURCES.txt"
      },
```

- [ ] **Step 8: Download the modules and run the import**

```bash
mkdir -p data/source/commentaries
curl -sSfL -o data/source/commentaries/JFB.zip https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/JFB.zip
curl -sSfL -o data/source/commentaries/MHCC.zip https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/MHCC.zip
npm run import-commentaries
```

Expected: `jfb: … notes covering … verses.`, `mhc: … notes …`, `Wrote the commentary to …resources\bible.db`. (`data/source/` is git-ignored; the zips are not committed.)

Check John 3:16 by hand (prints the ranges JFB and Matthew Henry give it):

```bash
cat > out/peek-commentary.cjs <<'EOF'
const Database = require(require('path').resolve('node_modules/better-sqlite3'))
const db = new Database('resources/bible.db', { readonly: true })
for (const w of ['jfb', 'mhc']) {
  console.log(w, db.prepare('SELECT count(*) n FROM commentary WHERE work = ?').get(w).n, 'notes')
  for (const r of db.prepare("SELECT start_chapter||':'||start_verse||'-'||end_verse r, substr(text, 1, 60) t FROM commentary WHERE work = ? AND book_id = 43 AND start_chapter = 3 AND start_verse <= 16 AND end_verse >= 16").all(w)) console.log(' ', r.r, r.t)
}
EOF
ELECTRON_RUN_AS_NODE=1 npx electron out/peek-commentary.cjs
```

Expected: JFB about 15,000 notes or more with `3:14-16 **14-16. And as Moses, &c.--**…`; Matthew Henry about 4,000 notes with `3:1-21 **Chapter 3**…`. Report the exact counts and the size of `resources/bible.db` before and after in your report.

- [ ] **Step 9: Run all the tests and commit**

Run: `npm test` and `npm run typecheck`. Expected: PASS (`tests/data/realBible.test.ts` still passes: the verse text is unchanged).

```bash
git add data/lib/commentary/sword.ts data/lib/commentary/buildCommentary.ts data/import-commentaries.ts tests/helpers/swordFixture.ts tests/data/sword.test.ts tests/data/buildCommentary.test.ts COMMENTARY-SOURCES.txt package.json resources/bible.db
git commit -m "feat(commentary): import JFB and Matthew Henry's Concise into the Bible database"
```

---

### Task 5: Look notes up, over IPC, and check the real database

**Files:**
- Create: `data/lib/commentary/checkCommentary.ts`, `scripts/check-commentary.ts`
- Modify: `src/main/bibleDb.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `tests/helpers/fakeControlApi.ts`, `src/shared/studyPrefs.ts`, `package.json`
- Test: `tests/main/bibleDbCommentary.test.ts` (new), `tests/data/checkCommentary.test.ts` (new), `tests/shared/studyPrefs.test.ts`

**Interfaces:**
- Consumes (Tasks 3–4): `CommentaryWork`, `CommentaryNote`, `isCommentaryWork`, `buildCommentary`, `makeModuleZip`.
- Produces: `BibleDb.hasCommentary: boolean`; `BibleDb.commentary(work: CommentaryWork, v: VerseRef): CommentaryNote[] | null` (null when the database has no commentary; notes containing the verse, by start then import order); `BibleDb.commentaryCount(work): number`; IPC `getCommentary: 'commentary:get'`; `ControlApi.getCommentary(work: CommentaryWork, verse: VerseRef): Promise<CommentaryNote[] | null>`; `StudyPrefs.commentary: CommentaryWork` (default `'jfb'`); `checkCommentary(dbPath, expect?): string[]`; npm script `check-commentary`, run by `dist`.

- [ ] **Step 1: Write the failing tests**

`tests/main/bibleDbCommentary.test.ts`:

```ts
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { buildCommentary } from '../../data/lib/commentary/buildCommentary'
import { BibleDb } from '../../src/main/bibleDb'
import { spanLabel } from '../../src/shared/parser'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

let db: BibleDb | null = null
afterEach(() => {
  db?.close()
  db = null
})

const withCommentary = () => {
  const path = makeFixtureBible()
  const jfb = makeModuleZip({
    name: 'jfb',
    notes: { '43.3.0': '<title>CHAPTER 3</title>', '43.3.1': 'First.', '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link', '43.3.17': 'Condemn.' },
  })
  const mhc = makeModuleZip({ name: 'mhcc', notes: { '43.3.1': 'Nicodemus.' } })
  buildCommentary(path, [
    { work: 'jfb', zip: jfb, emptyVersesJoinNote: false },
    { work: 'mhc', zip: mhc, emptyVersesJoinNote: true },
  ])
  return path
}
const labels = (notes: { range: Parameters<typeof spanLabel>[0]; text: string }[] | null) => notes?.map(n => `${spanLabel(n.range)}: ${n.text}`)

describe('BibleDb.commentary', () => {
  it('gives the notes covering a verse', () => {
    db = BibleDb.open(withCommentary())
    expect(db.hasCommentary).toBe(true)
    expect(labels(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 }))).toEqual(['John 3:14-16: Moses.'])
    expect(labels(db.commentary('mhc', { bookId: 43, chapter: 3, verse: 16 }))).toEqual(['John 3:1-18: Nicodemus.'])
  })

  it('gives a chapter’s introduction before the first verse’s note', () => {
    db = BibleDb.open(withCommentary())
    expect(labels(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 1 }))).toEqual(['John 3:1: **CHAPTER 3**', 'John 3:1: First.'])
  })

  it('gives an empty list for a verse with no note, and counts the notes', () => {
    db = BibleDb.open(withCommentary())
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 18 })).toEqual([])
    expect(db.commentaryCount('jfb')).toBe(4)
    expect(db.commentaryCount('mhc')).toBe(1)
  })

  it('gives null when the Bible database has no commentary', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.hasCommentary).toBe(false)
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 })).toBeNull()
    expect(db.commentaryCount('jfb')).toBe(0)
  })

  it('still opens a database whose table was dropped', () => {
    const path = withCommentary()
    const raw = new Database(path)
    raw.exec('DROP TABLE commentary')
    raw.close()
    db = BibleDb.open(path)
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 })).toBeNull()
  })
})
```

`tests/data/checkCommentary.test.ts`:

```ts
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCommentary } from '../../data/lib/commentary/buildCommentary'
import { checkCommentary, type CommentaryExpectations } from '../../data/lib/commentary/checkCommentary'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

const EXPECT: CommentaryExpectations = {
  minNotes: { jfb: 1, mhc: 1 },
  samples: [
    { work: 'jfb', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:14-16', contains: 'Moses' },
    { work: 'mhc', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:1-18', contains: 'Nicodemus' },
  ],
}

const bible = (jfbNotes: Record<string, string | 'link' | null> | null) => {
  const path = makeFixtureBible()
  if (jfbNotes) {
    buildCommentary(path, [
      { work: 'jfb', zip: makeModuleZip({ name: 'jfb', notes: jfbNotes }), emptyVersesJoinNote: false },
      { work: 'mhc', zip: makeModuleZip({ name: 'mhcc', notes: { '43.3.1': 'Nicodemus.' } }), emptyVersesJoinNote: true },
    ])
  }
  return path
}

describe('checkCommentary', () => {
  it('finds nothing wrong with good notes', () => {
    expect(checkCommentary(bible({ '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link' }), EXPECT)).toEqual([])
  })

  it('says what is wrong', () => {
    expect(checkCommentary(bible(null), EXPECT)).toEqual(['There is no commentary in the Bible database. Run: npm run import-commentaries'])
    expect(checkCommentary(bible({ '43.3.16': 'Moses.' }), EXPECT)).toEqual([
      'jfb on John 3:16 should have a note on John 3:14-16; it has John 3:16.',
    ])
    expect(checkCommentary(bible({ '43.3.14': 'Aaron.', '43.3.15': 'link', '43.3.16': 'link' }), EXPECT)).toEqual([
      'jfb’s note on John 3:14-16 should mention "Moses".',
    ])
    expect(checkCommentary(bible({ '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link' }), { ...EXPECT, minNotes: { jfb: 5, mhc: 1 } })).toEqual([
      'Only 1 jfb notes; expected at least 5.',
    ])
  })
})

const REAL = join(process.cwd(), 'resources', 'bible.db')
describe.skipIf(!existsSync(REAL))('resources/bible.db', () => {
  it('has the commentary', () => {
    expect(checkCommentary(REAL)).toEqual([])
  })
})
```

Add to `tests/shared/studyPrefs.test.ts`:

```ts
  it('keeps the chosen commentary, JFB at first', () => {
    expect(DEFAULT_STUDY_PREFS.commentary).toBe('jfb')
    expect(normalizeStudyPrefs({ commentary: 'mhc' }).commentary).toBe('mhc')
    expect(normalizeStudyPrefs({ commentary: 'gill' }).commentary).toBe('jfb')
  })
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/main/bibleDbCommentary.test.ts tests/data/checkCommentary.test.ts tests/shared/studyPrefs.test.ts`
Expected: FAIL.

- [ ] **Step 3: `BibleDb` lookups (`src/main/bibleDb.ts`)**

- import `type { CommentaryNote, CommentaryWork } from '../shared/commentary'`.
- constructor: add a fourth parameter `readonly hasCommentary: boolean,` after `hasCrossRefs`.
- in `open`, after the `crossRefs` query:

```ts
      const commentary = db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'commentary'").get() as { n: number }
      return new BibleDb(db, tables.n === 2, crossRefs.n === 1, commentary.n === 1)
```

(replacing the old `return`).
- after `crossRefCount()`:

```ts
  /** The notes of one commentary covering a verse, in order; null when this database has no commentary. */
  commentary(work: CommentaryWork, v: VerseRef): CommentaryNote[] | null {
    if (!this.hasCommentary) return null
    const at = key(v.chapter, v.verse)
    const rows = this.db
      .prepare(
        `SELECT book_id AS b, start_chapter AS sc, start_verse AS sv, end_chapter AS ec, end_verse AS ev, text
         FROM commentary
         WHERE work = ? AND book_id = ? AND start_chapter <= ? AND end_chapter >= ?
           AND start_chapter * 1000 + start_verse <= ? AND end_chapter * 1000 + end_verse >= ?
         ORDER BY start_chapter, start_verse, rowid`,
      )
      .all(work, v.bookId, v.chapter, v.chapter, at, at) as { b: number; sc: number; sv: number; ec: number; ev: number; text: string }[]
    return rows.map(r => ({ range: { bookId: r.b, startChapter: r.sc, startVerse: r.sv, endChapter: r.ec, endVerse: r.ev }, text: r.text }))
  }

  commentaryCount(work: CommentaryWork): number {
    if (!this.hasCommentary) return 0
    return (this.db.prepare('SELECT count(*) AS n FROM commentary WHERE work = ?').get(work) as { n: number }).n
  }
```

- [ ] **Step 4: IPC, API, preload and the fake API**

- `src/shared/ipc.ts`: after `getCrossRefs: 'crossrefs:get',` add `getCommentary: 'commentary:get',`.
- `src/shared/api.ts`: import `type { CommentaryNote, CommentaryWork } from './commentary'`; after `getCrossRefs(…)`:

```ts
  /** The notes of one commentary on a verse; null when this copy has no commentary. */
  getCommentary(work: CommentaryWork, verse: VerseRef): Promise<CommentaryNote[] | null>
```

- `src/preload/index.ts`: after `getCrossRefs: …,` add `getCommentary: (work, verse) => ipcRenderer.invoke(IPC.getCommentary, work, verse),`.
- `src/main/ipc.ts` (LF): import `{ isCommentaryWork } from '../shared/commentary'`; after the `IPC.getCrossRefs` handler:

```ts
  ipcMain.handle(IPC.getCommentary, (_e, rawWork: unknown, rawVerse: unknown) => {
    const verse = toVerseRef(rawVerse)
    if (isCommentaryWork(rawWork) && verse) return ctx.bible.commentary(rawWork, verse)
    return ctx.bible.hasCommentary ? [] : null
  })
```

- `tests/helpers/fakeControlApi.ts`: import `type { CommentaryNote } from '../../src/shared/commentary'`; after `getCrossRefs` add `getCommentary: vi.fn(async (): Promise<CommentaryNote[] | null> => []),`.

- [ ] **Step 5: The chosen commentary in the study preferences**

In `src/shared/studyPrefs.ts`: import `{ isCommentaryWork, type CommentaryWork } from './commentary'`; add to `StudyPrefs` after `columns`:

```ts
  /** The commentary the Commentary section shows. */
  commentary: CommentaryWork
```

`DEFAULT_STUDY_PREFS`: `commentary: 'jfb',`. `normalizeStudyPrefs`: `commentary: isCommentaryWork(r.commentary) ? r.commentary : 'jfb',`.

- [ ] **Step 6: The check and its script**

`data/lib/commentary/checkCommentary.ts`:

```ts
import { BibleDb } from '../../../src/main/bibleDb'
import type { CommentaryWork } from '../../../src/shared/commentary'
import { spanLabel } from '../../../src/shared/parser'
import type { VerseRef } from '../../../src/shared/pickerSelection'

export interface CommentaryExpectations {
  /** At least this many notes of each commentary. */
  minNotes: Record<CommentaryWork, number>
  /** A verse whose notes must include one on `range` that mentions `contains`. */
  samples: { work: CommentaryWork; verse: VerseRef; range: string; contains: string }[]
}

export const COMMENTARY_EXPECTATIONS: CommentaryExpectations = {
  minNotes: { jfb: 10_000, mhc: 3_000 },
  samples: [
    { work: 'jfb', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:14-16', contains: 'Moses' },
    { work: 'mhc', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:1-21', contains: 'Nicodemus' },
  ],
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

/** What is wrong with the Bible database's commentary; empty when nothing is. */
export function checkCommentary(dbPath: string, expect: CommentaryExpectations = COMMENTARY_EXPECTATIONS): string[] {
  const db = BibleDb.open(dbPath)
  try {
    if (!db.hasCommentary) return ['There is no commentary in the Bible database. Run: npm run import-commentaries']
    const problems: string[] = []
    for (const work of ['jfb', 'mhc'] as const) {
      const n = db.commentaryCount(work)
      if (n < expect.minNotes[work]) problems.push(`Only ${n} ${work} notes; expected at least ${expect.minNotes[work]}.`)
    }
    for (const s of expect.samples) {
      const notes = db.commentary(s.work, s.verse) ?? []
      const hit = notes.find(n => spanLabel(n.range) === s.range)
      if (!hit) {
        const has = notes.map(n => spanLabel(n.range)).join(', ') || 'none'
        problems.push(`${s.work} on ${verseLabel(s.verse)} should have a note on ${s.range}; it has ${has}.`)
      } else if (!hit.text.includes(s.contains)) problems.push(`${s.work}’s note on ${s.range} should mention "${s.contains}".`)
    }
    return problems
  } finally {
    db.close()
  }
}
```

`scripts/check-commentary.ts`:

```ts
// Run before building an installer: the Bible database must hold the commentary.
import { join } from 'node:path'
import { checkCommentary } from '../data/lib/commentary/checkCommentary'

const problems = checkCommentary(join(process.cwd(), 'resources', 'bible.db'))
if (problems.length > 0) {
  for (const p of problems) console.error(p)
  process.exit(1)
}
console.log('The commentary is good.')
```

`package.json`: after `check-crossrefs` add

```json
    "check-commentary": "esbuild scripts/check-commentary.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-commentary.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-commentary.cjs",
```

and in `dist` change `npm run check-crossrefs && ` to `npm run check-crossrefs && npm run check-commentary && `.

- [ ] **Step 7: Run the tests and the check**

Run: `npm test -- tests/main/bibleDbCommentary.test.ts tests/data/checkCommentary.test.ts tests/shared/studyPrefs.test.ts`, then `npm run check-commentary` (expected: `The commentary is good.`), then `npm test` and `npm run typecheck`. If a test compares a whole `StudyPrefs`, add `commentary: 'jfb'`.

Time one lookup on the real database and report it (it must be under 20 ms):

```bash
cat > out/time-commentary.cjs <<'EOF'
require('esbuild').buildSync({ entryPoints: ['src/main/bibleDb.ts'], bundle: true, platform: 'node', format: 'cjs', external: ['better-sqlite3'], outfile: 'out/bibleDb-timing.cjs' })
const { BibleDb } = require('./bibleDb-timing.cjs')
const db = BibleDb.open('resources/bible.db')
const t = process.hrtime.bigint()
for (let i = 0; i < 100; i++) db.commentary(i % 2 ? 'jfb' : 'mhc', { bookId: 19, chapter: 119, verse: 100 })
console.log('ms per lookup:', Number(process.hrtime.bigint() - t) / 1e6 / 100)
EOF
ELECTRON_RUN_AS_NODE=1 npx electron out/time-commentary.cjs
```

- [ ] **Step 8: Commit**

```bash
git add src/main/bibleDb.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/main/ipc.ts tests/helpers/fakeControlApi.ts src/shared/studyPrefs.ts data/lib/commentary/checkCommentary.ts scripts/check-commentary.ts package.json tests/main/bibleDbCommentary.test.ts tests/data/checkCommentary.test.ts tests/shared/studyPrefs.test.ts
git commit -m "feat(commentary): look up a verse's notes; check the database before building"
```

---

### Task 6: The Commentary section

**Files:**
- Create: `src/renderer/src/control/useCommentary.ts`, `src/renderer/src/control/CommentaryPanel.tsx`
- Modify: `src/shared/panels.ts`, `src/main/userDb.ts` (`PANEL_KEYS`), `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/CommentaryPanel.test.tsx` (new), `tests/renderer/CommentaryStudy.test.tsx` (new)

**Interfaces:**
- Consumes (Tasks 3, 5): `COMMENTARIES`, `noteParagraphs`, `CommentaryNote`, `CommentaryWork`, `ControlApi.getCommentary`, `StudyPrefs.commentary`; `crossRefVerse` state in `ControlScreen` (the verse Cross-references follows).
- Produces: panel name `'commentary'` (saved as `commentarySectionCollapsed`, open at first); `useCommentary(work, verse): CommentaryView` with `{ status: 'none' | 'loading' | 'ready' | 'missing' | 'error'; notes: CommentaryNote[]; retry(): void }`; `CommentaryPanel` props `{ verse: VerseRef | null; work: CommentaryWork; onWork(work: CommentaryWork): void; view: CommentaryView; children?: ReactNode }` — `children` is where Task 10 puts the link buttons (shown under the switch).

- [ ] **Step 1: Write the failing tests**

`tests/renderer/CommentaryPanel.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommentaryPanel } from '../../src/renderer/src/control/CommentaryPanel'
import type { CommentaryView } from '../../src/renderer/src/control/useCommentary'
import type { CommentaryNote } from '../../src/shared/commentary'

let root: Root
let host: HTMLDivElement
const onWork = vi.fn()
const retry = vi.fn()
const JOHN_3_16 = { bookId: 43, chapter: 3, verse: 16 }
const NOTE: CommentaryNote = {
  range: { bookId: 43, startChapter: 3, startVerse: 14, endChapter: 3, endVerse: 16 },
  text: '**14-16. As Moses--**lifted *up*\n\nSecond paragraph.',
}
const view = (v: Partial<CommentaryView>): CommentaryView => ({ status: 'ready', notes: [], retry, ...v })

function render(verse: typeof JOHN_3_16 | null, v: CommentaryView, work: 'jfb' | 'mhc' = 'jfb') {
  act(() => root.render(<CommentaryPanel verse={verse} work={work} onWork={onWork} view={v} />))
}
const text = () => host.textContent ?? ''
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onWork.mockClear()
  retry.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('CommentaryPanel', () => {
  it('asks for a verse first', () => {
    render(null, view({ status: 'none' }))
    expect(text()).toContain('Click a verse to see its commentary.')
  })

  it('shows each note with its verses, paragraphs, bold and italics, and the credit', () => {
    render(JOHN_3_16, view({ notes: [NOTE] }))
    expect(host.querySelector('h4')!.textContent).toBe('Commentary · John 3:16')
    expect(host.querySelector('h5')!.textContent).toBe('John 3:14-16')
    const paragraphs = [...host.querySelectorAll('.commentary__note p')]
    expect(paragraphs.map(p => p.textContent)).toEqual(['14-16. As Moses--lifted up', 'Second paragraph.'])
    expect(paragraphs[0].querySelector('strong')!.textContent).toBe('14-16. As Moses--')
    expect(paragraphs[0].querySelector('em')!.textContent).toBe('up')
    expect(text()).toContain('Jamieson, Fausset and Brown, 1871 · public domain')
  })

  it('switches between JFB and Matthew Henry', () => {
    render(JOHN_3_16, view({ notes: [NOTE] }), 'mhc')
    expect(button('Matthew Henry').getAttribute('aria-pressed')).toBe('true')
    expect(button('JFB').getAttribute('aria-pressed')).toBe('false')
    expect(text()).toContain('Matthew Henry, Concise Commentary, 1706–1721 · public domain')
    act(() => button('JFB').click())
    expect(onWork).toHaveBeenCalledWith('jfb')
  })

  it('says when there is no note, no commentary, or an error', () => {
    render(JOHN_3_16, view({ notes: [] }))
    expect(text()).toContain('No note on this verse.')
    render(JOHN_3_16, view({ status: 'missing' }))
    expect(text()).toContain('No commentary is installed.')
    render(JOHN_3_16, view({ status: 'error' }))
    expect(text()).toContain("Couldn't load the commentary.")
    act(() => button('Retry').click())
    expect(retry).toHaveBeenCalled()
  })
})
```

`tests/renderer/CommentaryStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommentaryNote, CommentaryWork } from '../../src/shared/commentary'
import type { VerseRef } from '../../src/shared/pickerSelection'
import type { StudyPrefs } from '../../src/shared/studyPrefs'
import { button, click, closeStudyWindow, find, openStudyWindow, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const notesFor = async (work: CommentaryWork, v: VerseRef): Promise<CommentaryNote[]> =>
  v.bookId === 43 && v.chapter === 3 && v.verse === 16
    ? [{ range: { bookId: 43, startChapter: 3, startVerse: work === 'jfb' ? 14 : 1, endChapter: 3, endVerse: work === 'jfb' ? 16 : 21 }, text: `${work} note` }]
    : []
const panel = () => find('section[aria-label="Commentary"]')!
const verseNumber = (key: string) => find(`.reading [data-number="${key}"]`)

describe('the Commentary section in the study window', () => {
  it('follows the verse number you click, and switches commentaries', async () => {
    const api = await openStudyWindow({ getCommentary: vi.fn(notesFor) })
    expect(panel().textContent).toContain('Click a verse to see its commentary.')
    await show('John 3')
    await click(verseNumber('43.3.16'))
    expect(api.getCommentary).toHaveBeenLastCalledWith('jfb', { bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('John 3:14-16')
    await click(button('Matthew Henry'))
    expect(api.getCommentary).toHaveBeenLastCalledWith('mhc', { bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('John 3:1-21')
    expect((api.setStudyPrefs.mock.calls.at(-1)![0] as StudyPrefs).commentary).toBe('mhc')
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/renderer/CommentaryPanel.test.tsx tests/renderer/CommentaryStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: The panel name**

`src/shared/panels.ts`: in `PANEL_NAMES` put `'commentary'` after `'crossrefs'`. `src/main/userDb.ts` `PANEL_KEYS`: after `crossrefs: 'crossrefsSectionCollapsed',` add `commentary: 'commentarySectionCollapsed',`.

- [ ] **Step 4: `src/renderer/src/control/useCommentary.ts`**

```ts
import { useEffect, useState } from 'react'
import type { CommentaryNote, CommentaryWork } from '../../../shared/commentary'
import type { VerseRef } from '../../../shared/pickerSelection'

export type CommentaryStatus = 'none' | 'loading' | 'ready' | 'missing' | 'error'

export interface CommentaryView {
  status: CommentaryStatus
  notes: CommentaryNote[]
  retry(): void
}

const EMPTY: CommentaryNote[] = []

/** One commentary's notes on the chosen verse. A late answer for an earlier verse or commentary is ignored. */
export function useCommentary(work: CommentaryWork, verse: VerseRef | null): CommentaryView {
  const [state, setState] = useState<{ key: string; status: CommentaryStatus; notes: CommentaryNote[] }>({ key: '', status: 'none', notes: EMPTY })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${work}:${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) {
      setState({ key, status: 'none', notes: EMPTY })
      return
    }
    let live = true
    setState({ key, status: 'loading', notes: EMPTY })
    window.bible.control.getCommentary(work, verse).then(
      notes => live && setState(notes === null ? { key, status: 'missing', notes: EMPTY } : { key, status: 'ready', notes }),
      () => live && setState({ key, status: 'error', notes: EMPTY }),
    )
    return () => {
      live = false
    }
    // The verse and commentary are read through the key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  const current = state.key === key ? state : { status: (verse ? 'loading' : 'none') as CommentaryStatus, notes: EMPTY }
  return { status: current.status, notes: current.notes, retry: () => setAttempt(n => n + 1) }
}
```

- [ ] **Step 5: `src/renderer/src/control/CommentaryPanel.tsx`**

```tsx
import type { ReactNode } from 'react'
import { COMMENTARIES, noteParagraphs, type CommentaryWork, type NoteRun } from '../../../shared/commentary'
import { spanLabel } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { CommentaryView } from './useCommentary'

interface Props {
  /** The verse the notes are on (the one Cross-references follows), or null before one is chosen. */
  verse: VerseRef | null
  work: CommentaryWork
  onWork(work: CommentaryWork): void
  view: CommentaryView
  /** Shown under the switch (the online resources' buttons). */
  children?: ReactNode
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

function Run({ run }: { run: NoteRun }) {
  const text = run.italic ? <em>{run.text}</em> : run.text
  return run.bold ? <strong>{text}</strong> : <>{text}</>
}

/** The study window's commentary on one verse. Notes are text, never HTML. */
export function CommentaryPanel({ verse, work, onWork, view, children }: Props) {
  const info = COMMENTARIES.find(c => c.id === work) ?? COMMENTARIES[0]

  let body: ReactNode
  if (!verse) body = <p className="muted">Click a verse to see its commentary.</p>
  else if (view.status === 'missing') body = <p className="muted">No commentary is installed.</p>
  else if (view.status === 'error') {
    body = (
      <p className="commentary__error">
        Couldn&apos;t load the commentary.{' '}
        <button type="button" className="link-btn" onClick={view.retry}>
          Retry
        </button>
      </p>
    )
  } else if (view.status === 'loading' || view.status === 'none') body = <p className="muted">Loading…</p>
  else if (view.notes.length === 0) body = <p className="muted">No note on this verse.</p>
  else {
    body = view.notes.map((note, i) => (
      <article key={i} className="commentary__note">
        <h5 className="commentary__range">{spanLabel(note.range)}</h5>
        {noteParagraphs(note.text).map((runs, j) => (
          <p key={j}>
            {runs.map((run, k) => (
              <Run key={k} run={run} />
            ))}
          </p>
        ))}
      </article>
    ))
  }

  return (
    <div className="commentary">
      <div className="commentary__works" role="group" aria-label="Commentary to show">
        {COMMENTARIES.map(c => (
          <button
            key={c.id}
            type="button"
            className={`btn commentary__work${c.id === work ? ' commentary__work--on' : ''}`}
            aria-pressed={c.id === work}
            title={c.name}
            onClick={() => onWork(c.id)}
          >
            {c.short}
          </button>
        ))}
      </div>
      {children}
      {verse && <h4 className="commentary__title">Commentary · {verseLabel(verse)}</h4>}
      <div className="commentary__notes">{body}</div>
      <p className="commentary__credit muted">{info.credit}</p>
    </div>
  )
}
```

- [ ] **Step 6: Wire it into `ControlScreen.tsx`**

Imports: `import { CommentaryPanel } from './CommentaryPanel'` and `import { useCommentary } from './useCommentary'`.

After `const crossRefs = useCrossRefs(crossRefVerse)`: `const commentary = useCommentary(prefs.commentary, crossRefVerse)`.

After the Cross-references `</Section>` in the study column:

```tsx
          <Section title="Commentary" folded={folded.commentary} onFold={f => fold('commentary', f)}>
            <CommentaryPanel
              verse={crossRefVerse}
              work={prefs.commentary}
              onWork={work => updatePrefs({ commentary: work })}
              view={commentary}
            />
          </Section>
```

- [ ] **Step 7: Styles (`control.css`, after the `.crossrefs` rules)**

```css
.commentary {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 6px;
}

.commentary__works {
  display: flex;
  gap: 4px;
}

.commentary__work--on {
  background: var(--accent, var(--border));
  font-weight: 600;
}

.commentary__title {
  margin: 4px 0 0;
  font-size: 13px;
}

.commentary__notes {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  user-select: text;
}

.commentary__note p {
  margin: 0 0 8px;
  line-height: 1.45;
}

.commentary__range {
  margin: 8px 0 4px;
  font-size: 12px;
}

.commentary__credit {
  margin: 0;
  font-size: 11px;
}
```

(If `--accent` is not a variable in this stylesheet, use the colour the other pressed/selected buttons in `control.css` use.)

- [ ] **Step 8: Run the tests**

Run: `npm test -- tests/renderer/CommentaryPanel.test.tsx tests/renderer/CommentaryStudy.test.tsx`, then `npm test` and `npm run typecheck`. If an existing test lists the study column's sections or all panel names, add Commentary / `commentary` to its expectation.

- [ ] **Step 9: Commit**

```bash
git add src/renderer/src/control/useCommentary.ts src/renderer/src/control/CommentaryPanel.tsx src/shared/panels.ts src/main/userDb.ts src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/CommentaryPanel.test.tsx tests/renderer/CommentaryStudy.test.tsx
git commit -m "feat(commentary): Commentary section follows the clicked verse"
```

---

### Task 7: Links model

**Files:**
- Create: `src/shared/resourceLinks.ts`
- Test: `tests/shared/resourceLinks.test.ts` (new)

**Interfaces:**
- Produces: `ResourceLink { id: string; name: string; url: string; follows: boolean }`; `OpenLinkResult = { ok: true } | { ok: false; error: string }`; constants `MAX_LINKS` (20), `MAX_LINK_NAME` (40), `MAX_LINK_URL` (500), `DEFAULT_LINKS`, `LINK_CODES`, `SAMPLE_CHAPTER` (John 3); functions `isWebAddress(url: string): boolean`, `fillLink(link: Pick<ResourceLink, 'url' | 'follows'>, c: ChapterRef): string`, `unknownCodes(url: string): string[]`, `linkProblem(link: Pick<ResourceLink, 'name' | 'url'>): string | null`, `normalizeLinks(raw: unknown): ResourceLink[]`, `toChapterRef(raw: unknown): ChapterRef | null`, `newLinkId(): string`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/resourceLinks.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LINKS,
  fillLink,
  isWebAddress,
  linkProblem,
  MAX_LINKS,
  newLinkId,
  normalizeLinks,
  toChapterRef,
  unknownCodes,
  type ResourceLink,
} from '../../src/shared/resourceLinks'

const guzik = DEFAULT_LINKS.find(l => l.id === 'guzik')!
const chuck = DEFAULT_LINKS.find(l => l.id === 'chuck-smith')!
const at = (bookId: number, chapter: number) => ({ bookId, chapter })
const following = (url: string) => ({ url, follows: true })

describe('the ready-made links', () => {
  it('are Guzik and Chuck Smith, both following the passage', () => {
    expect(DEFAULT_LINKS.map(l => [l.name, l.follows])).toEqual([
      ['Guzik (Enduring Word)', true],
      ['Chuck Smith (Blue Letter Bible)', true],
    ])
  })

  it('open Enduring Word’s chapter pages', () => {
    expect(fillLink(guzik, at(43, 3))).toBe('https://enduringword.com/bible-commentary/john-3/')
    expect(fillLink(guzik, at(19, 23))).toBe('https://enduringword.com/bible-commentary/psalm-23/')
    expect(fillLink(guzik, at(46, 13))).toBe('https://enduringword.com/bible-commentary/1-corinthians-13/')
    expect(fillLink(guzik, at(22, 2))).toBe('https://enduringword.com/bible-commentary/song-of-solomon-2/')
    expect(fillLink(guzik, at(31, 1))).toBe('https://enduringword.com/bible-commentary/obadiah-1/')
  })

  it('open the Blue Letter Bible page that holds the chapter', () => {
    const page = (b: number, c: number) => fillLink(chuck, at(b, c)).replace('https://www.blueletterbible.org/Comm/smith_chuck/', '')
    expect(page(43, 3)).toBe('c2000_Jhn/Jhn_003.cfm')
    expect(page(43, 4)).toBe('c2000_Jhn/Jhn_003.cfm')
    expect(page(19, 23)).toBe('c2000_Psa/Psa_020.cfm')
    expect(page(1, 1)).toBe('c2000_Gen/Gen_001a.cfm')
    expect(page(49, 2)).toBe('c2000_Eph/Eph_002a.cfm')
    expect(page(2, 20)).toBe('c2000_Exd/Exd_019.cfm')
    expect(page(32, 2)).toBe('c2000_Oba/Oba_001.cfm')
    expect(page(37, 1)).toBe('c2000_Zep/Zep_001.cfm')
    expect(page(64, 1)).toBe('c2000_2Jo/2Jo_001.cfm')
    expect(page(40, 16)).toBe('c2000_Mat/Mat_016.cfm')
    expect(page(66, 22)).toBe('c2000_Rev/Rev_021.cfm')
  })
})

describe('fillLink', () => {
  it('fills each code for the chapter', () => {
    expect(fillLink(following('https://x.org/{book}/{chapter}.htm'), at(46, 13))).toBe('https://x.org/1-corinthians/13.htm')
    expect(fillLink(following('https://x.org/{chapter:3}'), at(43, 3))).toBe('https://x.org/003')
    expect(fillLink(following('https://x.org/?q={Book}+{chapter}'), at(46, 13))).toBe('https://x.org/?q=1%20Corinthians+13')
    expect(fillLink(following('https://x.org/{osis}.{chapter}'), at(46, 13))).toBe('https://x.org/1Cor.13')
  })

  it('leaves unknown codes as typed, and a fixed link alone', () => {
    expect(fillLink(following('https://x.org/{verse}/{book}'), at(43, 3))).toBe('https://x.org/{verse}/john')
    expect(fillLink({ url: ' https://x.org/{book} ', follows: false }, at(43, 3))).toBe('https://x.org/{book}')
  })
})

describe('checks', () => {
  it('accepts only http and https addresses with a host', () => {
    expect(isWebAddress('https://enduringword.com/')).toBe(true)
    expect(isWebAddress('HTTP://example.org')).toBe(true)
    for (const bad of ['javascript:alert(1)', 'file:///C:/x', 'ftp://x.org', 'https://', 'enduringword.com', '']) expect(isWebAddress(bad)).toBe(false)
  })

  it('names unknown codes', () => {
    expect(unknownCodes('https://x.org/{book}/{verse}/{chapter:3}/{Chapter}')).toEqual(['verse', 'Chapter'])
  })

  it('says what is wrong with a link', () => {
    expect(linkProblem({ name: 'Bible Hub', url: 'https://biblehub.com/' })).toBeNull()
    expect(linkProblem({ name: '  ', url: 'https://biblehub.com/' })).toBe('Give the link a name.')
    expect(linkProblem({ name: 'x'.repeat(41), url: 'https://biblehub.com/' })).toBe('A name can be up to 40 characters.')
    expect(linkProblem({ name: 'Hub', url: 'biblehub.com' })).toBe('The address must start with http:// or https://')
    expect(linkProblem({ name: 'Hub', url: `https://x.org/${'a'.repeat(500)}` })).toBe('An address can be up to 500 characters.')
  })
})

describe('normalizeLinks', () => {
  const good: ResourceLink = { id: 'hub', name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true }

  it('keeps good links, trimmed, and drops the rest', () => {
    expect(
      normalizeLinks([
        { ...good, name: ' Bible Hub ' },
        { ...good }, // the same id again
        { id: 'bad', name: 'Bad', url: 'javascript:alert(1)', follows: false },
        { id: 'x y', name: 'Spaces', url: 'https://x.org', follows: false },
        { id: 'nofollow', name: 'Plain', url: 'https://x.org' },
        'nonsense',
      ]),
    ).toEqual([good, { id: 'nofollow', name: 'Plain', url: 'https://x.org', follows: false }])
  })

  it('keeps at most 20, and reads anything else as no links', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ ...good, id: `l${i}` }))
    expect(normalizeLinks(many)).toHaveLength(MAX_LINKS)
    expect(normalizeLinks({ links: [] })).toEqual([])
  })
})

describe('toChapterRef and newLinkId', () => {
  it('reads a real chapter only', () => {
    expect(toChapterRef({ bookId: 43, chapter: 3 })).toEqual({ bookId: 43, chapter: 3 })
    for (const bad of [{ bookId: 43, chapter: 22 }, { bookId: 67, chapter: 1 }, { bookId: 43 }, null, 'John 3']) expect(toChapterRef(bad)).toBeNull()
  })

  it('makes different ids that normalizeLinks keeps', () => {
    const a = newLinkId()
    expect(a).not.toBe(newLinkId())
    expect(normalizeLinks([{ ...DEFAULT_LINKS[0], id: a }])[0].id).toBe(a)
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/shared/resourceLinks.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Write `src/shared/resourceLinks.ts`**

```ts
import { BOOKS } from './books'
import type { ChapterRef } from './chapters'

/** A saved link to an online resource. A link that follows the passage has codes filled in for the current chapter. */
export interface ResourceLink {
  id: string
  name: string
  url: string
  follows: boolean
}

export type OpenLinkResult = { ok: true } | { ok: false; error: string }

export const MAX_LINKS = 20
export const MAX_LINK_NAME = 40
export const MAX_LINK_URL = 500

/** The chapter a link is tried with in Settings. */
export const SAMPLE_CHAPTER: ChapterRef = { bookId: 43, chapter: 3 }

export const DEFAULT_LINKS: readonly ResourceLink[] = [
  { id: 'guzik', name: 'Guzik (Enduring Word)', url: 'https://enduringword.com/bible-commentary/{enduringword}/', follows: true },
  {
    id: 'chuck-smith',
    name: 'Chuck Smith (Blue Letter Bible)',
    url: 'https://www.blueletterbible.org/Comm/smith_chuck/c2000_{c2000}.cfm',
    follows: true,
  },
]

export const LINK_CODES = ['chapter', 'chapter:3', 'book', 'Book', 'osis', 'enduringword', 'c2000'] as const

const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-')

/** Enduring Word's chapter pages: john-3, 1-corinthians-13, and Psalms as psalm-23. */
const enduringWord = (c: ChapterRef) => `${c.bookId === 19 ? 'psalm' : slug(BOOKS[c.bookId - 1].name)}-${c.chapter}`

/**
 * Blue Letter Bible's Chuck Smith C2000 pages (checked against its index on 2026-12-18): each book's code and the chapters
 * its pages start at. A page covers chapters up to the next one listed; "a" marks the first page of a split chapter.
 * Jonah is on Obadiah's page, Haggai on Zephaniah's and 3 John on 2 John's.
 */
const C2000: Record<number, [code: string, starts: string]> = {
  1: ['Gen', '1a 2 4 6 8 10 13 15 19 21 24 27 29 32 37 39 42 47'],
  2: ['Exd', '1 6 11 13 16 19 21 23 26 30 33 35'],
  3: ['Lev', '1 11 16 21 25'],
  4: ['Num', '1 11 21 29'],
  5: ['Deu', '1 5 9 17 21 26 30'],
  6: ['Jos', '1 9 17'],
  7: ['Jdg', '1 8 15 17'],
  8: ['Rth', '1'],
  9: ['1Sa', '1 11 17 26'],
  10: ['2Sa', '1 8 17'],
  11: ['1Ki', '1 5 9 17'],
  12: ['2Ki', '1 5 9 17'],
  13: ['1Ch', '1 12 20'],
  14: ['2Ch', '1 10 14 19 28'],
  15: ['Ezr', '1'],
  16: ['Neh', '1 8'],
  17: ['Est', '1'],
  18: ['Job', '1 5 11 21 31 38'],
  19: ['Psa', '1 16 20 31 41 47 51 61 71 81 91 101 107 117 120 136'],
  20: ['Pro', '1 6 11 16 21 26'],
  21: ['Ecc', '1 7'],
  22: ['Sgs', '1'],
  23: ['Isa', '1 6 11 16 21 26 31 36 41 43 46 48 51 53 56 61 63'],
  24: ['Jer', '1 3 6 11 16 21 23 26 28 31 36 41 46 50'],
  25: ['Lam', '1'],
  26: ['Eze', '1 6 11 16 21 26 31 36 40'],
  27: ['Dan', '1 5 9 11'],
  28: ['Hsa', '1 5 10'],
  29: ['Joe', '1 3'],
  30: ['Amo', '1 6'],
  31: ['Oba', '1'],
  32: ['Oba', '1'],
  33: ['Mic', '1'],
  34: ['Nah', '1'],
  35: ['Hab', '1'],
  36: ['Zep', '1'],
  37: ['Zep', '1'],
  38: ['Zec', '1 6 11 13'],
  39: ['Mal', '1'],
  40: ['Mat', '1 5 6 7 8 10 12 13 14 16 17 18 20 23 25 27'],
  41: ['Mar', '1 2 4 6 8 10 12 13 14 15'],
  42: ['Luk', '1 2 3 5 7 9 11 12 14 16 18 19 20 22 23'],
  43: ['Jhn', '1 3 5 6 7 9 11 13 15 16 18 20'],
  44: ['Act', '1 3 5 7 9 10 12 14 16 17 18 20 22 24 26 28'],
  45: ['Rom', '1 3 5 7 8 9 11 13 15'],
  46: ['1Cr', '1 3 5 7 9 11 12 13 14 15'],
  47: ['2Cr', '1 3 5 6 7 9 11'],
  48: ['Gal', '1 3 4 5'],
  49: ['Eph', '1 2a 3 4 5'],
  50: ['Phl', '1 2 3'],
  51: ['Col', '1 2'],
  52: ['1Th', '1 4'],
  53: ['2Th', '1'],
  54: ['1Ti', '1 3 5'],
  55: ['2Ti', '1 3'],
  56: ['Tts', '1'],
  57: ['Phm', '1'],
  58: ['Hbr', '1 3 5 7 9 11 12'],
  59: ['Jam', '1 3'],
  60: ['1Pe', '1 3'],
  61: ['2Pe', '1'],
  62: ['1Jo', '1 2 4 5'],
  63: ['2Jo', '1'],
  64: ['2Jo', '1'],
  65: ['Jud', '1'],
  66: ['Rev', '1 2 4 7 10 13 16 17 19 21'],
}

function c2000(c: ChapterRef): string {
  const [code, starts] = C2000[c.bookId]
  const pages = starts.split(' ')
  const page = [...pages].reverse().find(p => parseInt(p, 10) <= c.chapter) ?? pages[0]
  return `${code}/${code}_${page.replace(/^\d+/, n => n.padStart(3, '0'))}`
}

export const isWebAddress = (url: string) => /^https?:\/\/[^\s/?#]+/i.test(url.trim())

/** The address a link opens for a chapter: a fixed link's address as typed, or a following link's with its codes filled in. */
export function fillLink(link: Pick<ResourceLink, 'url' | 'follows'>, c: ChapterRef): string {
  const url = link.url.trim()
  if (!link.follows) return url
  const book = BOOKS[c.bookId - 1]
  const values: Record<string, string> = {
    chapter: String(c.chapter),
    'chapter:3': String(c.chapter).padStart(3, '0'),
    book: slug(book.name),
    Book: encodeURIComponent(book.name),
    osis: book.osis,
    enduringword: enduringWord(c),
    c2000: c2000(c),
  }
  return url.replace(/\{([^{}]+)\}/g, (whole, code: string) => values[code] ?? whole)
}

/** Codes in an address this app does not fill in. */
export function unknownCodes(url: string): string[] {
  return [...url.matchAll(/\{([^{}]+)\}/g)].map(m => m[1]).filter(code => !(LINK_CODES as readonly string[]).includes(code))
}

/** Why a link cannot be saved, or null. */
export function linkProblem(link: Pick<ResourceLink, 'name' | 'url'>): string | null {
  const name = link.name.trim()
  const url = link.url.trim()
  if (name === '') return 'Give the link a name.'
  if (name.length > MAX_LINK_NAME) return `A name can be up to ${MAX_LINK_NAME} characters.`
  if (!isWebAddress(url)) return 'The address must start with http:// or https://'
  if (url.length > MAX_LINK_URL) return `An address can be up to ${MAX_LINK_URL} characters.`
  return null
}

const ID = /^[\w-]{1,64}$/

/** Saved links read back: good ones only (trimmed, ids unique), at most MAX_LINKS; anything but a list is no links. */
export function normalizeLinks(raw: unknown): ResourceLink[] {
  if (!Array.isArray(raw)) return []
  const out: ResourceLink[] = []
  const ids = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !ID.test(r.id) || ids.has(r.id)) continue
    if (typeof r.name !== 'string' || typeof r.url !== 'string') continue
    const link = { id: r.id, name: r.name.trim(), url: r.url.trim(), follows: r.follows === true }
    if (linkProblem(link)) continue
    ids.add(link.id)
    out.push(link)
    if (out.length === MAX_LINKS) break
  }
  return out
}

/** A chapter sent over IPC: a real book and one of its chapters, or null. */
export function toChapterRef(raw: unknown): ChapterRef | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, chapter } = raw as Record<string, unknown>
  if (typeof bookId !== 'number' || !Number.isInteger(bookId) || bookId < 1 || bookId > BOOKS.length) return null
  if (typeof chapter !== 'number' || !Number.isInteger(chapter) || chapter < 1 || chapter > BOOKS[bookId - 1].chapters) return null
  return { bookId, chapter }
}

let made = 0
/** An id for a new link. */
export function newLinkId(): string {
  made += 1
  return `link-${Date.now().toString(36)}-${made}`
}
```

- [ ] **Step 4: Run the tests**

Run: `npm test -- tests/shared/resourceLinks.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/shared/resourceLinks.ts tests/shared/resourceLinks.test.ts
git commit -m "feat(links): online resource links, their codes and the ready-made two"
```

---

### Task 8: Saving links and opening them

**Files:**
- Create: `src/main/openLink.ts`
- Modify: `src/main/userDb.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/userDbLinks.test.ts` (new), `tests/main/openLink.test.ts` (new)

**Interfaces:**
- Consumes (Task 7): `ResourceLink`, `OpenLinkResult`, `DEFAULT_LINKS`, `normalizeLinks`, `fillLink`, `isWebAddress`, `toChapterRef`, `SAMPLE_CHAPTER`.
- Produces: `UserDb.getLinks(): ResourceLink[]` (the ready-made links until a list is saved, even an empty one); `UserDb.setLinks(raw: unknown): ResourceLink[]` (saves and returns the cleaned list); `openLink(links, id: unknown, chapter: unknown, open: (url: string) => Promise<void>): Promise<OpenLinkResult>`; IPC `getLinks: 'links:get'`, `setLinks: 'links:set'`, `openLink: 'links:open'`; `ControlApi.getLinks(): Promise<ResourceLink[]>`, `ControlApi.setLinks(links: ResourceLink[]): Promise<ResourceLink[]>`, `ControlApi.openLink(id: string, chapter: ChapterRef): Promise<OpenLinkResult>`.

- [ ] **Step 1: Write the failing tests**

`tests/main/userDbLinks.test.ts`:

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'
import { DEFAULT_LINKS } from '../../src/shared/resourceLinks'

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

const HUB = { id: 'hub', name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true }

describe('UserDb links', () => {
  it('has the ready-made links until a list is saved', () => {
    expect(open(newPath()).getLinks()).toEqual(DEFAULT_LINKS)
  })

  it('keeps the saved list, even an empty one, across restarts', () => {
    const path = newPath()
    const db = open(path)
    expect(db.setLinks([HUB])).toEqual([HUB])
    db.close()
    opened.pop()
    expect(open(path).getLinks()).toEqual([HUB])
    open(path).setLinks([])
    expect(open(path).getLinks()).toEqual([])
  })

  it('cleans what it saves and reads', () => {
    const path = newPath()
    expect(open(path).setLinks([HUB, { id: 'bad', name: 'Bad', url: 'file:///C:/x', follows: false }])).toEqual([HUB])
    const raw = new Database(path)
    raw.prepare("UPDATE settings SET value = 'not json' WHERE key = 'links'").run()
    raw.close()
    expect(open(path).getLinks()).toEqual(DEFAULT_LINKS)
  })
})
```

`tests/main/openLink.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { openLink } from '../../src/main/openLink'
import { DEFAULT_LINKS, type ResourceLink } from '../../src/shared/resourceLinks'

const LINKS: ResourceLink[] = [...DEFAULT_LINKS, { id: 'church', name: 'Sermons', url: 'https://example.org/sermons', follows: false }]
const JOHN_3 = { bookId: 43, chapter: 3 }

describe('openLink', () => {
  it('opens a saved link, filled in for the chapter', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'guzik', JOHN_3, open)).toEqual({ ok: true })
    expect(open).toHaveBeenCalledWith('https://enduringword.com/bible-commentary/john-3/')
  })

  it('opens a fixed link without a chapter', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'church', null, open)).toEqual({ ok: true })
    expect(open).toHaveBeenCalledWith('https://example.org/sermons')
  })

  it('opens nothing for an unknown id, a following link without a chapter, or a bad address', async () => {
    const open = vi.fn(async () => {})
    expect(await openLink(LINKS, 'https://evil.example', JOHN_3, open)).toEqual({ ok: false, error: 'That link is no longer saved.' })
    expect(await openLink(LINKS, 'guzik', { bookId: 99, chapter: 1 }, open)).toEqual({ ok: false, error: 'No chapter to open.' })
    const bad: ResourceLink[] = [{ id: 'bad', name: 'Bad', url: '{book}', follows: true }]
    expect(await openLink(bad, 'bad', JOHN_3, open)).toEqual({ ok: false, error: 'The address must start with http:// or https://' })
    expect(open).not.toHaveBeenCalled()
  })

  it('reports a failure to open', async () => {
    const open = vi.fn(async () => {
      throw new Error('No browser')
    })
    expect(await openLink(LINKS, 'guzik', JOHN_3, open)).toEqual({ ok: false, error: 'Could not open the link.' })
  })
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/main/userDbLinks.test.ts tests/main/openLink.test.ts`
Expected: FAIL.

- [ ] **Step 3: `UserDb` (`src/main/userDb.ts`)**

Import `{ DEFAULT_LINKS, normalizeLinks, type ResourceLink } from '../shared/resourceLinks'`. After `setStudyPrefs`:

```ts
  /** The online resource links: the ready-made ones until a list has been saved (an empty list stays empty). */
  getLinks(): ResourceLink[] {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('links') as { value: string } | undefined
    const ready = () => DEFAULT_LINKS.map(l => ({ ...l }))
    if (!row) return ready()
    try {
      return normalizeLinks(JSON.parse(row.value))
    } catch {
      return ready()
    }
  }

  /** Saves the links, cleaned; returns what was saved. */
  setLinks(raw: unknown): ResourceLink[] {
    const links = normalizeLinks(raw)
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('links', JSON.stringify(links))
    return links
  }
```

- [ ] **Step 4: `src/main/openLink.ts`**

```ts
import { fillLink, isWebAddress, toChapterRef, type OpenLinkResult, type ResourceLink } from '../shared/resourceLinks'

/**
 * Opens a saved link in the web browser. The window names only the link's id and a chapter; the address comes from the
 * saved link, and only http(s) addresses are opened.
 */
export async function openLink(
  links: ResourceLink[],
  id: unknown,
  chapter: unknown,
  open: (url: string) => Promise<void>,
): Promise<OpenLinkResult> {
  const link = typeof id === 'string' ? links.find(l => l.id === id) : undefined
  if (!link) return { ok: false, error: 'That link is no longer saved.' }
  const at = toChapterRef(chapter)
  if (link.follows && !at) return { ok: false, error: 'No chapter to open.' }
  const url = at ? fillLink(link, at) : link.url.trim()
  if (!isWebAddress(url)) return { ok: false, error: 'The address must start with http:// or https://' }
  try {
    await open(url)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not open the link.' }
  }
}
```

- [ ] **Step 5: IPC, API, preload and the fake API**

- `src/shared/ipc.ts`: add `getLinks: 'links:get',`, `setLinks: 'links:set',`, `openLink: 'links:open',` (after `setStudyPrefs`).
- `src/shared/api.ts`: import `type { OpenLinkResult, ResourceLink } from './resourceLinks'` and `type { ChapterRef } from './chapters'` (if not imported); after `setStudyPrefs(…)`:

```ts
  /** The online resource links. */
  getLinks(): Promise<ResourceLink[]>
  /** Saves the links; returns them as saved (cleaned). */
  setLinks(links: ResourceLink[]): Promise<ResourceLink[]>
  /** Opens a saved link in the web browser, filled in for the chapter. */
  openLink(id: string, chapter: ChapterRef): Promise<OpenLinkResult>
```

- `src/preload/index.ts`: after `setStudyPrefs`:

```ts
    getLinks: () => ipcRenderer.invoke(IPC.getLinks),
    setLinks: links => ipcRenderer.invoke(IPC.setLinks, links),
    openLink: (id, chapter) => ipcRenderer.invoke(IPC.openLink, id, chapter),
```

- `src/main/ipc.ts` (LF): import `{ openLink } from './openLink'`; after the `IPC.setStudyPrefs` handler:

```ts
  ipcMain.handle(IPC.getLinks, () => ctx.user.getLinks())
  ipcMain.handle(IPC.setLinks, (_e, links: unknown) => ctx.user.setLinks(links))
  // The address is built here from the saved link; the window never names one.
  ipcMain.handle(IPC.openLink, (_e, id: unknown, chapter: unknown) => openLink(ctx.user.getLinks(), id, chapter, url => shell.openExternal(url)))
```

- `tests/helpers/fakeControlApi.ts`: import `{ DEFAULT_LINKS, normalizeLinks, type OpenLinkResult, type ResourceLink } from '../../src/shared/resourceLinks'`; after `setStudyPrefs`:

```ts
    getLinks: vi.fn(async (): Promise<ResourceLink[]> => DEFAULT_LINKS.map(l => ({ ...l }))),
    setLinks: vi.fn(async (links: ResourceLink[]) => normalizeLinks(links)),
    openLink: vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true })),
```

- [ ] **Step 6: Run the tests**

Run: `npm test -- tests/main/userDbLinks.test.ts tests/main/openLink.test.ts`, then `npm test` and `npm run typecheck`. Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/main/openLink.ts src/main/userDb.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/main/ipc.ts tests/helpers/fakeControlApi.ts tests/main/userDbLinks.test.ts tests/main/openLink.test.ts
git commit -m "feat(links): save the links in user.db and open them from the main process"
```

---

### Task 9: Online resources in Settings

**Files:**
- Create: `src/renderer/src/control/OnlineResources.tsx`, `src/renderer/src/control/useLinks.ts`
- Modify: `src/renderer/src/control/SettingsDialog.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/OnlineResources.test.tsx` (new), `tests/renderer/SettingsDialog.test.tsx`

**Interfaces:**
- Consumes (Tasks 7–8): `ResourceLink`, `OpenLinkResult`, `fillLink`, `isWebAddress`, `linkProblem`, `unknownCodes`, `newLinkId`, `MAX_LINKS`, `MAX_LINK_NAME`, `SAMPLE_CHAPTER`; `ControlApi.getLinks`, `setLinks`, `openLink`.
- Produces: `OnlineResources` props `{ links: ResourceLink[]; onLinks(links: ResourceLink[]): void; onTry(id: string): Promise<OpenLinkResult> }`; `useLinks(): { links: ResourceLink[]; save(links: ResourceLink[]): void }`; `SettingsDialog` gains props `links`, `onLinks`, `onTryLink(id: string): Promise<OpenLinkResult>`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/OnlineResources.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnlineResources } from '../../src/renderer/src/control/OnlineResources'
import { DEFAULT_LINKS, type OpenLinkResult, type ResourceLink } from '../../src/shared/resourceLinks'

let root: Root
let host: HTMLDivElement
const onLinks = vi.fn()
const onTry = vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true }))

function render(links: ResourceLink[] = DEFAULT_LINKS.map(l => ({ ...l }))) {
  act(() => root.render(<OnlineResources links={links} onLinks={onLinks} onTry={onTry} />))
}
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)
const click = (el: Element | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const form = () => host.querySelector('form')!
const input = (label: string) => [...form().querySelectorAll('label')].find(l => l.textContent?.trim().startsWith(label))!.querySelector('input')!
function type(el: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const lastLinks = () => onLinks.mock.calls.at(-1)![0] as ResourceLink[]

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onLinks.mockClear()
  onTry.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('OnlineResources', () => {
  it('lists the links with Try it, Edit and Remove', () => {
    render()
    expect([...host.querySelectorAll('.links__name')].map(n => n.textContent)).toEqual(['Guzik (Enduring Word)', 'Chuck Smith (Blue Letter Bible)'])
    click(button('Remove Guzik (Enduring Word)'))
    expect(lastLinks().map(l => l.id)).toEqual(['chuck-smith'])
  })

  it('tries a saved link and says when it could not open', async () => {
    onTry.mockResolvedValueOnce({ ok: false, error: 'No browser' })
    render()
    await act(async () => void button('Try it')!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(onTry).toHaveBeenCalledWith('guzik')
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not open the link: No browser')
  })

  it('adds a link that follows the passage, showing what it opens', () => {
    render()
    click(button('Add link'))
    type(input('Name'), 'Bible Hub')
    type(input('Web address'), 'https://biblehub.com/{book}/{chapter}.htm')
    click(input('Follows the passage'))
    expect(form().textContent).toContain('John 3 opens: https://biblehub.com/john/3.htm')
    click(button('Save'))
    expect(lastLinks().at(-1)).toMatchObject({ name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true })
    expect(lastLinks()).toHaveLength(3)
  })

  it('warns about unknown codes and refuses an address that is not http(s)', () => {
    render()
    click(button('Add link'))
    type(input('Name'), 'Mine')
    click(input('Follows the passage'))
    type(input('Web address'), 'biblehub.com/{verse}')
    expect(form().textContent).toContain('Not a code this app knows: {verse}')
    click(button('Save'))
    expect(form().querySelector('[role="alert"]')!.textContent).toBe('The address must start with http:// or https://')
    expect(onLinks).not.toHaveBeenCalled()
  })

  it('edits a link in place', () => {
    render()
    click(host.querySelectorAll('.links__item')[1].querySelector('button:nth-of-type(2)')!)
    type(input('Name'), 'Chuck Smith')
    click(button('Save'))
    expect(lastLinks().map(l => l.name)).toEqual(['Guzik (Enduring Word)', 'Chuck Smith'])
  })

  it('stops adding at 20 links', () => {
    render(Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, name: `Link ${i}`, url: 'https://x.org', follows: false })))
    expect(button('Add link')!.disabled).toBe(true)
    expect(host.textContent).toContain('You can keep up to 20 links.')
  })
})
```

In `tests/renderer/SettingsDialog.test.tsx`, pass the new props in `render` (`links={[]} onLinks={vi.fn()} onTryLink={vi.fn(async () => ({ ok: true as const }))}`) and add:

```tsx
  it('has the Online resources part', () => {
    render()
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toContain('Online resources')
  })
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/renderer/OnlineResources.test.tsx tests/renderer/SettingsDialog.test.tsx`
Expected: FAIL.

- [ ] **Step 3: `src/renderer/src/control/OnlineResources.tsx`**

```tsx
import { useState } from 'react'
import {
  fillLink,
  isWebAddress,
  linkProblem,
  MAX_LINK_NAME,
  MAX_LINKS,
  newLinkId,
  SAMPLE_CHAPTER,
  unknownCodes,
  type OpenLinkResult,
  type ResourceLink,
} from '../../../shared/resourceLinks'

interface Props {
  links: ResourceLink[]
  onLinks(links: ResourceLink[]): void
  /** Opens a saved link for John 3. */
  onTry(id: string): Promise<OpenLinkResult>
}

const SAMPLE = 'John 3'
const CODES_HELP = 'Codes: {book} john · {Book} John · {osis} John · {chapter} 3 · {chapter:3} 003'

/** Settings' list of online resource links, with an editor for one link at a time. */
export function OnlineResources({ links, onLinks, onTry }: Props) {
  // A link's id, 'new', or null when nothing is being edited.
  const [editing, setEditing] = useState<string | null>(null)
  const [failed, setFailed] = useState<{ id: string; error: string } | null>(null)

  const save = (link: ResourceLink) => {
    onLinks(editing === 'new' ? [...links, link] : links.map(l => (l.id === link.id ? link : l)))
    setEditing(null)
  }
  const tryLink = (id: string) => {
    setFailed(null)
    void onTry(id).then(r => {
      if (!r.ok) setFailed({ id, error: r.error })
    })
  }

  return (
    <div className="links">
      <h3>Online resources</h3>
      <p className="muted">
        Buttons in the Commentary section. A link that follows the passage opens the chapter you are reading.
      </p>
      <ul className="links__list">
        {links.map(l =>
          editing === l.id ? (
            <li key={l.id}>
              <LinkEditor start={l} onSave={save} onCancel={() => setEditing(null)} />
            </li>
          ) : (
            <li key={l.id} className="links__item">
              <span className="links__name">{l.name}</span>
              <span className="links__url muted">{l.url}</span>
              <span className="links__kind muted">{l.follows ? 'Follows the passage' : 'Always the same page'}</span>
              <span className="links__actions">
                <button type="button" className="btn" title={`Open it for ${SAMPLE}`} onClick={() => tryLink(l.id)}>
                  Try it
                </button>
                <button type="button" className="btn" disabled={editing !== null} onClick={() => setEditing(l.id)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={editing !== null}
                  aria-label={`Remove ${l.name}`}
                  onClick={() => onLinks(links.filter(x => x.id !== l.id))}
                >
                  Remove
                </button>
              </span>
              {failed?.id === l.id && (
                <p className="links__error" role="alert">
                  Could not open the link: {failed.error}
                </p>
              )}
            </li>
          ),
        )}
      </ul>
      {editing === 'new' && <LinkEditor start={null} onSave={save} onCancel={() => setEditing(null)} />}
      <button type="button" className="btn" disabled={editing !== null || links.length >= MAX_LINKS} onClick={() => setEditing('new')}>
        Add link
      </button>
      {links.length >= MAX_LINKS && <p className="muted">You can keep up to {MAX_LINKS} links.</p>}
    </div>
  )
}

function LinkEditor({ start, onSave, onCancel }: { start: ResourceLink | null; onSave(link: ResourceLink): void; onCancel(): void }) {
  const [name, setName] = useState(start?.name ?? '')
  const [url, setUrl] = useState(start?.url ?? '')
  const [follows, setFollows] = useState(start?.follows ?? false)
  const [problem, setProblem] = useState<string | null>(null)
  const unknown = follows ? unknownCodes(url) : []
  const opens = isWebAddress(url) ? fillLink({ url, follows }, SAMPLE_CHAPTER) : null

  const submit = () => {
    const link = { id: start?.id ?? newLinkId(), name: name.trim(), url: url.trim(), follows }
    const p = linkProblem(link)
    if (p) setProblem(p)
    else onSave(link)
  }

  return (
    <form
      className="links__editor"
      aria-label={start ? `Edit ${start.name}` : 'New link'}
      onSubmit={e => {
        e.preventDefault()
        submit()
      }}
    >
      <label>
        Name <input value={name} maxLength={MAX_LINK_NAME} onChange={e => setName(e.target.value)} />
      </label>
      <label>
        Web address <input value={url} placeholder="https://" onChange={e => setUrl(e.target.value)} />
      </label>
      <label className="settings__check">
        <input type="checkbox" checked={follows} onChange={e => setFollows(e.target.checked)} /> Follows the passage
      </label>
      {follows && <p className="muted links__codes">{CODES_HELP}</p>}
      {unknown.length > 0 && <p className="links__warning">Not a code this app knows: {unknown.map(c => `{${c}}`).join(', ')}</p>}
      {opens && (
        <p className="muted links__preview">
          {follows ? `${SAMPLE} opens: ` : 'Opens: '}
          {opens}
        </p>
      )}
      {problem && (
        <p className="links__error" role="alert">
          {problem}
        </p>
      )}
      <div className="links__editor-actions">
        <button type="submit" className="btn">
          Save
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
```

- [ ] **Step 4: `src/renderer/src/control/useLinks.ts`**

```ts
import { useCallback, useEffect, useState } from 'react'
import type { ResourceLink } from '../../../shared/resourceLinks'

/** The saved online resource links. save() shows the new list at once and keeps what the main process saved. */
export function useLinks(): { links: ResourceLink[]; save(links: ResourceLink[]): void } {
  const [links, setLinks] = useState<ResourceLink[]>([])

  useEffect(() => {
    let live = true
    void window.bible.control.getLinks().then(l => live && setLinks(l))
    return () => {
      live = false
    }
  }, [])

  const save = useCallback((next: ResourceLink[]) => {
    setLinks(next)
    void window.bible.control.setLinks(next).then(setLinks)
  }, [])

  return { links, save }
}
```

- [ ] **Step 5: Settings and the study window**

`SettingsDialog.tsx`: import `{ OnlineResources }` and `type { OpenLinkResult, ResourceLink } from '../../../shared/resourceLinks'`; add to `Props`:

```ts
  links: ResourceLink[]
  onLinks(links: ResourceLink[]): void
  onTryLink(id: string): Promise<OpenLinkResult>
```

destructure them, and after the Lessons `<label>` (before `settings__actions`):

```tsx
        <OnlineResources links={links} onLinks={onLinks} onTry={onTryLink} />
```

`ControlScreen.tsx`: import `{ useLinks } from './useLinks'` and `{ SAMPLE_CHAPTER } from '../../../shared/resourceLinks'`; near the other hooks: `const { links, save: saveLinks } = useLinks()`; in `<SettingsDialog …>` add:

```tsx
          links={links}
          onLinks={saveLinks}
          onTryLink={id => api().openLink(id, SAMPLE_CHAPTER)}
```

- [ ] **Step 6: Styles (`control.css`)**

```css
.links__list {
  list-style: none;
  margin: 0 0 8px;
  padding: 0;
}

.links__item {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--border);
}

.links__name {
  font-weight: 600;
}

.links__url,
.links__kind {
  grid-column: 1;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.links__actions {
  grid-column: 2;
  grid-row: 1 / span 3;
  display: flex;
  gap: 4px;
  align-items: start;
}

.links__editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 6px 0 10px;
}

.links__editor input:not([type='checkbox']) {
  width: 100%;
}

.links__editor-actions {
  display: flex;
  gap: 6px;
}

.links__codes,
.links__preview {
  margin: 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.links__warning,
.links__error {
  margin: 0;
  font-size: 12px;
  color: var(--danger, #b00020);
}
```

- [ ] **Step 7: Run the tests**

Run: `npm test -- tests/renderer/OnlineResources.test.tsx tests/renderer/SettingsDialog.test.tsx`, then `npm test` and `npm run typecheck`. (Any other test that renders `SettingsDialog` directly needs the three new props.)

- [ ] **Step 8: Commit**

```bash
git add src/renderer/src/control/OnlineResources.tsx src/renderer/src/control/useLinks.ts src/renderer/src/control/SettingsDialog.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/OnlineResources.test.tsx tests/renderer/SettingsDialog.test.tsx
git commit -m "feat(links): Online resources in Settings: add, edit, remove and try links"
```

---

### Task 10: The links in the Commentary section

**Files:**
- Modify: `src/renderer/src/control/CommentaryPanel.tsx` is unchanged (its `children` slot is used); create `src/renderer/src/control/LinkButtons.tsx`; modify `src/renderer/src/control/ControlScreen.tsx`, `control.css`
- Test: `tests/renderer/LinkButtons.test.tsx` (new), `tests/renderer/CommentaryStudy.test.tsx`

**Interfaces:**
- Consumes (Tasks 6, 8, 9): `CommentaryPanel`'s `children`; `useLinks()`'s `links`; `ControlApi.openLink`; `crossRefVerse`; `reading.chapter` (a `ChapterRef`).
- Produces: `LinkButtons` props `{ links: ResourceLink[]; chapter: ChapterRef | null; onOpen(id: string): Promise<OpenLinkResult> }`. Each button's text is `<name> ↗`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/LinkButtons.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinkButtons } from '../../src/renderer/src/control/LinkButtons'
import type { OpenLinkResult, ResourceLink } from '../../src/shared/resourceLinks'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true }))
const LINKS: ResourceLink[] = [
  { id: 'guzik', name: 'Guzik', url: 'https://enduringword.com/bible-commentary/{enduringword}/', follows: true },
  { id: 'church', name: 'Sermons', url: 'https://example.org/', follows: false },
]
const buttons = () => [...host.querySelectorAll('button')]

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onOpen.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('LinkButtons', () => {
  it('has a button per link that opens it', async () => {
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 3 }} onOpen={onOpen} />))
    expect(buttons().map(b => b.textContent)).toEqual(['Guzik ↗', 'Sermons ↗'])
    expect(buttons()[0].title).toBe('Guzik: John 3')
    await act(async () => buttons()[0].click())
    expect(onOpen).toHaveBeenCalledWith('guzik')
  })

  it('disables following links when there is no chapter', () => {
    act(() => root.render(<LinkButtons links={LINKS} chapter={null} onOpen={onOpen} />))
    expect(buttons().map(b => b.disabled)).toEqual([true, false])
  })

  it('says when a link could not be opened', async () => {
    onOpen.mockResolvedValueOnce({ ok: false, error: 'No browser' })
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 3 }} onOpen={onOpen} />))
    await act(async () => buttons()[1].click())
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not open the link.')
  })

  it('shows nothing without links', () => {
    act(() => root.render(<LinkButtons links={[]} chapter={null} onOpen={onOpen} />))
    expect(host.innerHTML).toBe('')
  })
})
```

Add to `tests/renderer/CommentaryStudy.test.tsx`:

```tsx
  it('opens a link for the chapter of the clicked verse', async () => {
    const api = await openStudyWindow({ getCommentary: vi.fn(notesFor) })
    await show('John 3')
    await click(verseNumber('43.3.16'))
    await click(button('Guzik (Enduring Word) ↗'))
    expect(api.openLink).toHaveBeenCalledWith('guzik', { bookId: 43, chapter: 3 })
  })
```

- [ ] **Step 2: Run them and see them fail**

Run: `npm test -- tests/renderer/LinkButtons.test.tsx tests/renderer/CommentaryStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: `src/renderer/src/control/LinkButtons.tsx`**

```tsx
import { useState } from 'react'
import type { ChapterRef } from '../../../shared/chapters'
import { BOOKS } from '../../../shared/books'
import type { OpenLinkResult, ResourceLink } from '../../../shared/resourceLinks'

interface Props {
  links: ResourceLink[]
  /** The chapter a following link opens; null disables them. */
  chapter: ChapterRef | null
  onOpen(id: string): Promise<OpenLinkResult>
}

/** The online resources as buttons; each opens in the web browser. */
export function LinkButtons({ links, chapter, onOpen }: Props) {
  const [failed, setFailed] = useState(false)
  if (links.length === 0) return null
  const where = chapter ? `${BOOKS[chapter.bookId - 1].name} ${chapter.chapter}` : null
  const open = (id: string) => {
    setFailed(false)
    void onOpen(id).then(r => setFailed(!r.ok))
  }
  return (
    <div className="commentary__links">
      {links.map(l => (
        <button
          key={l.id}
          type="button"
          className="btn commentary__link"
          disabled={l.follows && !chapter}
          title={l.follows && where ? `${l.name}: ${where}` : l.name}
          onClick={() => open(l.id)}
        >
          {l.name} ↗
        </button>
      ))}
      {failed && (
        <p className="commentary__error" role="alert">
          Could not open the link.
        </p>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Wire it into `ControlScreen.tsx`**

Import `{ LinkButtons } from './LinkButtons'`. Before the `return`, add:

```ts
  // Links follow the chapter of the verse the Commentary section shows, or else the chapter being read.
  const linkChapter = crossRefVerse ? { bookId: crossRefVerse.bookId, chapter: crossRefVerse.chapter } : reading.chapter
```

and give the `<CommentaryPanel …>` a child:

```tsx
            <CommentaryPanel …>
              <LinkButtons links={links} chapter={linkChapter} onOpen={id => api().openLink(id, linkChapter)} />
            </CommentaryPanel>
```

(keep its four props as they are; it now has a closing tag).

- [ ] **Step 5: Styles (`control.css`)**

```css
.commentary__links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.commentary__link {
  font-size: 12px;
}

.commentary__error {
  flex-basis: 100%;
  margin: 0;
  font-size: 12px;
  color: var(--danger, #b00020);
}
```

- [ ] **Step 6: Run the tests**

Run: `npm test -- tests/renderer/LinkButtons.test.tsx tests/renderer/CommentaryStudy.test.tsx`, then `npm test` and `npm run typecheck`.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/LinkButtons.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/LinkButtons.test.tsx tests/renderer/CommentaryStudy.test.tsx
git commit -m "feat(links): online resources as buttons in the Commentary section"
```

---

### Task 11: Help and README

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`
- Test: `tests/renderer/HelpPanel.test.tsx`

- [ ] **Step 1: Write the failing test**

Add to `tests/renderer/HelpPanel.test.tsx`, in the style of its other tests (they render the panel to a string `out` and check `toContain`):

```tsx
  it('explains the Commentary section, online resources and resizable columns', () => {
    const out = render()
    for (const text of [
      '<h3>Commentary</h3>',
      'Jamieson, Fausset and Brown',
      'Matthew Henry',
      '<strong>Online resources</strong>',
      'Drag the edge',
      'COMMENTARY-SOURCES.txt',
    ]) {
      expect(out).toContain(text)
    }
  })
```

(Use the file's own render helper name in place of `render()` if it differs.)

- [ ] **Step 2: Run it and see it fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Help text (`HelpPanel.tsx`)**

In "The window", replace the paragraph's last sentence `<strong>Dark</strong> and <strong>Light</strong> change the look of this window only.` with:

```tsx
          <strong>Dark</strong> and <strong>Light</strong> change the look of this window only. Drag the edge between a side column
          and the text to make the column wider or narrower (or click the edge and use ← →); double-click it for the standard
          width. The widths are remembered.
```

After the Cross-references topic's last `<p className="muted">…</p>`, add:

```tsx
        <h3>Commentary</h3>
        <p>
          The <strong>Commentary</strong> section shows the notes on the verse whose number you last clicked (the same verse as
          Cross-references). Choose <strong>JFB</strong> (Jamieson, Fausset and Brown: short notes on most verses) or{' '}
          <strong>Matthew Henry</strong> (his Concise Commentary: one note on a group of verses). Each note says which verses
          it covers. The commentary is for you; it never goes to the display.
        </p>
        <p>
          The buttons above the notes are your <strong>Online resources</strong>, such as Guzik (Enduring Word) and Chuck Smith
          (Blue Letter Bible). They open in your web browser at the chapter you are studying, so they need the internet. Add
          your own in <strong>Settings</strong>.
        </p>
        <p className="muted">
          Both commentaries are in the public domain; see COMMENTARY-SOURCES.txt beside the program.
        </p>
```

In the Settings topic's `<ul>`, add a last item:

```tsx
          <li>
            <strong>Online resources</strong>: the links in the Commentary section. <strong>Add link</strong> asks for a name and
            a web address. Tick <strong>Follows the passage</strong> and put codes in the address for the chapter you are
            reading: <code>{'{book}'}</code> (john), <code>{'{Book}'}</code> (John), <code>{'{osis}'}</code> (John),{' '}
            <code>{'{chapter}'}</code> (3) or <code>{'{chapter:3}'}</code> (003). <strong>Try it</strong> opens a link for John 3.
          </li>
```

- [ ] **Step 4: README**

In `README.md`, under `### Studying`, after the Cross-references line add:

```markdown
- **Commentary**: Jamieson, Fausset and Brown or Matthew Henry's Concise Commentary on the verse you last clicked, both public domain (see `COMMENTARY-SOURCES.txt`). Buttons above the notes open your online resources (Guzik and Chuck Smith to start with) at that chapter in your web browser; add your own in Settings, with codes such as `{book}` and `{chapter}` for links that follow the passage.
- Drag the edge beside **Find** or **Study** to widen or narrow it (← → when the edge has focus; double-click for the standard width).
```

and change the Settings line's ending `…and whether the audio goes on to the next chapter.` to `…whether the audio goes on to the next chapter, and your online resources.`

- [ ] **Step 5: Run the tests and commit**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`, then `npm test`.

```bash
git add src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/HelpPanel.test.tsx
git commit -m "docs(help): the Commentary section, online resources and resizable columns"
```

---

### Task 12: End-to-end check

**Files:**
- Create: `e2e/commentary.spec.ts`
- Modify: `e2e/support/standIns.ts`

**Interfaces:**
- Consumes: everything above; the real `resources/bible.db` with the commentary (Task 4).
- Produces: `stubOpenExternal(app)` and `openedUrls(app)` in `e2e/support/standIns.ts`; `E2eState.external?: string[]`.

- [ ] **Step 1: The stand-in for the web browser (`e2e/support/standIns.ts`)**

Add `external?: string[]` to `interface E2eState` (with the comment `/** Addresses shell.openExternal was asked to open. */`), add a line to the file's header comment (` * - shell.openExternal is replaced so no browser starts; the addresses are recorded.`), and at the end:

```ts
/** Replaces shell.openExternal so no browser starts; records the addresses in globalThis.e2e.external. */
export async function stubOpenExternal(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as WithE2e
    g.e2e ??= { dialogs: [], opened: [] }
    g.e2e.external = []
    shell.openExternal = async (url: string) => {
      g.e2e.external!.push(url)
    }
  })
}

/** The addresses the app asked to open since the last stubOpenExternal. */
export function openedUrls(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as WithE2e).e2e.external ?? [])
}
```

- [ ] **Step 2: Write `e2e/commentary.spec.ts`**

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { ControlApi } from '../src/shared/api'
import * as standIns from './support/standIns'

/*
 * The commentary, online resources and resizable columns, driving the real app built by `npm run e2e`.
 * Needs resources/bible.db with the commentary (npm run import-commentaries). Each run uses a fresh user-data folder,
 * and shell.openExternal is replaced, so no browser starts.
 */

const ROOT = resolve(__dirname, '..')
type WithBible = Window & { bible: { control: ControlApi } }

let app: ElectronApplication
let page: Page
let work: string

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await standIns.stubOpenExternal(app)
}

const verseBox = () => page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
const commentary = () => page.locator('section[aria-label="Commentary"]')
const edge = (name: 'Find' | 'Study') => page.getByRole('separator', { name: `${name} column width` })
const studyPrefs = () => page.evaluate(() => (window as WithBible).bible.control.getStudyPrefs())

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the commentary follows the verse number clicked', async () => {
  await verseBox().fill('jn 3')
  await verseBox().press('Enter')
  await page.locator('.reading [data-number="43.3.16"]').click()
  await expect(commentary().getByRole('heading', { name: 'Commentary · John 3:16' })).toBeVisible()
  await expect(commentary().getByRole('heading', { name: 'John 3:14-16' })).toBeVisible()
  await expect(commentary()).toContainText('Moses')
  await commentary().getByRole('button', { name: 'Matthew Henry' }).click()
  await expect(commentary().getByRole('heading', { name: 'John 3:1-21' })).toBeVisible()
  await expect(commentary()).toContainText('Nicodemus')
  expect((await studyPrefs()).commentary).toBe('mhc')
})

test('a ready-made link opens the chapter in the web browser', async () => {
  await commentary().getByRole('button', { name: 'Guzik (Enduring Word) ↗' }).click()
  await expect.poll(() => standIns.openedUrls(app)).toEqual(['https://enduringword.com/bible-commentary/john-3/'])
  await commentary().getByRole('button', { name: 'Chuck Smith (Blue Letter Bible) ↗' }).click()
  await expect
    .poll(() => standIns.openedUrls(app))
    .toContain('https://www.blueletterbible.org/Comm/smith_chuck/c2000_Jhn/Jhn_003.cfm')
})

test('a link added in Settings opens the passage', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('button', { name: 'Add link' }).click()
  const form = settings.getByRole('form', { name: 'New link' })
  await form.getByLabel('Name').fill('Bible Hub')
  await form.getByLabel('Web address').fill('https://biblehub.com/{book}/{chapter}.htm')
  await form.getByLabel('Follows the passage').check()
  await expect(form).toContainText('John 3 opens: https://biblehub.com/john/3.htm')
  await form.getByRole('button', { name: 'Save' }).click()
  await settings.getByRole('button', { name: 'Close', exact: true }).click()
  await commentary().getByRole('button', { name: 'Bible Hub ↗' }).click()
  await expect.poll(() => standIns.openedUrls(app)).toContain('https://biblehub.com/john/3.htm')
})

test('the side columns can be widened and keep their widths', async () => {
  const study = edge('Study')
  await study.focus()
  await study.press('ArrowLeft')
  await study.press('ArrowLeft')
  await expect(study).toHaveAttribute('aria-valuenow', '352')

  const find = edge('Find')
  const box = (await find.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 60, y, { steps: 6 })
  await page.mouse.up()
  await expect(find).toHaveAttribute('aria-valuenow', '350')
  expect((await studyPrefs()).columns).toEqual({ find: 350, study: 352 })

  await app.close()
  await launch()
  await expect(edge('Find')).toHaveAttribute('aria-valuenow', '350')
  await expect(edge('Study')).toHaveAttribute('aria-valuenow', '352')
  await edge('Find').dblclick()
  await expect(edge('Find')).toHaveAttribute('aria-valuenow', '290')
})
```

- [ ] **Step 3: Run it**

Make sure no video recording or other e2e run is going on (they open windows). Run: `npm run build && npx playwright test e2e/commentary.spec.ts`
Expected: 4 passed. Then run `npm run e2e`: `commentary.spec.ts` and `lessons.spec.ts` pass; `videos.spec.ts` may fail only on "expected 16 help videos, found 15" (video 12 is not built yet on this branch — known and environmental); report any other failure.

If the window is too narrow for 350 + 352 (the edges stop short), report the window width you saw instead of changing the numbers.

- [ ] **Step 4: Commit**

```bash
git add e2e/commentary.spec.ts e2e/support/standIns.ts
git commit -m "test(e2e): commentary, online resources and resizable columns"
```

---

### Task 13: Verification (no commit)

- [ ] **Step 1:** `npm test` — all pass. `npm run typecheck` — clean. `npm run check-commentary` — "The commentary is good." `npm run check-crossrefs` — still good.
- [ ] **Step 2:** `npm run e2e` — as in Task 12 Step 3.
- [ ] **Step 3:** Packaged build: `npm run build && npx electron-builder --win --dir`. Check that `release/win-unpacked/resources/COMMENTARY-SOURCES.txt` exists and that the packaged app shows a note, with this throwaway script (not committed):

```bash
cat > out/packaged-commentary.cjs <<'EOF'
const { _electron } = require('@playwright/test')
const { mkdtempSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
;(async () => {
  const app = await _electron.launch({ executablePath: 'release/win-unpacked/BibleDisplay.exe', args: [`--user-data-dir=${mkdtempSync(join(tmpdir(), 'bd-pack-'))}`] })
  const page = await app.firstWindow()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').press('Enter')
  await page.locator('.reading [data-number="43.3.16"]').click()
  await page.locator('section[aria-label="Commentary"] h5').first().waitFor()
  console.log('note:', await page.locator('section[aria-label="Commentary"] h5').first().textContent())
  await app.close()
})().catch(e => { console.error(e); process.exit(1) })
EOF
node out/packaged-commentary.cjs
```

Expected: `note: John 3:14-16`.
- [ ] **Step 4:** Report the size of `resources/bible.db` (before: 35,581,952 bytes) and of the installer folder, and any warnings.
```
