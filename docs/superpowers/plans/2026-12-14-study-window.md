# Study Window Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the control window into a one-monitor study window, with a large reading pane between folding Find and Study columns, where the second-monitor display opens and changes only when the user asks.

**Architecture:** Reading (the open chapter), Selection (the chosen passages) and Presenting (a snapshot on the display) each get their own hook, and `ControlScreen` becomes the layout that connects them. `usePresenting` is the only code that may call `present`, which is what keeps private reading private. Search, the parser, lists, Strong's, Export and the display window's own drawing code are reused.

**Tech Stack:** Electron 44, electron-vite 5, React 19, TypeScript, better-sqlite3, Vitest 5 with jsdom.

**Spec:** `docs/superpowers/specs/2026-12-14-study-window-design.md`

**Provenance:** The code here was prototyped outside the repo on 2026-12-14. This plan was then followed literally in a fresh clone: each task's tests failed first, and the full suite and type check passed after it. The finished draft was also run in Electron with its windows hidden: layout, Light and Dark, word lookup, highlighting with real mouse events, Page Down, Present and Stop were checked there. Not yet checked: a packaged build, a real second monitor, unplugging it, and existing saved settings. Task 10 covers those.

## Global Constraints

- Branch: `feature/study-window`. Leave the untracked `.idea/` and `commands.txt` alone; add files by name, never `git add .`.
- No new dependencies, and no database table changes. New settings go in the existing `settings` table.
- Do not change search, the reference parser, the Export window, or the look of the display (`DisplayScreen`, `VerseView`, `DisplayLayout`).
- With Follow off, nothing the user does with chapters, search, Browse, lists, the selection or Strong's may change the display.
- Body text, red letters and verse numbers need a contrast of at least 4.5:1 against the page, every highlight tint and the selection tint, in both looks.
- Reading defaults: Georgia, 18 px, verse numbers on, separate lines. Light look and Chapter view. Both columns open; Browse, Search and Strong's open; Lists closed.
- Present and Follow are never remembered. Presenting always starts unblanked with Follow off.
- Style: no semicolons, single quotes, two spaces, lines up to about 130 characters.
- Run tests with `npm test`, or some files with `npm test -- <paths>`. Plain `npx vitest` uses the wrong Node and fails. Type check with `npm run typecheck`.
- `diff` blocks are exact. Save one to a temporary file outside the repo and apply it with `git apply <file>` from Git Bash or PowerShell. Do not use WSL's Git: it has different line-ending settings, shows every file as changed, and rejects the diffs.
- Do not run `npm run dist`: it bumps the version. Releases are the user's call.
- End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

New files:

| File | Responsibility |
|---|---|
| `src/shared/chapters.ts` | Next and previous chapter across books; a chapter as a reference |
| `src/shared/studyPrefs.ts` | Saved study window choices, their defaults, and repair of bad values |
| `src/shared/theme.ts` | Light and Dark colors; how strong a highlight tint may be |
| `src/shared/presenting.ts` | What a send contains, and whether it would change the display |
| `src/main/displayWindow.ts` | Opens and closes the display window; knows who closed it |
| `control/useReading.ts` | The open chapter, its verses, and where to scroll |
| `control/useSelection.ts` | The chosen passages and their verses |
| `control/useStudyPrefs.ts` | Loads and saves the choices and the folded state |
| `control/usePresenting.ts` | Presenting, Follow, Blank and the snapshot on the display |
| `control/ReadingView.tsx`, `reading.css` | Draws verses in the theme's colors |
| `control/ReadingPane.tsx` | Header, passage row, text, clicks, dragging, menu |
| `control/Section.tsx` | One folding section |
| `control/PresentBar.tsx` | The controls shown while presenting |
| `control/TextStyleDialog.tsx`, `ReadingTextPanel.tsx`, `SizeField.tsx` | The Text style window |
| `tests/helpers/fakeControlApi.ts`, `renderHook.tsx`, `studyWindow.tsx` | A fake API, and helpers to run hooks and the whole window |

`control/` is `src/renderer/src/control/`. `SelectedList.tsx` is removed. `ControlScreen.tsx`, `PreviewPanel.tsx`, `BrowsePanel.tsx`, `StrongsPanel.tsx`, `StylePanel.tsx`, `ListTabs.tsx` and `control.css` are reshaped.

Choices made while prototyping that the spec leaves open:
- The highlight toolbar gains the custom color that was in the old style panel, which a dialog could not offer because opening it would lose the dragged words.
- The toolbar keeps its **Clear** button.
- A verse picked in Browse or by its number is written in the verse box, as Browse does today.

Spec build steps map to tasks: step 1 is Tasks 1-5, step 2 is Tasks 6-7, step 3 is Task 8, and step 4 is Tasks 9-10. The app works after each step.

---

### Task 1: Chapters and saved choices

The plain rules and the saved settings, with no change to the window yet.

**Files:**
- Create: `src/shared/chapters.ts`, `src/shared/studyPrefs.ts`
- Modify: `src/main/ipc.ts`, `src/main/userDb.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/shared/ipc.ts`, `src/shared/panels.ts`
- Test (create): `tests/shared/chapters.test.ts`, `tests/shared/studyPrefs.test.ts`
- Test (modify): `tests/main/userDb.test.ts`

**Interfaces:**
- Consumes: `BOOKS`, `bookById` from `src/shared/books.ts`; `BibleIndex`, `RefGroup` from `src/shared/types.ts`.
- Produces: `ChapterRef { bookId, chapter }`, `FIRST_CHAPTER`, `sameChapter(a, b)`, `nextChapter(c)` and `prevChapter(c)` returning `ChapterRef | null`, `chapterLabel(c): string`, `chapterGroup(c, index): RefGroup`, `normalizeChapter(raw)`; `Theme`, `ReadingViewMode`, `ReadingText`, `StudyPrefs { theme, view, text, chapter }`, `DEFAULT_STUDY_PREFS`, `READING_SIZE_MIN`/`MAX`, `stepReadingSize(size, dir)`, `normalizeStudyPrefs(raw)`; `PANEL_NAMES`, `FOLDED_AT_FIRST`; API calls `getStudyPrefs(): Promise<StudyPrefs>` and `setStudyPrefs(prefs): Promise<void>`.

- [ ] **Step 1: Write the failing tests**

Modify `tests/main/userDb.test.ts`:

````diff
--- a/tests/main/userDb.test.ts
+++ b/tests/main/userDb.test.ts
@@ -4,6 +4,8 @@ import { tmpdir } from 'node:os'
 import { join } from 'node:path'
 import { afterEach, describe, expect, it } from 'vitest'
 import { UserDb } from '../../src/main/userDb'
+import { PANEL_NAMES } from '../../src/shared/panels'
+import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
 import { DEFAULT_STYLES } from '../../src/shared/styles'
 
 const opened: UserDb[] = []
@@ -162,6 +164,36 @@ describe('UserDb panel collapse', () => {
   })
 })
 
+describe('UserDb study window', () => {
+  it('folds only the Lists section the first time', () => {
+    const db = open(newPath())
+    expect(PANEL_NAMES.filter(p => db.getPanelCollapsed(p))).toEqual(['lists'])
+    db.setPanelCollapsed('lists', false)
+    expect(db.getPanelCollapsed('lists')).toBe(false)
+  })
+
+  it('starts with the defaults and remembers changes across reopening', () => {
+    const path = newPath()
+    const db = open(path)
+    expect(db.getStudyPrefs()).toEqual(DEFAULT_STUDY_PREFS)
+    const changed = { ...DEFAULT_STUDY_PREFS, theme: 'dark' as const, chapter: { bookId: 43, chapter: 3 } }
+    db.setStudyPrefs(changed)
+    db.close()
+    opened.pop()
+    expect(open(path).getStudyPrefs()).toEqual(changed)
+  })
+
+  it('falls back to defaults when the stored value is damaged', () => {
+    const path = newPath()
+    open(path).close()
+    opened.pop()
+    const raw = new Database(path)
+    raw.prepare("INSERT INTO settings (key, value) VALUES ('study', '{nope')").run()
+    raw.close()
+    expect(open(path).getStudyPrefs()).toEqual(DEFAULT_STUDY_PREFS)
+  })
+})
+
 describe('UserDb search prefs', () => {
   it('starts with All words / Whole Bible and remembers changes across reopening', () => {
     const path = newPath()
````

Create `tests/shared/chapters.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import { chapterGroup, chapterLabel, nextChapter, normalizeChapter, prevChapter } from '../../src/shared/chapters'
import { fakeIndex } from '../helpers/fakeIndex'

const at = (bookId: number, chapter: number) => ({ bookId, chapter })

describe('nextChapter and prevChapter', () => {
  it('move within a book', () => {
    expect(nextChapter(at(43, 3))).toEqual(at(43, 4))
    expect(prevChapter(at(43, 3))).toEqual(at(43, 2))
  })

  it('carry on across books, including one-chapter books', () => {
    expect(nextChapter(at(39, 4))).toEqual(at(40, 1)) // Malachi 4 -> Matthew 1
    expect(prevChapter(at(40, 1))).toEqual(at(39, 4))
    expect(nextChapter(at(65, 1))).toEqual(at(66, 1)) // Jude -> Revelation 1
    expect(prevChapter(at(65, 1))).toEqual(at(64, 1)) // Jude -> 3 John
  })

  it('stop at Genesis 1 and Revelation 22', () => {
    expect(prevChapter(at(1, 1))).toBeNull()
    expect(nextChapter(at(66, 22))).toBeNull()
  })
})

describe('chapterGroup', () => {
  it('covers the whole chapter', () => {
    expect(chapterLabel(at(43, 3))).toBe('John 3')
    expect(chapterGroup(at(43, 3), fakeIndex)).toMatchObject({
      label: 'John 3', bookId: 43, startChapter: 3, startVerse: 1, endChapter: 3, endVerse: 36, whole: true,
    })
  })
})

describe('normalizeChapter', () => {
  it('keeps real chapters and replaces anything else with Genesis 1', () => {
    expect(normalizeChapter(at(19, 150))).toEqual(at(19, 150))
    for (const bad of [null, 'x', {}, at(0, 1), at(67, 1), at(19, 151), at(43, 0), { bookId: 43, chapter: 1.5 }, { bookId: '43', chapter: 3 }]) {
      expect(normalizeChapter(bad)).toEqual(at(1, 1))
    }
  })
})
````

Create `tests/shared/studyPrefs.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_STUDY_PREFS, normalizeStudyPrefs, stepReadingSize } from '../../src/shared/studyPrefs'

describe('normalizeStudyPrefs', () => {
  it('uses the defaults for missing or damaged values', () => {
    expect(normalizeStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS)
    expect(normalizeStudyPrefs({ theme: 'pink', view: 3, text: { font: '', size: 'big', numbers: 'yes', layout: 'x' }, chapter: 9 })).toEqual(
      DEFAULT_STUDY_PREFS,
    )
  })

  it('keeps good values', () => {
    const prefs = {
      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 },
    }
    expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
  })

  it('keeps the text size within limits', () => {
    expect(normalizeStudyPrefs({ text: { size: 500 } }).text.size).toBe(60)
    expect(normalizeStudyPrefs({ text: { size: 1 } }).text.size).toBe(10)
  })
})

describe('stepReadingSize', () => {
  it('steps by 2 and stops at the limits', () => {
    expect(stepReadingSize(18, 1)).toBe(20)
    expect(stepReadingSize(18, -1)).toBe(16)
    expect(stepReadingSize(60, 1)).toBe(60)
    expect(stepReadingSize(10, -1)).toBe(10)
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/main/userDb.test.ts tests/shared/chapters.test.ts tests/shared/studyPrefs.test.ts`
Expected: FAIL. The `chapters` and `studyPrefs` modules do not exist, and `UserDb` has no `getStudyPrefs`.

- [ ] **Step 3: Write the shared rules**

The old `settings` panel name stays until Task 5 removes the column that uses it.

Create `src/shared/chapters.ts`:

````ts
import { bookById } from './books'
import type { BibleIndex, RefGroup } from './types'

export interface ChapterRef {
  bookId: number
  chapter: number
}

const FIRST_BOOK = 1
const LAST_BOOK = 66

export const FIRST_CHAPTER: ChapterRef = { bookId: 1, chapter: 1 }

export const sameChapter = (a: ChapterRef, b: ChapterRef) => a.bookId === b.bookId && a.chapter === b.chapter

/** The chapter after this one, carrying on into the next book; null after Revelation 22. */
export function nextChapter({ bookId, chapter }: ChapterRef): ChapterRef | null {
  if (chapter < bookById(bookId).chapters) return { bookId, chapter: chapter + 1 }
  return bookId < LAST_BOOK ? { bookId: bookId + 1, chapter: 1 } : null
}

/** The chapter before this one, carrying on into the previous book; null before Genesis 1. */
export function prevChapter({ bookId, chapter }: ChapterRef): ChapterRef | null {
  if (chapter > 1) return { bookId, chapter: chapter - 1 }
  return bookId > FIRST_BOOK ? { bookId: bookId - 1, chapter: bookById(bookId - 1).chapters } : null
}

export const chapterLabel = (c: ChapterRef) => `${bookById(c.bookId).name} ${c.chapter}`

/** The whole chapter as a passage that loadGroups can load. */
export function chapterGroup(c: ChapterRef, index: BibleIndex): RefGroup {
  return {
    label: chapterLabel(c),
    bookId: c.bookId,
    startChapter: c.chapter,
    startVerse: 1,
    endChapter: c.chapter,
    endVerse: index.verseCount(c.bookId, c.chapter),
    whole: true,
    inputStart: 0,
    inputEnd: 0,
  }
}

/** A saved chapter, or Genesis 1 when the value is not a real chapter. */
export function normalizeChapter(raw: unknown): ChapterRef {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const { bookId, chapter } = r
  if (typeof bookId !== 'number' || !Number.isInteger(bookId) || bookId < FIRST_BOOK || bookId > LAST_BOOK) return FIRST_CHAPTER
  if (typeof chapter !== 'number' || !Number.isInteger(chapter) || chapter < 1 || chapter > bookById(bookId).chapters) return FIRST_CHAPTER
  return { bookId, chapter }
}
````

Modify `src/shared/panels.ts`:

````diff
--- a/src/shared/panels.ts
+++ b/src/shared/panels.ts
@@ -1,4 +1,8 @@
-export const PANEL_NAMES = ['settings', 'browse', 'strongs'] as const
+/** Everything that folds: "find" and "study" are columns, "settings" is the old right panel, the rest are sections. */
+export const PANEL_NAMES = ['settings', 'find', 'study', 'browse', 'search', 'lists', 'strongs', 'display'] as const
 export type PanelName = (typeof PANEL_NAMES)[number]
 
 export const isPanelName = (x: unknown): x is PanelName => (PANEL_NAMES as readonly unknown[]).includes(x)
+
+/** Folded the first time the app runs. */
+export const FOLDED_AT_FIRST: readonly PanelName[] = ['lists']
````

Create `src/shared/studyPrefs.ts`:

````ts
import { FIRST_CHAPTER, normalizeChapter, type ChapterRef } from './chapters'

export type Theme = 'light' | 'dark'
export type ReadingViewMode = 'chapter' | 'selected'

/** How the reading pane's text looks. Its colors come from the theme. */
export interface ReadingText {
  font: string
  size: number
  numbers: boolean
  layout: 'paragraph' | 'lines'
}

/** Study window choices kept between sessions. */
export interface StudyPrefs {
  theme: Theme
  view: ReadingViewMode
  text: ReadingText
  chapter: ChapterRef
}

export const READING_SIZE_MIN = 10
export const READING_SIZE_MAX = 60
const READING_SIZE_STEP = 2

export const DEFAULT_STUDY_PREFS: StudyPrefs = {
  theme: 'light',
  view: 'chapter',
  text: { font: 'Georgia', size: 18, numbers: true, layout: 'lines' },
  chapter: FIRST_CHAPTER,
}

const clampSize = (n: number) => Math.min(READING_SIZE_MAX, Math.max(READING_SIZE_MIN, Math.round(n)))

export const stepReadingSize = (size: number, dir: 1 | -1) => clampSize(size + dir * READING_SIZE_STEP)

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})

export function normalizeStudyPrefs(raw: unknown): StudyPrefs {
  const D = DEFAULT_STUDY_PREFS
  const r = obj(raw)
  const t = obj(r.text)
  return {
    theme: r.theme === 'dark' ? 'dark' : 'light',
    view: r.view === 'selected' ? 'selected' : 'chapter',
    text: {
      font: typeof t.font === 'string' && t.font.length > 0 ? t.font : D.text.font,
      size: typeof t.size === 'number' && Number.isFinite(t.size) ? clampSize(t.size) : D.text.size,
      numbers: typeof t.numbers === 'boolean' ? t.numbers : D.text.numbers,
      layout: t.layout === 'paragraph' ? 'paragraph' : 'lines',
    },
    chapter: normalizeChapter(r.chapter),
  }
}
````

- [ ] **Step 4: Save the choices**

Browse's folded state gets a new key: the old one meant the whole column, not a section.

Modify `src/main/ipc.ts`:

````diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -7,6 +7,7 @@ import { IPC } from '../shared/ipc'
 import { isPanelName } from '../shared/panels'
 import { decodeTextFile, IMPORT_MAX_BYTES, parseImportText } from '../shared/importList'
 import type { SearchPrefs } from '../shared/search'
+import type { StudyPrefs } from '../shared/studyPrefs'
 import type { Styles } from '../shared/styles'
 import type {
   DisplayInfo,
@@ -48,6 +49,8 @@ export function registerIpc(ctx: MainContext): void {
   ipcMain.handle(IPC.setStrongsOnDisplay, (_e, on: unknown) => ctx.user.setStrongsOnDisplay(on === true))
   ipcMain.handle(IPC.getSearchPrefs, () => ctx.user.getSearchPrefs())
   ipcMain.handle(IPC.setSearchPrefs, (_e, prefs: SearchPrefs) => ctx.user.setSearchPrefs(prefs))
+  ipcMain.handle(IPC.getStudyPrefs, () => ctx.user.getStudyPrefs())
+  ipcMain.handle(IPC.setStudyPrefs, (_e, prefs: StudyPrefs) => ctx.user.setStudyPrefs(prefs))
   ipcMain.handle(IPC.loadGroups, (_e, groups: RefGroup[]) => loadGroups(ctx.bible, ctx.user, groups))
   ipcMain.handle(IPC.getStyles, () => ctx.user.getStyles())
   ipcMain.handle(IPC.setStyles, (_e, styles: Styles) => {
````

Modify `src/main/userDb.ts`:

````diff
--- a/src/main/userDb.ts
+++ b/src/main/userDb.ts
@@ -1,8 +1,9 @@
 import Database from 'better-sqlite3'
 import { existsSync, renameSync, rmSync } from 'node:fs'
 import { removeIndices } from '../shared/listSelection'
-import type { PanelName } from '../shared/panels'
+import { FOLDED_AT_FIRST, type PanelName } from '../shared/panels'
 import { DEFAULT_SEARCH_PREFS, normalizeSearchPrefs, type SearchPrefs } from '../shared/search'
+import { normalizeStudyPrefs, type StudyPrefs } from '../shared/studyPrefs'
 import { normalizeStyles, type Styles } from '../shared/styles'
 import type { Highlight, VerseRange, VerseSpan } from '../shared/types'
 
@@ -49,7 +50,16 @@ function connect(path: string): Database.Database {
 }
 
 // "settings" keeps its original key so existing saved choices survive.
-const PANEL_KEYS: Record<PanelName, string> = { settings: 'rightPanelCollapsed', browse: 'browsePanelCollapsed', strongs: 'strongsPanelCollapsed' }
+const PANEL_KEYS: Record<PanelName, string> = {
+  settings: 'rightPanelCollapsed',
+  find: 'findColumnCollapsed',
+  study: 'studyColumnCollapsed',
+  browse: 'browseSectionCollapsed',
+  search: 'searchSectionCollapsed',
+  lists: 'listsSectionCollapsed',
+  strongs: 'strongsPanelCollapsed',
+  display: 'displaySectionCollapsed',
+}
 
 export class UserDb {
   private constructor(private readonly db: Database.Database) {}
@@ -190,7 +200,7 @@ export class UserDb {
 
   getPanelCollapsed(panel: PanelName): boolean {
     const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(PANEL_KEYS[panel]) as { value: string } | undefined
-    return row?.value === 'true'
+    return row ? row.value === 'true' : FOLDED_AT_FIRST.includes(panel)
   }
 
   setPanelCollapsed(panel: PanelName, collapsed: boolean): void {
@@ -210,6 +220,22 @@ export class UserDb {
       .run('strongsOnDisplay', JSON.stringify(on))
   }
 
+  getStudyPrefs(): StudyPrefs {
+    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('study') as { value: string } | undefined
+    if (!row) return normalizeStudyPrefs(null)
+    try {
+      return normalizeStudyPrefs(JSON.parse(row.value))
+    } catch {
+      return normalizeStudyPrefs(null)
+    }
+  }
+
+  setStudyPrefs(prefs: StudyPrefs): void {
+    this.db
+      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
+      .run('study', JSON.stringify(normalizeStudyPrefs(prefs)))
+  }
+
   getSearchPrefs(): SearchPrefs {
     const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('search') as { value: string } | undefined
     if (!row) return { ...DEFAULT_SEARCH_PREFS }
````

Modify `src/preload/index.ts`:

````diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -18,6 +18,8 @@ const api: BibleApi = {
     setStrongsOnDisplay: on => ipcRenderer.invoke(IPC.setStrongsOnDisplay, on),
     getSearchPrefs: () => ipcRenderer.invoke(IPC.getSearchPrefs),
     setSearchPrefs: prefs => ipcRenderer.invoke(IPC.setSearchPrefs, prefs),
+    getStudyPrefs: () => ipcRenderer.invoke(IPC.getStudyPrefs),
+    setStudyPrefs: prefs => ipcRenderer.invoke(IPC.setStudyPrefs, prefs),
     loadGroups: groups => ipcRenderer.invoke(IPC.loadGroups, groups),
     getStyles: () => ipcRenderer.invoke(IPC.getStyles),
     setStyles: styles => ipcRenderer.invoke(IPC.setStyles, styles),
````

Modify `src/shared/api.ts`:

````diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -1,6 +1,7 @@
 import type { ExportProgress, ExportRequest } from './exportSelection'
 import type { PanelName } from './panels'
 import type { SearchPrefs, VerseRow } from './search'
+import type { StudyPrefs } from './studyPrefs'
 import type { Styles } from './styles'
 import type {
   DisplayGroup,
@@ -27,6 +28,8 @@ export interface ControlApi {
   setStrongsOnDisplay(on: boolean): Promise<void>
   getSearchPrefs(): Promise<SearchPrefs>
   setSearchPrefs(prefs: SearchPrefs): Promise<void>
+  getStudyPrefs(): Promise<StudyPrefs>
+  setStudyPrefs(prefs: StudyPrefs): Promise<void>
   loadGroups(groups: RefGroup[]): Promise<DisplayGroup[]>
   getStyles(): Promise<Styles>
   setStyles(styles: Styles): Promise<void>
````

Modify `src/shared/ipc.ts`:

````diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -7,6 +7,8 @@ export const IPC = {
   setStrongsOnDisplay: 'strongs:set-on-display',
   getSearchPrefs: 'search:get-prefs',
   setSearchPrefs: 'search:set-prefs',
+  getStudyPrefs: 'study:get-prefs',
+  setStudyPrefs: 'study:set-prefs',
   loadGroups: 'bible:load-groups',
   getStyles: 'styles:get',
   setStyles: 'styles:set',
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (471 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/main/ipc.ts src/main/userDb.ts src/preload/index.ts src/shared/api.ts src/shared/chapters.ts src/shared/ipc.ts src/shared/panels.ts src/shared/studyPrefs.ts tests/main/userDb.test.ts tests/shared/chapters.test.ts tests/shared/studyPrefs.test.ts
git commit -m "feat: chapter steps and saved study window choices" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: Theme and reading text

Draws Bible text in theme colors with highlights behind the words. `highlightTint` weakens a tint until everything printed on it is readable, and asks for an outline when the result is too faint to see.

**Files:**
- Create: `src/renderer/src/control/ReadingView.tsx`, `src/renderer/src/control/reading.css`, `src/shared/theme.ts`
- Modify: `src/shared/segments.ts`
- Test (create): `tests/renderer/ReadingView.test.tsx`, `tests/shared/theme.test.ts`

**Interfaces:**
- Consumes: `ReadingText`, `Theme` from Task 1; `buildSegments` from `src/shared/segments.ts`; `isSelected`, `VerseRef`, `ClickMods`, `Passage` from `src/shared/pickerSelection.ts`.
- Produces: `THEMES`, `themeVars(theme): Record<string, string>` (CSS variables such as `--on-accent`), `contrast(a, b)`, `MIN_CONTRAST`, `tintContrast(color, alpha, theme)`, `highlightTint(color, theme): { alpha, background, outline }`; `buildMarkedSegments(text, redLetter, highlights): MarkedSegment[]`; `<ReadingView groups text theme marked headings onVerseNumber />`, which writes the same `data-verse-key` and `data-offset` attributes as `VerseView`, plus `data-number` on verse numbers.

- [ ] **Step 1: Write the failing tests**

Create `tests/renderer/ReadingView.test.tsx`:

````tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadingView } from '../../src/renderer/src/control/ReadingView'
import { pointToVerseOffset } from '../../src/renderer/src/control/selection'
import type { Passage } from '../../src/shared/pickerSelection'
import { DEFAULT_STUDY_PREFS, type ReadingText } from '../../src/shared/studyPrefs'
import type { DisplayGroup, VerseData } from '../../src/shared/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const verse = (chapter: number, n: number, patch: Partial<VerseData> = {}): VerseData => ({
  bookId: 43, chapter, verse: n, text: 'For God so loved the world', redLetter: [], highlights: [], ...patch,
})
const group = (...verses: VerseData[]): DisplayGroup => ({ label: 'John 3', verses })
const JOHN_3_16: Passage = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16, whole: false }

let root: Root | null = null
let host: HTMLElement
const onNumber = vi.fn()

function render(groups: DisplayGroup[], { marked = [], text = {}, headings = false }: { marked?: Passage[]; text?: Partial<ReadingText>; headings?: boolean } = {}) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      <ReadingView groups={groups} text={{ ...DEFAULT_STUDY_PREFS.text, ...text }} theme="light" marked={marked} headings={headings} onVerseNumber={onNumber} />,
    ),
  )
}

afterEach(() => {
  act(() => root?.unmount())
  onNumber.mockClear()
})

describe('ReadingView', () => {
  it('marks only the selected verses', () => {
    render([group(verse(3, 15), verse(3, 16))], { marked: [JOHN_3_16] })
    expect([...host.querySelectorAll('.is-selected [data-verse-key]')].map(e => e.getAttribute('data-verse-key'))).toEqual(['43.3.16'])
  })

  it('draws a highlight behind the words and keeps red letters red', () => {
    render([group(verse(3, 16, { redLetter: [{ start: 0, end: 26 }], highlights: [{ id: 1, start: 4, end: 7, color: '#ffd84a' }] }))])
    const god = [...host.querySelectorAll<HTMLElement>('[data-offset]')].find(e => e.textContent === 'God')!
    expect(god.className).toBe('reading__red')
    expect(god.style.background).toContain('rgba(255, 216, 74')
    expect(god.style.color).toBe('')
    expect(host.querySelector('[data-verse-key]')!.textContent).toBe('For God so loved the world')
  })

  it('reports clicks on verse numbers with Ctrl and Shift', () => {
    render([group(verse(3, 16))])
    const number = host.querySelector<HTMLElement>('[data-number="43.3.16"]')!
    act(() => void number.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    expect(onNumber).toHaveBeenCalledWith({ bookId: 43, chapter: 3, verse: 16 }, { ctrl: true, shift: false })
  })

  it('works with the existing word lookup', () => {
    render([group(verse(3, 16, { redLetter: [{ start: 0, end: 7 }] }))])
    const second = host.querySelector('[data-offset="7"]')!.firstChild!
    expect(pointToVerseOffset(host, second, 4)).toEqual({ bookId: 43, chapter: 3, verse: 16, offset: 11 })
  })

  it('follows the text settings', () => {
    render([group(verse(3, 16))], { text: { numbers: false, layout: 'paragraph', size: 30 } })
    expect(host.querySelector('[data-number]')).toBeNull()
    expect(host.querySelector('.reading__body--paragraph')).not.toBeNull()
    expect(host.querySelector<HTMLElement>('.reading')!.style.fontSize).toBe('30px')
  })

  it('shows headings, and the chapter where a passage crosses into a new one', () => {
    render([group(verse(2, 25), verse(3, 1))], { headings: true })
    expect(host.querySelector('h3')!.textContent).toBe('John 3')
    expect([...host.querySelectorAll('[data-number]')].map(e => e.textContent)).toEqual(['25', '3:1'])
  })
})
````

Create `tests/shared/theme.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import { HIGHLIGHT_COLORS } from '../../src/renderer/src/control/ColorField'
import { contrast, highlightTint, MIN_CONTRAST, THEMES, themeVars, tintContrast } from '../../src/shared/theme'

const BOTH = ['light', 'dark'] as const

describe.each(BOTH)('%s theme', theme => {
  const t = THEMES[theme]

  it('keeps all text readable on what it sits on', () => {
    const pairs: [string, string][] = [
      ...[t.panel, t.selected].flatMap(page => [t.text, t.red, t.number].map(ink => [ink, page] as [string, string])),
      [t.text, t.bg], [t.text, t.button], [t.text, t.hover], [t.text, t.current], [t.text, t.match], [t.text, t.noticeBg],
      [t.muted, t.panel], [t.link, t.panel], [t.link, t.current], [t.error, t.panel], [t.onAccent, t.accent], [t.onError, t.error],
    ]
    for (const [ink, page] of pairs) expect(contrast(ink, page), `${ink} on ${page}`).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })

  it('keeps text readable on every highlight, including unusual custom colors', () => {
    for (const color of [...HIGHLIGHT_COLORS, '#ff0000', '#0000ff', '#1b2a4a', '#808080']) {
      const { alpha } = highlightTint(color, theme)
      expect(tintContrast(color, alpha, theme), color).toBeGreaterThanOrEqual(MIN_CONTRAST)
      expect(alpha, color).toBeGreaterThan(0)
    }
  })
})

describe('highlightTint', () => {
  it('outlines only the colors that would not show', () => {
    expect(highlightTint('#ffffff', 'light').outline).toBe(true)
    expect(highlightTint('#000000', 'dark').outline).toBe(true)
    for (const color of HIGHLIGHT_COLORS.slice(2)) {
      for (const theme of BOTH) expect(highlightTint(color, theme).outline, `${color} ${theme}`).toBe(false)
    }
  })
})

describe('themeVars', () => {
  it('names every color as a CSS variable', () => {
    expect(themeVars('light')['--on-accent']).toBe('#ffffff')
    expect(Object.keys(themeVars('dark'))).toEqual(Object.keys(themeVars('light')))
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/ReadingView.test.tsx tests/shared/theme.test.ts`
Expected: FAIL. The `theme` and `ReadingView` modules do not exist.

- [ ] **Step 3: Write the theme and segments**

Modify `src/shared/segments.ts`:

````diff
--- a/src/shared/segments.ts
+++ b/src/shared/segments.ts
@@ -41,3 +41,27 @@ export function buildSegments(text: string, redLetter: Span[], highlights: Highl
   }
   return out
 }
+
+/** A run of text that keeps its red-letter color even where it is highlighted. */
+export interface MarkedSegment {
+  start: number
+  text: string
+  jesus: boolean
+  /** The highlight color, if highlighted. */
+  color?: string
+}
+
+/** Like buildSegments, for the reading pane, where a highlight is drawn behind the words. */
+export function buildMarkedSegments(text: string, redLetter: Span[], highlights: Highlight[]): MarkedSegment[] {
+  const reds = buildSegments(text, redLetter, [])
+  return buildSegments(text, [], highlights).flatMap(h =>
+    reds
+      .filter(r => r.start < h.end && h.start < r.end)
+      .map(r => {
+        const start = Math.max(r.start, h.start)
+        const seg: MarkedSegment = { start, text: text.slice(start, Math.min(r.end, h.end)), jesus: r.kind === 'jesus' }
+        if (h.color !== undefined) seg.color = h.color
+        return seg
+      }),
+  )
+}
````

Create `src/shared/theme.ts`:

````ts
import type { Theme } from './studyPrefs'

/** Every color of the study window. Each becomes the CSS variable "--name". */
export interface ThemeColors {
  bg: string
  panel: string
  border: string
  rule: string
  text: string
  muted: string
  /** Filled buttons and selected items, with onAccent text. */
  accent: string
  onAccent: string
  link: string
  error: string
  onError: string
  button: string
  hover: string
  current: string
  match: string
  noticeBg: string
  noticeBorder: string
  red: string
  number: string
  /** Behind selected verses in the reading pane. */
  selected: string
}

export const THEMES: Record<Theme, ThemeColors> = {
  light: {
    bg: '#eef0f3',
    panel: '#ffffff',
    border: '#c9ced6',
    rule: '#eceef1',
    text: '#1f2328',
    muted: '#5f6773',
    accent: '#2f6fdb',
    onAccent: '#ffffff',
    link: '#2a63c4',
    error: '#c62f2f',
    onError: '#ffffff',
    button: '#f7f8fa',
    hover: '#f0f3f8',
    current: '#e3ecfb',
    match: '#fff3b0',
    noticeBg: '#fff4d6',
    noticeBorder: '#e6c65c',
    red: '#a8201a',
    number: '#7d4600',
    selected: '#e8f0fd',
  },
  dark: {
    bg: '#15181d',
    panel: '#1f2329',
    border: '#39404a',
    rule: '#2c323a',
    text: '#e4e6ea',
    muted: '#a0a7b2',
    accent: '#2f6fdb',
    onAccent: '#ffffff',
    link: '#8ab4ff',
    error: '#ff8a80',
    onError: '#1f2329',
    button: '#2a3038',
    hover: '#2a3038',
    current: '#2b3d5c',
    match: '#5a4b12',
    noticeBg: '#40381f',
    noticeBorder: '#8a7430',
    red: '#ff9a90',
    number: '#e0ac5c',
    selected: '#26344d',
  },
}

const kebab = (name: string) => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)

/** The theme as CSS variables for the study window's root element. */
export function themeVars(theme: Theme): Record<string, string> {
  return Object.fromEntries(Object.entries(THEMES[theme]).map(([name, color]) => [`--${kebab(name)}`, color]))
}

type Rgb = [number, number, number]

function rgb(hex: string): Rgb {
  const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0
  return [n >> 16, (n >> 8) & 255, n & 255]
}

const mix = (over: Rgb, under: Rgb, alpha: number): Rgb => [0, 1, 2].map(i => over[i] * alpha + under[i] * (1 - alpha)) as Rgb

function luminance(c: Rgb): number {
  const [r, g, b] = c.map(v => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastOf(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** WCAG contrast ratio of two "#rrggbb" colors. */
export const contrast = (a: string, b: string) => contrastOf(rgb(a), rgb(b))

export const MIN_CONTRAST = 4.5
const STRONGEST_TINT = 0.4
/** The largest color-channel difference from the page that is still too faint to notice. */
const FAINT = 24

export interface HighlightTint {
  /** How strongly the highlight color is mixed over the page, 0 to 1. */
  alpha: number
  background: string
  /** Too close to the page color to notice, so it needs an outline. */
  outline: boolean
}

/** The lowest contrast of any text color on a highlight, over both a plain page and a selected verse. */
export function tintContrast(color: string, alpha: number, theme: Theme): number {
  const t = THEMES[theme]
  const over = rgb(color)
  return Math.min(
    ...[t.panel, t.selected].flatMap(page => {
      const back = mix(over, rgb(page), alpha)
      return [t.text, t.red, t.number].map(ink => contrastOf(rgb(ink), back))
    }),
  )
}

/** A see-through marker color: as strong as it can be while the text on it stays readable. */
export function highlightTint(color: string, theme: Theme): HighlightTint {
  let alpha = STRONGEST_TINT
  while (alpha > 0 && tintContrast(color, alpha, theme) < MIN_CONTRAST) alpha = Math.round((alpha - 0.02) * 100) / 100
  const over = rgb(color)
  const page = rgb(THEMES[theme].panel)
  const shown = mix(over, page, alpha)
  return {
    alpha,
    background: `rgba(${over.join(', ')}, ${alpha})`,
    outline: Math.max(...shown.map((v, i) => Math.abs(v - page[i]))) < FAINT,
  }
}
````

- [ ] **Step 4: Write the reading text**

Create `src/renderer/src/control/ReadingView.tsx`:

````tsx
import type { CSSProperties, MouseEvent } from 'react'
import { isSelected, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import { buildMarkedSegments, type MarkedSegment } from '../../../shared/segments'
import type { ReadingText, Theme } from '../../../shared/studyPrefs'
import { fontStack } from '../../../shared/styles'
import { highlightTint } from '../../../shared/theme'
import type { DisplayGroup, VerseData } from '../../../shared/types'
import './reading.css'

interface Props {
  groups: DisplayGroup[]
  text: ReadingText
  theme: Theme
  /** Verses to mark; empty in the Selected verses view, where everything shown is selected. */
  marked: Passage[]
  headings: boolean
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
}

function segmentStyle(seg: MarkedSegment, theme: Theme): CSSProperties | undefined {
  if (seg.color === undefined) return undefined
  const tint = highlightTint(seg.color, theme)
  return { background: tint.background, outline: tint.outline ? '1px solid var(--muted)' : undefined }
}

const refOf = (v: VerseData): VerseRef => ({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })

/** Bible text in the study window. Uses the same data attributes as VerseView, so word lookup works on it. */
export function ReadingView({ groups, text, theme, marked, headings, onVerseNumber }: Props) {
  const clickNumber = (v: VerseData, e: MouseEvent) =>
    onVerseNumber(refOf(v), { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })

  return (
    <div className="reading" style={{ fontFamily: fontStack(text.font), fontSize: text.size }}>
      {groups.map((g, gi) => (
        <section className="reading__group" key={`${gi}-${g.label}`}>
          {headings && <h3 className="reading__heading">{g.label}</h3>}
          <div className={`reading__body reading__body--${text.layout}`}>
            {g.verses.map((v, i) => {
              const showChapter = i > 0 && v.chapter !== g.verses[i - 1].chapter
              return (
                <span
                  key={`${v.chapter}:${v.verse}`}
                  className={isSelected(marked, refOf(v)) ? 'reading__verse is-selected' : 'reading__verse'}
                >
                  {text.numbers && (
                    <button
                      type="button"
                      className="reading__number"
                      title="Select this verse"
                      data-number={`${v.bookId}.${v.chapter}.${v.verse}`}
                      onClick={e => clickNumber(v, e)}
                    >
                      {showChapter ? `${v.chapter}:${v.verse}` : v.verse}
                    </button>
                  )}
                  <span className="reading__text" data-verse-key={`${v.bookId}.${v.chapter}.${v.verse}`}>
                    {buildMarkedSegments(v.text, v.redLetter, v.highlights).map(seg => (
                      <span
                        key={seg.start}
                        data-offset={seg.start}
                        className={seg.jesus ? 'reading__red' : undefined}
                        style={segmentStyle(seg, theme)}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>{' '}
                </span>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
````

Create `src/renderer/src/control/reading.css`:

````css
.reading {
  /* A readable line length, however wide the pane is. */
  max-width: 40em;
  margin: 0 auto;
  line-height: 1.6;
  color: var(--text);
}

.reading__group + .reading__group {
  margin-top: 1.2em;
}

.reading__heading {
  margin: 0 0 0.3em;
  font-size: 1.15em;
}

.reading__verse {
  padding: 0 0.3em;
  border-left: 3px solid transparent;
}

.reading__body--lines .reading__verse {
  display: block;
  margin-bottom: 0.25em;
}

.reading__verse.is-selected {
  background: var(--selected);
  border-left-color: var(--accent);
}

.reading__number {
  margin-right: 0.3em;
  padding: 0 0.15em;
  border: none;
  background: none;
  color: var(--number);
  font: 600 0.65em/1 'Segoe UI', sans-serif;
  vertical-align: super;
  cursor: pointer;
  user-select: none;
}

.reading__number:hover {
  text-decoration: underline;
}

.reading__red {
  color: var(--red);
}
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (483 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/ReadingView.tsx src/renderer/src/control/reading.css src/shared/segments.ts src/shared/theme.ts tests/renderer/ReadingView.test.tsx tests/shared/theme.test.ts
git commit -m "feat: reading text with Light and Dark colors and marker highlights" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: Reading and Selection hooks

The two things that must stay separate. Both use only the newest request when loads finish out of order, and keep what they had when a load fails.

**Files:**
- Create: `src/renderer/src/control/useReading.ts`, `src/renderer/src/control/useSelection.ts`, `src/renderer/src/control/useStudyPrefs.ts`
- Test (create): `tests/helpers/fakeControlApi.ts`, `tests/helpers/renderHook.tsx`, `tests/renderer/useReading.test.tsx`, `tests/renderer/useSelection.test.tsx`

**Interfaces:**
- Consumes: `ChapterRef`, `chapterGroup`, `chapterLabel`, `StudyPrefs`, `PANEL_NAMES`, `FOLDED_AT_FIRST` from Task 1; `pickerClick`, `wholeChapter`, `toReferenceText` from `src/shared/pickerSelection.ts`.
- Produces: `useReading(index)` returning `{ chapter, group, target: ScrollRequest, error, open(chapter, verse?), scrollTo(verse), reload() }` with `ScrollRequest { verse: VerseRef | null, n }`; `useSelection(index)` returning `{ passages, groups, error, set(next): Promise<boolean>, pick(verse, mods): string, pickChapter(chapter): string, remove(i), clear(), reload() }`; `useStudyPrefs()` returning `{ prefs, update(patch) }`; `usePanels()` returning `{ folded, fold(panel, folded) }`; test helpers `fakeControlApi(overrides)`, `fakeGroups`, `COUNTS`, `VERSES`, `renderHook(hook)`, `settle(action?)`.

- [ ] **Step 1: Write the failing tests**

Create `tests/helpers/fakeControlApi.ts`:

````ts
import { vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { BOOKS } from '../../src/shared/books'
import { FOLDED_AT_FIRST } from '../../src/shared/panels'
import { DEFAULT_SEARCH_PREFS } from '../../src/shared/search'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { DEFAULT_STYLES } from '../../src/shared/styles'
import type { DisplayGroup, RefGroup, VerseCounts, VerseData } from '../../src/shared/types'

/** Every chapter in this fake Bible has 40 verses. */
export const VERSES = 40
export const COUNTS: VerseCounts = Object.fromEntries(BOOKS.map(b => [b.id, Array.from({ length: b.chapters }, () => VERSES)]))

const TEXT = 'God so loved'

export function fakeGroups(groups: RefGroup[]): DisplayGroup[] {
  return groups.map(g => {
    const verses: VerseData[] = []
    for (let c = g.startChapter; c <= g.endChapter; c++) {
      const from = c === g.startChapter ? g.startVerse : 1
      const to = c === g.endChapter ? Math.min(g.endVerse, VERSES) : VERSES
      for (let v = from; v <= to; v++) {
        verses.push({ bookId: g.bookId, chapter: c, verse: v, text: TEXT, redLetter: [], highlights: [], strongs: [{ start: 0, end: 3, id: 'G2316' }] })
      }
    }
    return { label: g.label, verses }
  })
}

const nothing = () => {}

/** A complete ControlApi whose calls can be inspected; pass overrides to change some of it. */
export function fakeControlApi(overrides: Partial<ControlApi> = {}) {
  const fake = {
    verseCounts: vi.fn(async () => COUNTS),
    allVerses: vi.fn(async () => []),
    hasStrongs: vi.fn(async () => true),
    getStrongsEntry: vi.fn(async (id: string) => ({ id, lemma: 'x', xlit: 'theos', pron: '', derivation: '', definition: `about ${id}`, kjvDef: '' })),
    getStrongsOnDisplay: vi.fn(async () => false),
    setStrongsOnDisplay: vi.fn(async () => {}),
    getSearchPrefs: vi.fn(async () => DEFAULT_SEARCH_PREFS),
    setSearchPrefs: vi.fn(async () => {}),
    getStudyPrefs: vi.fn(async () => DEFAULT_STUDY_PREFS),
    setStudyPrefs: vi.fn(async () => {}),
    loadGroups: vi.fn(async (groups: RefGroup[]) => fakeGroups(groups)),
    getStyles: vi.fn(async () => DEFAULT_STYLES),
    setStyles: vi.fn(async () => {}),
    addHighlights: vi.fn(async () => {}),
    removeHighlights: vi.fn(async () => {}),
    addRecent: vi.fn(async () => {}),
    listRecent: vi.fn(async () => ['ps 23']),
    removeRecent: vi.fn(async () => {}),
    clearRecent: vi.fn(async () => {}),
    importList: vi.fn(async () => ({ kind: 'canceled' as const })),
    saveTextFile: vi.fn(async () => ({ kind: 'canceled' as const })),
    printHtml: vi.fn(async () => ({ kind: 'canceled' as const })),
    exportBible: vi.fn(async () => ({ kind: 'canceled' as const })),
    cancelExport: vi.fn(async () => {}),
    listImported: vi.fn(async () => []),
    clearImported: vi.fn(async () => {}),
    removeImported: vi.fn(async () => {}),
    listFonts: vi.fn(async () => ['Georgia', 'Arial']),
    getDisplayInfo: vi.fn(async () => ({ width: 1920, height: 1080, secondMonitor: true, monitors: [], chosenMonitorId: null, activeMonitorId: null })),
    setDisplayMonitor: vi.fn(async () => {}),
    getPanelCollapsed: vi.fn(async (panel: Parameters<ControlApi['getPanelCollapsed']>[0]) => FOLDED_AT_FIRST.includes(panel)),
    setPanelCollapsed: vi.fn(async () => {}),
    present: vi.fn(),
    scroll: vi.fn(),
    onDisplayInfo: vi.fn(() => nothing),
    onScrollPos: vi.fn(() => nothing),
    onExportProgress: vi.fn(() => nothing),
  } satisfies ControlApi
  const api = Object.assign(fake, overrides as object)
  ;(window as unknown as { bible: { control: ControlApi } }).bible = { control: api }
  return api
}
````

Create `tests/helpers/renderHook.tsx`:

````tsx
import { act } from 'react'
import { createRoot } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** Runs a hook in a throwaway component; `current` is always what it last returned. */
export function renderHook<T>(hook: () => T): { current: T; unmount(): void } {
  const root = createRoot(document.createElement('div'))
  const result = { current: undefined as T, unmount: () => act(() => root.unmount()) }
  function Host() {
    result.current = hook()
    return null
  }
  act(() => root.render(<Host />))
  return result
}

/** Runs something, then lets pending promises and renders finish. */
export async function settle(action: () => unknown = () => {}): Promise<void> {
  await act(async () => {
    action()
    await new Promise(r => setTimeout(r, 0))
  })
}
````

Create `tests/renderer/useReading.test.tsx`:

````tsx
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useReading } from '../../src/renderer/src/control/useReading'
import { createIndex } from '../../src/shared/bibleIndex'
import type { DisplayGroup, RefGroup } from '../../src/shared/types'
import { COUNTS, fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const index = createIndex(COUNTS)
const JOHN_3 = { bookId: 43, chapter: 3 }
const V16 = { ...JOHN_3, verse: 16 }

describe('useReading', () => {
  it('opens a whole chapter and asks to scroll to a verse', async () => {
    fakeControlApi()
    const h = renderHook(() => useReading(index))
    expect(h.current.group).toBeNull()
    await settle(() => h.current.open(JOHN_3, V16))
    expect(h.current.chapter).toEqual(JOHN_3)
    expect(h.current.group!.verses).toHaveLength(40)
    expect(h.current.target.verse).toEqual(V16)
  })

  it('only scrolls when the chapter is already open', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3))
    const before = h.current.target.n
    await settle(() => h.current.open(JOHN_3, V16))
    expect(api.loadGroups).toHaveBeenCalledTimes(1)
    expect(h.current.target).toEqual({ verse: V16, n: before + 1 })
  })

  it('reloads without scrolling', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3, V16))
    const { n } = h.current.target
    await settle(() => h.current.reload())
    expect(api.loadGroups).toHaveBeenCalledTimes(2)
    expect(h.current.target.n).toBe(n)
  })

  it('keeps only the newest chapter when loads finish out of order', async () => {
    const waiting: (() => void)[] = []
    fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    const h = renderHook(() => useReading(index))
    await settle(() => {
      h.current.open({ bookId: 1, chapter: 1 })
      h.current.open(JOHN_3)
    })
    await settle(() => waiting[1]())
    await settle(() => waiting[0]())
    expect(h.current.chapter).toEqual(JOHN_3)
  })

  it('stays on the open chapter when the next one cannot be loaded', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3))
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await settle(() => h.current.open({ bookId: 43, chapter: 4 }))
    expect(h.current.chapter).toEqual(JOHN_3)
    expect(h.current.error).toBe('Could not open John 4: disk gone')
  })
})
````

Create `tests/renderer/useSelection.test.tsx`:

````tsx
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useSelection } from '../../src/renderer/src/control/useSelection'
import { createIndex } from '../../src/shared/bibleIndex'
import { parseReferences } from '../../src/shared/parser'
import type { DisplayGroup, RefGroup } from '../../src/shared/types'
import { COUNTS, fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const index = createIndex(COUNTS)
const refs = (text: string) => parseReferences(text, index).groups
const plain = { ctrl: false, shift: false }
const ctrl = { ctrl: true, shift: false }
const john = (verse: number, chapter = 3) => ({ bookId: 43, chapter, verse })
const labels = (h: { current: { passages: RefGroup[] } }) => h.current.passages.map(p => p.label)

describe('useSelection', () => {
  it('loads what is set, and removes and clears passages', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.set(refs('jn 3:16, ps 23')))
    expect(labels(h)).toHaveLength(2)
    expect(h.current.groups[0].verses.map(v => v.verse)).toEqual([16])
    await settle(() => h.current.remove(0))
    expect(labels(h)).toEqual(['Psalms 23'])
    await settle(() => h.current.clear())
    expect(h.current.groups).toEqual([])
  })

  it('builds on clicks that have not loaded yet', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    let text = ''
    await settle(() => {
      h.current.pick(john(16), plain)
      h.current.pick(john(18), ctrl)
      text = h.current.pick(john(5, 1), ctrl)
    })
    expect(text).toBe('Joh 3:16, Joh 3:18, Joh 1:5')
    expect(labels(h)).toEqual(['John 3:16', 'John 3:18', 'John 1:5'])
  })

  it('selects a range with Shift, and a whole chapter', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.pick(john(16), plain))
    await settle(() => h.current.pick(john(18), { ctrl: false, shift: true }))
    expect(labels(h)).toEqual(['John 3:16-18'])
    await settle(() => h.current.pickChapter({ bookId: 43, chapter: 3 }))
    expect(h.current.groups[0].verses).toHaveLength(40)
  })

  it('keeps only the newest request when loads finish out of order', async () => {
    const waiting: (() => void)[] = []
    fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    const h = renderHook(() => useSelection(index))
    const results: boolean[] = []
    await settle(() => {
      void h.current.set(refs('jn 1:1')).then(r => results.push(r))
      void h.current.set(refs('jn 3:16')).then(r => results.push(r))
    })
    await settle(() => waiting[1]())
    await settle(() => waiting[0]())
    expect(labels(h)).toEqual(['John 3:16'])
    expect(results).toEqual([true, false])
  })

  it('keeps the previous selection when a load fails, and says so', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.set(refs('jn 3:16')))
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await settle(() => h.current.set(refs('ps 23')))
    expect(labels(h)).toEqual(['John 3:16'])
    expect(h.current.error).toBe('Could not load the verses: disk gone')
    await settle(() => h.current.pick(john(17), ctrl))
    expect(labels(h)).toEqual(['John 3:16-17'])
    expect(h.current.error).toBeNull()
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/useReading.test.tsx tests/renderer/useSelection.test.tsx`
Expected: FAIL. The hooks do not exist.

- [ ] **Step 3: Write the hooks**

Create `src/renderer/src/control/useReading.ts`:

````ts
import { useCallback, useRef, useState } from 'react'
import { chapterGroup, chapterLabel, FIRST_CHAPTER, sameChapter, type ChapterRef } from '../../../shared/chapters'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex, DisplayGroup } from '../../../shared/types'

/** Where the reading pane should scroll. `n` changes with every request, so the same verse can be asked for again. */
export interface ScrollRequest {
  /** null means the top. */
  verse: VerseRef | null
  n: number
}

export interface Reading {
  chapter: ChapterRef
  /** The chapter's verses; null until the first one has loaded. */
  group: DisplayGroup | null
  target: ScrollRequest
  error: string | null
  open(chapter: ChapterRef, verse?: VerseRef | null): void
  scrollTo(verse: VerseRef): void
  /** Loads the same chapter again, e.g. after a highlight, without scrolling. */
  reload(): void
}

/** The one chapter open in the reading pane. It knows nothing about the selection or the display. */
export function useReading(index: BibleIndex | null): Reading {
  const [loaded, setLoaded] = useState<{ chapter: ChapterRef; group: DisplayGroup | null }>({ chapter: FIRST_CHAPTER, group: null })
  const [target, setTarget] = useState<ScrollRequest>({ verse: null, n: 0 })
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const current = useRef(loaded)

  const scroll = useCallback((verse: VerseRef | null) => setTarget(t => ({ verse, n: t.n + 1 })), [])

  const load = async (chapter: ChapterRef, done: () => void) => {
    if (!index) return
    const n = ++request.current
    try {
      const [group] = await window.bible.control.loadGroups([chapterGroup(chapter, index)])
      if (n !== request.current) return
      current.current = { chapter, group }
      setLoaded(current.current)
      setError(null)
      done()
    } catch (e) {
      if (n === request.current) setError(`Could not open ${chapterLabel(chapter)}: ${(e as Error).message}`)
    }
  }

  return {
    ...loaded,
    target,
    error,
    open: (chapter, verse = null) => {
      if (current.current.group && sameChapter(chapter, current.current.chapter)) {
        request.current++ // a chapter still loading is no longer wanted
        setError(null)
        scroll(verse)
        return
      }
      void load(chapter, () => scroll(verse))
    },
    scrollTo: scroll,
    reload: () => void load(current.current.chapter, () => {}),
  }
}
````

Create `src/renderer/src/control/useSelection.ts`:

````ts
import { useCallback, useRef, useState } from 'react'
import type { ChapterRef } from '../../../shared/chapters'
import { parseReferences } from '../../../shared/parser'
import { pickerClick, toReferenceText, wholeChapter, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex, DisplayGroup, RefGroup } from '../../../shared/types'

interface Loaded {
  passages: RefGroup[]
  groups: DisplayGroup[]
}

const NOTHING: Loaded = { passages: [], groups: [] }

export interface Selection extends Loaded {
  error: string | null
  /** Replaces the selection. Resolves false if it could not be loaded or a newer request replaced it. */
  set(next: RefGroup[]): Promise<boolean>
  /** A click on a verse in Browse or on a verse number. Returns the new selection as verse box text. */
  pick(verse: VerseRef, mods: ClickMods): string
  /** Selects one whole chapter. Returns it as verse box text. */
  pickChapter(chapter: ChapterRef): string
  remove(i: number): void
  clear(): void
  /** Loads the same verses again, e.g. after a highlight. */
  reload(): void
}

/** The verses the user has chosen. It knows nothing about the display. */
export function useSelection(index: BibleIndex | null): Selection {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING)
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const shown = useRef<RefGroup[]>([])
  // The newest request, so quick clicks build on each other before the verses have loaded.
  const wanted = useRef<RefGroup[]>([])
  const anchor = useRef<VerseRef | null>(null)

  const load = useCallback(async (next: RefGroup[]): Promise<boolean> => {
    const n = ++request.current
    wanted.current = next
    try {
      const groups = next.length > 0 ? await window.bible.control.loadGroups(next) : []
      if (n !== request.current) return false
      shown.current = next
      setLoaded({ passages: next, groups })
      setError(null)
      return true
    } catch (e) {
      if (n === request.current) {
        wanted.current = shown.current
        setError(`Could not load the verses: ${(e as Error).message}`)
      }
      return false
    }
  }, [])

  const set = useCallback(
    (next: RefGroup[]) => {
      anchor.current = null
      return load(next)
    },
    [load],
  )

  // Goes through the verse box's text, so labels match what typing the same reference would give.
  const choose = (next: Passage[]): string => {
    const text = toReferenceText(next)
    if (index) void load(next.length > 0 ? parseReferences(text, index).groups : [])
    return text
  }

  return {
    ...loaded,
    error,
    set,
    pick: (verse, mods) => {
      if (!index) return ''
      const result = pickerClick(wanted.current, verse, mods, anchor.current, index)
      anchor.current = result.anchor
      return choose(result.passages)
    },
    pickChapter: ({ bookId, chapter }) => {
      if (!index) return ''
      anchor.current = null
      return choose([wholeChapter(bookId, chapter, index)])
    },
    remove: i => void set(wanted.current.filter((_, j) => j !== i)),
    clear: () => void set([]),
    reload: () => void load(wanted.current),
  }
}
````

Create `src/renderer/src/control/useStudyPrefs.ts`:

````ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { FOLDED_AT_FIRST, PANEL_NAMES, type PanelName } from '../../../shared/panels'
import type { StudyPrefs } from '../../../shared/studyPrefs'

/** Saved study window choices; null until they have loaded. */
export function useStudyPrefs(): { prefs: StudyPrefs | null; update(patch: Partial<StudyPrefs>): void } {
  const [prefs, setPrefs] = useState<StudyPrefs | null>(null)
  const latest = useRef<StudyPrefs | null>(null)

  useEffect(() => {
    void window.bible.control.getStudyPrefs().then(p => {
      latest.current = p
      setPrefs(p)
    })
  }, [])

  const update = useCallback((patch: Partial<StudyPrefs>) => {
    if (!latest.current) return
    latest.current = { ...latest.current, ...patch }
    setPrefs(latest.current)
    void window.bible.control.setStudyPrefs(latest.current)
  }, [])

  return { prefs, update }
}

export type Folded = Record<PanelName, boolean>

/** Which columns and sections are folded. */
export function usePanels(): { folded: Folded; fold(panel: PanelName, folded: boolean): void } {
  const [folded, setFolded] = useState<Folded>(
    () => Object.fromEntries(PANEL_NAMES.map(p => [p, FOLDED_AT_FIRST.includes(p)])) as Folded,
  )

  useEffect(() => {
    for (const p of PANEL_NAMES) {
      void window.bible.control.getPanelCollapsed(p).then(value => setFolded(f => ({ ...f, [p]: value })))
    }
  }, [])

  const fold = useCallback((panel: PanelName, value: boolean) => {
    setFolded(f => ({ ...f, [panel]: value }))
    void window.bible.control.setPanelCollapsed(panel, value)
  }, [])

  return { folded, fold }
}
````

- [ ] **Step 4: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (493 tests), no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/control/useReading.ts src/renderer/src/control/useSelection.ts src/renderer/src/control/useStudyPrefs.ts tests/helpers/fakeControlApi.ts tests/helpers/renderHook.tsx tests/renderer/useReading.test.tsx tests/renderer/useSelection.test.tsx
git commit -m "feat: separate state for the open chapter and the selected verses" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: Reading pane

The middle of the window. Word lookup, dragging to highlight and the right-click menu come from `PreviewPanel`, which keeps its own copy until Task 5.

**Files:**
- Create: `src/renderer/src/control/ReadingPane.tsx`
- Modify: `src/renderer/src/control/HighlightToolbar.tsx`, `src/renderer/src/control/ReadingView.tsx`, `src/renderer/src/control/reading.css`
- Test (create): `tests/renderer/ReadingPane.test.tsx`
- Test (modify): `tests/renderer/HighlightToolbar.test.tsx`

**Interfaces:**
- Consumes: `ReadingView` (Task 2); `ScrollRequest` (Task 3); `nextChapter`, `prevChapter`, `chapterLabel` (Task 1); `HighlightToolbar`, `PreviewMenu`, `pointToVerseOffset`, `selectionToRanges`, `verseTextRange` as they are today.
- Produces: `<ReadingPane />` with the props in its `Props` interface. `scrollerRef` is the element that scrolls. `target.n` changing is what makes it scroll.

- [ ] **Step 1: Write the failing tests**

Modify `tests/renderer/HighlightToolbar.test.tsx`:

````diff
--- a/tests/renderer/HighlightToolbar.test.tsx
+++ b/tests/renderer/HighlightToolbar.test.tsx
@@ -20,6 +20,12 @@ describe('HighlightToolbar', () => {
     expect(out).toContain('aria-label="Highlight #000000"')
   })
 
+  it('offers a custom color', () => {
+    const out = renderToStaticMarkup(<HighlightToolbar x={10} y={20} onHighlight={noop} onRemove={noop} onClose={noop} />)
+    expect(out).toContain('aria-label="Custom color"')
+    expect(out).toContain('Apply color')
+  })
+
   it('renders a Remove highlight button and a Close button', () => {
     const out = renderToStaticMarkup(<HighlightToolbar x={10} y={20} onHighlight={noop} onRemove={noop} onClose={noop} />)
     expect(out).toContain('Remove highlight')
````

Create `tests/renderer/ReadingPane.test.tsx`:

````tsx
// @vitest-environment jsdom
import { act, createRef, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReadingPane } from '../../src/renderer/src/control/ReadingPane'
import { createIndex } from '../../src/shared/bibleIndex'
import { chapterGroup } from '../../src/shared/chapters'
import { parseReferences } from '../../src/shared/parser'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { COUNTS, fakeGroups } from '../helpers/fakeControlApi'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const index = createIndex(COUNTS)
const JOHN_3 = { bookId: 43, chapter: 3 }
const picked = (text: string) => {
  const passages = parseReferences(text, index).groups
  return { passages, selected: fakeGroups(passages) }
}

type PaneProps = ComponentProps<typeof ReadingPane>
let root: Root
let host: HTMLElement
let scrolledTo: (string | null)[]

const defaults = (): PaneProps => ({
  chapter: JOHN_3, group: fakeGroups([chapterGroup(JOHN_3, index)])[0], view: 'chapter', passages: [], selected: [],
  text: DEFAULT_STUDY_PREFS.text, theme: 'light', target: { verse: null, n: 0 }, error: null, notice: null, scrollerRef: createRef(),
  onView: vi.fn(), onChapter: vi.fn(), onPassage: vi.fn(), onRemove: vi.fn(), onVerseNumber: vi.fn(),
  words: [], onWords: vi.fn(), onHighlight: vi.fn(), onRemoveHighlight: vi.fn(),
  strongsEnabled: true, strongsMark: null, onLookup: vi.fn(),
  onSaveList: vi.fn(), onSaveText: vi.fn(), onPrint: vi.fn(), onAddRecent: vi.fn(), onClear: vi.fn(),
})

function render(patch: Partial<PaneProps> = {}): PaneProps {
  const props = { ...defaults(), ...patch }
  act(() => root.render(<ReadingPane {...props} />))
  return props
}

const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label || b.title === label)!
const click = (label: string) => act(() => button(label).click())

beforeEach(() => {
  scrolledTo = []
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolledTo.push(this.getAttribute('data-verse-key'))
  }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
})
afterEach(() => act(() => root.unmount()))

describe('ReadingPane', () => {
  it('shows the whole chapter with the selected verses marked', () => {
    render(picked('jn 3:16-17'))
    expect(host.querySelectorAll('[data-verse-key]')).toHaveLength(40)
    expect(host.querySelectorAll('.reading__verse.is-selected')).toHaveLength(2)
    expect(host.querySelector('h2')!.textContent).toBe('John 3')
  })

  it('shows only the selected verses, under headings, in the other view', () => {
    render({ ...picked('jn 3:16, ps 23:1'), view: 'selected' })
    expect([...host.querySelectorAll('[data-verse-key]')].map(e => e.getAttribute('data-verse-key'))).toEqual(['43.3.16', '19.23.1'])
    expect([...host.querySelectorAll('h3')].map(e => e.textContent)).toEqual(['John 3:16', 'Psalms 23:1'])
  })

  it('says when nothing is selected', () => {
    render({ view: 'selected' })
    expect(host.textContent).toContain('No verses selected.')
  })

  it('moves to the chapters either side and stops at the ends of the Bible', () => {
    const props = render()
    click('Next chapter')
    click('Previous chapter')
    expect(vi.mocked(props.onChapter).mock.calls).toEqual([[{ bookId: 43, chapter: 4 }], [{ bookId: 43, chapter: 2 }]])
    render({ chapter: { bookId: 1, chapter: 1 } })
    expect(button('Previous chapter').disabled).toBe(true)
    render({ chapter: { bookId: 66, chapter: 22 } })
    expect(button('Next chapter').disabled).toBe(true)
  })

  it('lists the passages to jump to or remove', () => {
    const props = render(picked('jn 3:16, ps 23'))
    click('Go to Psalms 23')
    click('Remove John 3:16')
    expect(props.onPassage).toHaveBeenCalledWith(props.passages[1])
    expect(props.onRemove).toHaveBeenCalledWith(0)
  })

  it('scrolls once for each request', () => {
    const verse = { ...JOHN_3, verse: 16 }
    render({ target: { verse, n: 1 } })
    render({ target: { verse, n: 1 }, notice: 'Saved' })
    expect(scrolledTo).toEqual(['43.3.16'])
    render({ target: { verse, n: 2 } })
    expect(scrolledTo).toEqual(['43.3.16', '43.3.16'])
  })

  it('shows an error without hiding the text', () => {
    render({ error: 'Could not open John 4: disk gone' })
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('John 4')
    expect(host.querySelectorAll('[data-verse-key]')).toHaveLength(40)
  })

  it('offers the right-click menu, disabled when nothing is selected', () => {
    const open = () =>
      act(() => void host.querySelector('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    render()
    open()
    expect(button('Print…').disabled).toBe(true)
    const props = render(picked('jn 3:16'))
    click('Print…')
    expect(props.onPrint).toHaveBeenCalled()
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/HighlightToolbar.test.tsx tests/renderer/ReadingPane.test.tsx`
Expected: FAIL. `ReadingPane` does not exist, and the toolbar has no custom color.

- [ ] **Step 3: Add the custom color to the highlight toolbar**

Modify `src/renderer/src/control/HighlightToolbar.tsx`:

````diff
--- a/src/renderer/src/control/HighlightToolbar.tsx
+++ b/src/renderer/src/control/HighlightToolbar.tsx
@@ -1,3 +1,4 @@
+import { useState } from 'react'
 import { HIGHLIGHT_COLORS } from './ColorField'
 
 interface Props {
@@ -9,6 +10,7 @@ interface Props {
 }
 
 export function HighlightToolbar({ x, y, onHighlight, onRemove, onClose }: Props) {
+  const [custom, setCustom] = useState('#ffd84a')
   return (
     <div
       className="hl-toolbar"
@@ -34,6 +36,10 @@ export function HighlightToolbar({ x, y, onHighlight, onRemove, onClose }: Props
           onClick={() => onHighlight(color)}
         />
       ))}
+      <input type="color" value={custom} title="Custom color" aria-label="Custom color" onChange={e => setCustom(e.target.value)} />
+      <button type="button" className="btn" onMouseDown={e => e.preventDefault()} onClick={() => onHighlight(custom)}>
+        Apply color
+      </button>
       <button type="button" className="btn" onMouseDown={e => e.preventDefault()} onClick={onRemove}>
         Remove highlight
       </button>
````

- [ ] **Step 4: Write the reading pane**

Create `src/renderer/src/control/ReadingPane.tsx`:

````tsx
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'
import { chapterLabel, nextChapter, prevChapter, type ChapterRef } from '../../../shared/chapters'
import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
import { lookupTarget, pointInRects, type VersePoint } from '../../../shared/strongs'
import type { ReadingText, ReadingViewMode, Theme } from '../../../shared/studyPrefs'
import type { DisplayGroup, RefGroup, VerseRange } from '../../../shared/types'
import { setHighlight } from '../verse/highlights'
import { HighlightToolbar } from './HighlightToolbar'
import { PreviewMenu } from './PreviewMenu'
import { ReadingView } from './ReadingView'
import { pointToVerseOffset, selectionToRanges, verseTextRange } from './selection'
import type { ScrollRequest } from './useReading'

interface Anchor {
  x: number
  y: number
}

const TOOLBAR_WIDTH = 480
const TOOLBAR_HEIGHT = 40
const MENU_WIDTH = 190
const MENU_HEIGHT = 170

interface Props {
  chapter: ChapterRef
  /** The open chapter's verses, or null until they have loaded. */
  group: DisplayGroup | null
  view: ReadingViewMode
  passages: RefGroup[]
  /** The selected verses, one group for each passage. */
  selected: DisplayGroup[]
  text: ReadingText
  theme: Theme
  target: ScrollRequest
  error: string | null
  notice: string | null
  scrollerRef: RefObject<HTMLDivElement | null>
  onView(view: ReadingViewMode): void
  onChapter(chapter: ChapterRef): void
  onPassage(passage: RefGroup): void
  onRemove(i: number): void
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
  /** Words dragged over, for highlighting; [] when nothing is. */
  words: VerseRange[]
  onWords(ranges: VerseRange[]): void
  onHighlight(color: string): void
  onRemoveHighlight(): void
  strongsEnabled: boolean
  strongsMark: VerseRange | null
  onLookup(p: VersePoint): void
  onSaveList(): void
  onSaveText(): void
  onPrint(): void
  onAddRecent(): void
  onClear(): void
}

/** The text node and offset under a screen point. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?(x: number, y: number): Range | null
  }
  const p = doc.caretPositionFromPoint?.(x, y)
  if (p) return { node: p.offsetNode, offset: p.offset }
  const r = doc.caretRangeFromPoint?.(x, y)
  return r ? { node: r.startContainer, offset: r.startOffset } : null
}

export function ReadingPane(props: Props) {
  const { chapter, group, view, passages, selected, text, theme, target, scrollerRef, strongsMark } = props
  const menuRef = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [menu, setMenu] = useState<Anchor | null>(null)

  const groups = view === 'selected' ? selected : group ? [group] : []
  const verses = groups.flatMap(g => g.verses)
  const before = prevChapter(chapter)
  const after = nextChapter(chapter)

  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const v = target.verse
    if (!v) el.scrollTop = 0
    else el.querySelector(`[data-verse-key="${v.bookId}.${v.chapter}.${v.verse}"]`)?.scrollIntoView?.({ block: 'center' })
  }, [target.n, view])

  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [menu])

  // Tint the looked-up word.
  useEffect(() => {
    const el = scrollerRef.current
    const m = strongsMark
    setHighlight(
      'strongs-current',
      el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
    )
  }, [strongsMark, group, selected, view, text, theme])

  useEffect(() => () => {
    setHighlight('strongs-hover', null)
    setHighlight('strongs-current', null)
  }, [])

  // The word under the pointer, only if the pointer is really over it (not nearby blank space).
  const wordUnder = (x: number, y: number) => {
    const root = scrollerRef.current
    const caret = root ? caretAt(x, y) : null
    const p = root && caret ? pointToVerseOffset(root, caret.node, caret.offset) : null
    const found = p ? lookupTarget(verses, p) : null
    if (!root || !p || !found) return null
    const { start, end } = found.kind === 'tagged' ? found.span : found
    const range = verseTextRange(root, `${p.bookId}.${p.chapter}.${p.verse}`, start, end)
    if (!range || !pointInRects(Array.from(range.getClientRects()), x, y)) return null
    return { p, tagged: found.kind === 'tagged', range }
  }

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    if (!props.strongsEnabled || !el) return
    const hit = wordUnder(e.clientX, e.clientY)
    setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
    el.style.cursor = hit?.tagged ? 'pointer' : ''
  }

  const handleMouseUp = (e: ReactMouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection()
    const el = scrollerRef.current
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !el) {
      props.onWords([])
      setAnchor(null)
      // A click (no text dragged) looks up the word under the pointer.
      const hit = e.button === 0 ? wordUnder(e.clientX, e.clientY) : null
      if (hit) props.onLookup(hit.p)
      return
    }
    const range = sel.getRangeAt(0)
    const ranges = selectionToRanges(el, range)
    props.onWords(ranges)
    if (ranges.length === 0) {
      setAnchor(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const below = rect.bottom + 6
    setAnchor({
      x: Math.min(rect.left, Math.max(0, window.innerWidth - TOOLBAR_WIDTH)),
      y: below + TOOLBAR_HEIGHT > window.innerHeight ? rect.top - 6 - TOOLBAR_HEIGHT : below,
    })
  }

  const handleContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    setMenu({
      x: Math.min(e.clientX, Math.max(0, window.innerWidth - MENU_WIDTH)),
      y: Math.min(e.clientY, Math.max(0, window.innerHeight - MENU_HEIGHT)),
    })
  }

  const viewButton = (value: ReadingViewMode, label: string) => (
    <button
      type="button"
      className={view === value ? 'btn btn--primary' : 'btn'}
      aria-pressed={view === value}
      onClick={() => props.onView(value)}
    >
      {label}
    </button>
  )

  return (
    <main className="panel reading-pane">
      <div className="reading-pane__bar">
        <button type="button" className="btn" title="Previous chapter" disabled={!before} onClick={() => before && props.onChapter(before)}>
          ‹ {before && chapterLabel(before)}
        </button>
        <h2 className="reading-pane__title">{view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}</h2>
        {props.notice && <span className="save-notice">{props.notice}</span>}
        <div className="btn-group" role="group" aria-label="View">
          {viewButton('chapter', 'Chapter')}
          {viewButton('selected', 'Selected verses')}
        </div>
        <button type="button" className="btn" title="Next chapter" disabled={!after} onClick={() => after && props.onChapter(after)}>
          {after && chapterLabel(after)} ›
        </button>
      </div>

      {passages.length > 0 && (
        <ul className="passages" aria-label="Selected passages">
          {passages.map((p, i) => (
            <li key={`${i}-${p.label}`}>
              <button type="button" className="link-btn" title={`Go to ${p.label}`} onClick={() => props.onPassage(p)}>
                {p.label}
              </button>
              <button type="button" className="icon-btn" title={`Remove ${p.label}`} onClick={() => props.onRemove(i)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {props.error && (
        <p className="error-text" role="alert">
          {props.error}
        </p>
      )}

      <div
        className="reading-pane__scroll"
        ref={scrollerRef}
        onMouseUp={handleMouseUp}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHighlight('strongs-hover', null)}
        onContextMenu={handleContextMenu}
      >
        {view === 'selected' && selected.length === 0 ? (
          <p className="muted">No verses selected. Type a reference, search, or pick verses in Browse.</p>
        ) : (
          <ReadingView
            groups={groups}
            text={text}
            theme={theme}
            marked={view === 'selected' ? [] : passages}
            headings={view === 'selected'}
            onVerseNumber={props.onVerseNumber}
          />
        )}
      </div>

      {props.words.length > 0 && anchor && (
        <HighlightToolbar
          x={anchor.x}
          y={anchor.y}
          onHighlight={props.onHighlight}
          onRemove={props.onRemoveHighlight}
          onClose={() => {
            setAnchor(null)
            props.onWords([])
          }}
        />
      )}
      {menu && (
        <PreviewMenu
          x={menu.x}
          y={menu.y}
          menuRef={menuRef}
          canSave={passages.length > 0}
          onClose={() => setMenu(null)}
          onSaveList={props.onSaveList}
          onSaveText={props.onSaveText}
          onPrint={props.onPrint}
          onAddRecent={props.onAddRecent}
          onClear={props.onClear}
        />
      )}
    </main>
  )
}
````

Modify `src/renderer/src/control/ReadingView.tsx`:

````diff
--- a/src/renderer/src/control/ReadingView.tsx
+++ b/src/renderer/src/control/ReadingView.tsx
@@ -49,6 +49,8 @@ export function ReadingView({ groups, text, theme, marked, headings, onVerseNumb
                       className="reading__number"
                       title="Select this verse"
                       data-number={`${v.bookId}.${v.chapter}.${v.verse}`}
+                      // Shift+click must not stretch the browser's own text selection.
+                      onMouseDown={e => e.shiftKey && e.preventDefault()}
                       onClick={e => clickNumber(v, e)}
                     >
                       {showChapter ? `${v.chapter}:${v.verse}` : v.verse}
````

Modify `src/renderer/src/control/reading.css`:

````diff
--- a/src/renderer/src/control/reading.css
+++ b/src/renderer/src/control/reading.css
@@ -49,3 +49,61 @@
 .reading__red {
   color: var(--red);
 }
+
+.reading-pane {
+  display: flex;
+  flex-direction: column;
+  min-width: 0;
+  overflow: hidden;
+}
+
+.reading-pane__bar {
+  display: flex;
+  align-items: center;
+  flex-wrap: wrap;
+  gap: 8px;
+}
+
+.reading-pane__title {
+  flex: 1;
+  margin: 0;
+  font-size: 17px;
+  text-align: center;
+}
+
+.reading-pane__scroll {
+  flex: 1;
+  min-height: 0;
+  margin-top: 8px;
+  overflow-y: auto;
+  user-select: text;
+}
+
+.btn-group {
+  display: flex;
+}
+
+.btn-group .btn:first-child {
+  border-radius: 4px 0 0 4px;
+}
+
+.btn-group .btn:last-child {
+  border-left: none;
+  border-radius: 0 4px 4px 0;
+}
+
+.passages {
+  display: flex;
+  flex-wrap: wrap;
+  gap: 4px;
+  max-height: 64px;
+  margin: 8px 0 0;
+  padding: 0;
+  overflow-y: auto;
+  list-style: none;
+}
+
+.passages li {
+  border: 1px solid var(--border);
+  border-radius: 4px;
+}
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (502 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/HighlightToolbar.tsx src/renderer/src/control/ReadingPane.tsx src/renderer/src/control/ReadingView.tsx src/renderer/src/control/reading.css tests/renderer/HighlightToolbar.test.tsx tests/renderer/ReadingPane.test.tsx
git commit -m "feat: reading pane with chapter and selected verses views" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: Study window layout

Puts the pieces together. This is the largest task because the old and new layouts cannot share a window. For now the display still opens at startup and mirrors the selection, the Display section is always shown, and Text style opens the old settings.

**Files:**
- Create: `src/renderer/src/control/Section.tsx`, `src/renderer/src/control/TextStyleDialog.tsx`
- Modify: `src/main/userDb.ts`, `src/renderer/src/control/BrowsePanel.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/ListTabs.tsx`, `src/renderer/src/control/PreviewPanel.tsx`, `src/renderer/src/control/SidePanel.tsx`, `src/renderer/src/control/StrongsPanel.tsx`, `src/renderer/src/control/StylePanel.tsx`, `src/renderer/src/control/control.css`, `src/shared/panels.ts`
- Delete: `src/renderer/src/control/SelectedList.tsx`
- Test (create): `tests/helpers/studyWindow.tsx`, `tests/renderer/Section.test.tsx`, `tests/renderer/StudyWindow.test.tsx`
- Test (modify): `tests/main/userDb.test.ts`, `tests/renderer/BrowsePanel.test.tsx`, `tests/renderer/SearchPanel.test.tsx`, `tests/renderer/StrongsPanel.test.tsx`, `tests/renderer/StylePanel.test.tsx`, `tests/renderer/lists.test.tsx`
- Test (delete): `tests/renderer/BrowseJump.test.tsx`

**Interfaces:**
- Consumes: everything from Tasks 1-4; `scrollTarget` from `src/renderer/src/display/scroll.ts`.
- Produces: `<Section title folded onFold className? />`; `<BrowsePanel index open passages focus onOpen onVerse onWholeChapter />`; `<PreviewPanel groups styles blank info scrollTop onScroll strongs />`; `StrongsPanel` without `collapsed` and `onToggle`; `StylePanel` without highlight props; `ListTab` is `'imported' | 'recent'`; `<TextStyleDialog onClose>` with children (Task 8 changes this); test helpers in `tests/helpers/studyWindow.tsx`: `openStudyWindow(overrides?)`, `closeStudyWindow`, `find`, `all`, `button`, `click`, `type`, `press`, `show`, `title`, `marked`, `passages`.

- [ ] **Step 1: Write the failing tests**

Delete tests for behavior that goes away:

```bash
git rm tests/renderer/BrowseJump.test.tsx
```

Create `tests/helpers/studyWindow.tsx`:

````tsx
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ControlScreen } from '../../src/renderer/src/control/ControlScreen'
import type { ControlApi } from '../../src/shared/api'
import { fakeControlApi } from './fakeControlApi'
import { settle } from './renderHook'

let root: Root | null = null
let host: HTMLElement

/** Opens the whole study window on a fake api. Tests using it must mock useSearch, which needs a real worker. */
export async function openStudyWindow(overrides: Partial<ControlApi> = {}) {
  const api = fakeControlApi(overrides)
  Object.assign(globalThis, {
    __APP_VERSION__: 'test',
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  })
  Element.prototype.scrollTo = () => {}
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  await settle(() => root!.render(<ControlScreen />))
  await settle()
  return api
}

export function closeStudyWindow() {
  act(() => root?.unmount())
  root = null
}

export const find = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)
export const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)]

/** A button by its text or title. */
export const button = (label: string) =>
  (all('button') as HTMLButtonElement[]).find(b => b.textContent?.trim() === label || b.title === label)

export async function click(target: HTMLElement | null | undefined, mods: MouseEventInit = {}) {
  if (!target) throw new Error('Nothing to click')
  await settle(() => target.dispatchEvent(new MouseEvent('click', { bubbles: true, ...mods })))
}

export async function type(selector: string, value: string) {
  const el = find<HTMLInputElement>(selector)!
  await settle(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export async function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body) {
  await settle(() => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })))
}

export const VERSE_BOX = '.ref-input__input'

/** Types a reference in the verse box and shows it. */
export async function show(reference: string) {
  await type(VERSE_BOX, reference)
  await click(button('Show'))
}

export const title = () => find('.reading-pane__title')!.textContent
export const marked = () => all('.reading__verse.is-selected [data-verse-key]').map(e => e.dataset.verseKey)
export const passages = () => all('.passages .link-btn').map(e => e.textContent)
````

Modify `tests/main/userDb.test.ts`:

````diff
--- a/tests/main/userDb.test.ts
+++ b/tests/main/userDb.test.ts
@@ -127,17 +127,17 @@ describe('UserDb panel collapse', () => {
   it('starts expanded and remembers each panel separately across reopening', () => {
     const path = newPath()
     const db = open(path)
-    expect(db.getPanelCollapsed('settings')).toBe(false)
+    expect(db.getPanelCollapsed('find')).toBe(false)
     expect(db.getPanelCollapsed('browse')).toBe(false)
     db.setPanelCollapsed('browse', true)
     db.close()
     opened.pop()
     const again = open(path)
     expect(again.getPanelCollapsed('browse')).toBe(true)
-    expect(again.getPanelCollapsed('settings')).toBe(false)
-    again.setPanelCollapsed('settings', true)
+    expect(again.getPanelCollapsed('find')).toBe(false)
+    again.setPanelCollapsed('find', true)
     again.setPanelCollapsed('browse', false)
-    expect(again.getPanelCollapsed('settings')).toBe(true)
+    expect(again.getPanelCollapsed('find')).toBe(true)
     expect(again.getPanelCollapsed('browse')).toBe(false)
   })
 
@@ -150,18 +150,9 @@ describe('UserDb panel collapse', () => {
     opened.pop()
     const again = open(path)
     expect(again.getPanelCollapsed('strongs')).toBe(true)
-    expect(again.getPanelCollapsed('settings')).toBe(false)
+    expect(again.getPanelCollapsed('find')).toBe(false)
   })
 
-  it('keeps using the existing key for the settings panel', () => {
-    const path = newPath()
-    open(path).close()
-    opened.pop()
-    const raw = new Database(path)
-    raw.prepare("INSERT INTO settings (key, value) VALUES ('rightPanelCollapsed', 'true')").run()
-    raw.close()
-    expect(open(path).getPanelCollapsed('settings')).toBe(true)
-  })
 })
 
 describe('UserDb study window', () => {
````

Modify `tests/renderer/BrowsePanel.test.tsx`:

````diff
--- a/tests/renderer/BrowsePanel.test.tsx
+++ b/tests/renderer/BrowsePanel.test.tsx
@@ -6,9 +6,11 @@ import type { BibleIndex } from '../../src/shared/types'
 import { fakeIndex } from '../helpers/fakeIndex'
 
 const noop = () => {}
+const GENESIS_1 = { bookId: 1, chapter: 1 }
+const JOHN_3 = { bookId: 43, chapter: 3 }
 const JOHN_3_16_18: Passage = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 18, whole: false }
-const render = (passages: Passage[], index: BibleIndex | null = fakeIndex) =>
-  renderToStaticMarkup(<BrowsePanel index={index} passages={passages} jumpSignal={0} onChange={noop} />)
+const render = (passages: Passage[], index: BibleIndex | null = fakeIndex, open = passages.length > 0 ? JOHN_3 : GENESIS_1) =>
+  renderToStaticMarkup(<BrowsePanel index={index} open={open} passages={passages} focus={null} onOpen={noop} onVerse={noop} onWholeChapter={noop} />)
 
 describe('BrowsePanel', () => {
   it('lists all 66 books with a divider between the testaments', () => {
@@ -18,7 +20,7 @@ describe('BrowsePanel', () => {
     expect(out.indexOf('browse-divider')).toBeLessThan(out.indexOf('Matthew'))
   })
 
-  it('starts at Genesis 1 when nothing is shown', () => {
+  it('shows the open chapter', () => {
     const out = render([])
     expect(out).toMatch(/data-book="1" class="browse-item is-current"/)
     expect(out.match(/data-chapter="/g)).toHaveLength(50)
@@ -26,7 +28,7 @@ describe('BrowsePanel', () => {
     expect(out.match(/data-verse="/g)).toHaveLength(31)
   })
 
-  it('opens at the first shown passage and highlights the shown verses', () => {
+  it('highlights the selected verses in the open chapter', () => {
     const out = render([JOHN_3_16_18])
     expect(out).toMatch(/data-book="43" class="browse-item is-current"/)
     expect(out).toMatch(/data-chapter="3" class="browse-item is-current"/)
````

Modify `tests/renderer/SearchPanel.test.tsx`:

````diff
--- a/tests/renderer/SearchPanel.test.tsx
+++ b/tests/renderer/SearchPanel.test.tsx
@@ -33,11 +33,10 @@ const render = (opts: { text?: string; mode?: SearchMode; scope?: SearchScope; s
   )
 
 describe('ListTabs', () => {
-  it('shows the three tabs and marks the active one', () => {
-    const out = renderToStaticMarkup(<ListTabs active="search" onChange={noop} />)
+  it('shows both tabs and marks the active one', () => {
+    const out = renderToStaticMarkup(<ListTabs active="recent" onChange={noop} />)
     expect(out.indexOf('Imported')).toBeLessThan(out.indexOf('Recent'))
-    expect(out.indexOf('Recent')).toBeLessThan(out.indexOf('Search'))
-    expect(out).toMatch(/aria-selected="true" class="list-tab is-active"[^>]*>Search/)
+    expect(out).toMatch(/aria-selected="true" class="list-tab is-active"[^>]*>Recent/)
     expect(out).toMatch(/aria-selected="false" class="list-tab"[^>]*>Imported/)
   })
 })
````

Create `tests/renderer/Section.test.tsx`:

````tsx
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Section } from '../../src/renderer/src/control/Section'

const render = (folded: boolean) =>
  renderToStaticMarkup(
    <Section title="Search" folded={folded} onFold={() => {}}>
      contents
    </Section>,
  )

describe('Section', () => {
  it('shows its contents only when open', () => {
    expect(render(false)).toContain('contents')
    expect(render(false)).toContain('aria-expanded="true"')
    expect(render(true)).not.toContain('contents')
    expect(render(true)).toContain('aria-expanded="false"')
    expect(render(true)).toContain('Search')
  })
})
````

Modify `tests/renderer/StrongsPanel.test.tsx`:

````diff
--- a/tests/renderer/StrongsPanel.test.tsx
+++ b/tests/renderer/StrongsPanel.test.tsx
@@ -15,9 +15,9 @@ import type { StrongsEntry } from '../../src/shared/types'
 const entry = (id: string): StrongsEntry => ({ id, lemma: 'x', xlit: `x${id}`, pron: '', derivation: '', definition: `meaning ${id.slice(1)}`, kjvDef: '' })
 const view = (id: string, context: string | null = null): StrongsView => ({ kind: 'entry', entry: entry(id), context })
 const noop = () => {}
-const render = (state: StrongsState, collapsed = false, onDisplay = false) =>
+const render = (state: StrongsState, onDisplay = false) =>
   renderToStaticMarkup(
-    <StrongsPanel state={state} collapsed={collapsed} onToggle={noop} onLink={noop} onBack={noop} onDisplay={onDisplay} onToggleDisplay={noop} />,
+    <StrongsPanel state={state} onLink={noop} onBack={noop} onDisplay={onDisplay} onToggleDisplay={noop} />,
   )
 
 describe('strongsState', () => {
@@ -49,7 +49,7 @@ describe('strongsState', () => {
 
 describe('StrongsPanel', () => {
   it('invites a click before any lookup', () => {
-    expect(render(INITIAL_STRONGS)).toContain("Click a word in the preview to see its Strong&#x27;s entry.")
+    expect(render(INITIAL_STRONGS)).toContain("Click a word in the text to see its Strong&#x27;s entry.")
   })
 
   it('shows the messages', () => {
@@ -73,17 +73,9 @@ describe('StrongsPanel', () => {
     expect(out).toContain('Greek')
   })
 
-  it('collapses to its bar', () => {
-    const out = render(showLookup(view('H430')), true)
-    expect(out).toContain('strongs-panel--collapsed')
-    expect(out).not.toContain('meaning 430')
-    expect(out).toContain('aria-expanded="false"')
-  })
-
-  it('offers Show on display, checked or not, even when collapsed', () => {
+  it('offers Show on display, checked or not', () => {
     expect(render(INITIAL_STRONGS)).toMatch(/<input type="checkbox"[^>]*\/?>\s*Show on display/)
-    expect(render(INITIAL_STRONGS, false, true)).toMatch(/<input type="checkbox" checked=""[^>]*\/?>\s*Show on display/)
-    expect(render(INITIAL_STRONGS, true, true)).toContain('Show on display')
+    expect(render(INITIAL_STRONGS, true)).toMatch(/<input type="checkbox" checked=""[^>]*\/?>\s*Show on display/)
   })
 })
 
````

Create `tests/renderer/StudyWindow.test.tsx`:

````tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, marked, openStudyWindow, passages, press, show, title, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

describe('reading', () => {
  it('reopens the last chapter with nothing selected', async () => {
    await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, chapter: { bookId: 43, chapter: 3 } }) })
    expect(title()).toBe('John 3')
    expect(marked()).toEqual([])
  })

  it('opens the chapter of a typed verse, marks it, and remembers the chapter', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    expect(title()).toBe('John 3')
    expect(all('[data-verse-key]').length).toBeGreaterThanOrEqual(40)
    expect(marked()).toEqual(['43.3.16'])
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ chapter: { bookId: 43, chapter: 3 } }))
    expect(api.addRecent).toHaveBeenCalledWith('jn 3:16')
  })

  it('moves between chapters without changing the selection', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
    expect(passages()).toEqual(['John 3:16'])
    await click(button('Go to John 3:16'))
    expect(title()).toBe('John 3')
  })

  it('leaves the chapter open when a passage is removed or Esc clears everything', async () => {
    await openStudyWindow()
    await show('jn 3:16, ps 23')
    await click(button('Remove John 3:16'))
    expect(passages()).toEqual(['Psalms 23'])
    expect(title()).toBe('John 3')
    await press('Escape')
    expect(passages()).toEqual([])
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('')
    expect(title()).toBe('John 3')
  })

  it('goes back to Chapter view when a chapter is opened', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Selected verses'))
    expect(title()).toBe('Selected verses')
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
  })

  it('changes the reading size with Ctrl + and Ctrl -, not the display', async () => {
    const api = await openStudyWindow()
    await press('=', { ctrlKey: true })
    expect(find('.reading')!.style.fontSize).toBe('20px')
    expect(api.setStyles).not.toHaveBeenCalled()
  })
})

describe('finding verses', () => {
  it('reads a book or chapter clicked in Browse without selecting it', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(find('[data-book="19"]'))
    expect(title()).toBe('Psalms 1')
    await click(find('[data-chapter="23"]'))
    expect(title()).toBe('Psalms 23')
    expect(passages()).toEqual(['John 3:16'])
  })

  it('selects verses in Browse and by verse number, with one shared Shift anchor', async () => {
    await openStudyWindow()
    await show('jn 3:1')
    await click(find('[data-verse="16"]'))
    await click(find('[data-number="43.3.18"]'), { shiftKey: true })
    expect(passages()).toEqual(['John 3:16-18'])
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('Joh 3:16-18')
  })

  it('stays in the open chapter while adding verses', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(find('[data-book="19"]'))
    await click(find('[data-verse="2"]'), { ctrlKey: true })
    expect(passages()).toEqual(['John 3:16', 'Psalms 1:2'])
    expect(title()).toBe('Psalms 1')
  })

  it('selects a whole chapter with a double-click', async () => {
    await openStudyWindow()
    await settle(() => find('[data-chapter="2"]')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(passages()).toEqual(['Genesis 2'])
  })

  it('opens a search result in its chapter', async () => {
    await openStudyWindow()
    await click(find('.search-hit'))
    expect(title()).toBe('Psalms 23')
    expect(marked()).toEqual(['19.23.2'])
  })

  it('keeps the selection and says so when verses cannot be loaded', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await show('ps 23')
    expect(passages()).toEqual(['John 3:16'])
    expect(find('[role="alert"]')!.textContent).toContain('disk gone')
  })
})

describe('columns and sections', () => {
  it('folds and remembers each one', async () => {
    const api = await openStudyWindow()
    await click(button('Hide Find'))
    expect(find('[aria-label="Browse"]')).toBeNull()
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('find', true)
    await click(button('Show Find'))
    await click(button('\u25be Browse'))
    expect(find('[data-book]')).toBeNull()
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('browse', true)
  })

  it('opens a folded column and section for Ctrl+F and for ?words', async () => {
    await openStudyWindow({ getPanelCollapsed: async () => true })
    expect(find('.search__input')).toBeNull()
    await press('f', { ctrlKey: true })
    expect(find('.search__input')).not.toBeNull()
    await type(VERSE_BOX, '?still waters')
    await click(button('Show'))
    expect(find<HTMLInputElement>('.search__input')!.value).toBe('still waters')
  })

  it('closes only the Text style window on Esc', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await click(button('Text style'))
    expect(find('[aria-label="Text style"]')).not.toBeNull()
    await press('Escape')
    expect(find('[aria-label="Text style"]')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
  })
})
````

Modify `tests/renderer/StylePanel.test.tsx`:

````diff
--- a/tests/renderer/StylePanel.test.tsx
+++ b/tests/renderer/StylePanel.test.tsx
@@ -5,7 +5,7 @@ import { StylePanel } from '../../src/renderer/src/control/StylePanel'
 import { DEFAULT_STYLES } from '../../src/shared/styles'
 
 const noop = () => {}
-const render = (hasSelection: boolean, fonts = ['Arial', 'Georgia']) =>
+const render = (fonts = ['Arial', 'Georgia']) =>
   renderToStaticMarkup(
     <StylePanel
       styles={DEFAULT_STYLES}
@@ -13,9 +13,6 @@ const render = (hasSelection: boolean, fonts = ['Arial', 'Georgia']) =>
       onChange={noop}
       blank={false}
       onToggleBlank={noop}
-      hasSelection={hasSelection}
-      onHighlight={noop}
-      onRemoveHighlight={noop}
     />,
   )
 
@@ -41,20 +38,13 @@ describe('fontOptions', () => {
 
 describe('StylePanel', () => {
   it('shows every style section and the current scale', () => {
-    const out = render(false)
+    const out = render()
     for (const text of ['All headings', 'All verse text', 'Jesus&#x27; words', 'Verse numbers', 'Background', 'A−', 'A+', '100%', 'Blank']) {
       expect(out).toContain(text)
     }
   })
 
-  it('disables highlight tools until words are selected', () => {
-    expect(render(false)).toContain('Select words in the preview first.')
-    expect(render(false)).toMatch(/<button[^>]*disabled=""[^>]*>Remove highlight/)
-    expect(render(true)).toContain('Pick a color for the selected words.')
-    expect(render(true)).not.toMatch(/<button[^>]*disabled=""[^>]*>Remove highlight/)
-  })
-
   it('shows a missing saved font', () => {
-    expect(render(false, ['Arial'])).toContain('Georgia (missing)')
+    expect(render(['Arial'])).toContain('Georgia (missing)')
   })
 })
````

Replace the whole of `tests/renderer/lists.test.tsx`:

````tsx
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RecentList } from '../../src/renderer/src/control/RecentList'

describe('RecentList', () => {
  it('lists recent inputs', () => {
    const out = renderToStaticMarkup(
      <RecentList items={['jn 3:16', 'ps 23']} selected={[]} onClick={() => {}} onContext={() => {}} onDelete={() => {}} onClear={() => {}} />,
    )
    expect(out).toContain('jn 3:16')
    expect(out).toContain('ps 23')
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/main/userDb.test.ts tests/renderer/BrowsePanel.test.tsx tests/renderer/SearchPanel.test.tsx tests/renderer/Section.test.tsx tests/renderer/StrongsPanel.test.tsx tests/renderer/StudyWindow.test.tsx tests/renderer/StylePanel.test.tsx tests/renderer/lists.test.tsx`
Expected: FAIL. `Section` does not exist, the window has no reading pane, and the changed panels still have their old props.

- [ ] **Step 3: Write the section and the dialog**

Create `src/renderer/src/control/Section.tsx`:

````tsx
import type { ReactNode } from 'react'

interface Props {
  title: string
  className?: string
  folded: boolean
  onFold(folded: boolean): void
  children: ReactNode
}

const OPEN = '\u25be'
const FOLDED = '\u25b8'

/** One folding part of a side column. Open sections share the column's height. */
export function Section({ title, className = '', folded, onFold, children }: Props) {
  return (
    <section className={`section ${className}${folded ? '' : ' section--open'}`} aria-label={title}>
      <h3 className="section__head">
        <button type="button" aria-expanded={!folded} onClick={() => onFold(!folded)}>
          {folded ? FOLDED : OPEN} {title}
        </button>
      </h3>
      {!folded && <div className="section__body">{children}</div>}
    </section>
  )
}
````

Create `src/renderer/src/control/TextStyleDialog.tsx`:

````tsx
import { useEffect, type ReactNode } from 'react'

interface Props {
  onClose(): void
  children: ReactNode
}

export function TextStyleDialog({ onClose, children }: Props) {
  // Runs before the study window's own key handler, so Esc only closes this dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Text style">
      <div className="help-panel text-style">
        <h2>Text style</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close text style" autoFocus onClick={onClose}>
          ✕
        </button>
        {children}
      </div>
    </div>
  )
}
````

- [ ] **Step 4: Reshape the panels**

`BrowsePanel` no longer remembers a book, chapter or Shift anchor: the reading pane and `useSelection` own those. `PreviewPanel` loses lookup, highlighting and the menu.

Modify `src/main/userDb.ts`:

````diff
--- a/src/main/userDb.ts
+++ b/src/main/userDb.ts
@@ -49,9 +49,7 @@ function connect(path: string): Database.Database {
   }
 }
 
-// "settings" keeps its original key so existing saved choices survive.
 const PANEL_KEYS: Record<PanelName, string> = {
-  settings: 'rightPanelCollapsed',
   find: 'findColumnCollapsed',
   study: 'studyColumnCollapsed',
   browse: 'browseSectionCollapsed',
````

Modify `src/renderer/src/control/BrowsePanel.tsx`:

````diff
--- a/src/renderer/src/control/BrowsePanel.tsx
+++ b/src/renderer/src/control/BrowsePanel.tsx
@@ -1,11 +1,11 @@
-import { Fragment, useEffect, useRef, useState, type MouseEvent } from 'react'
+import { Fragment, useEffect, useRef, type MouseEvent } from 'react'
 import { BOOKS, bookById } from '../../../shared/books'
+import type { ChapterRef } from '../../../shared/chapters'
 import {
   isSelected,
-  pickerClick,
   selectedBooks,
   selectedChapters,
-  wholeChapter,
+  type ClickMods,
   type Passage,
   type VerseRef,
 } from '../../../shared/pickerSelection'
@@ -18,64 +18,35 @@ const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
 
 interface Props {
   index: BibleIndex | null
+  /** The chapter open in the reading pane. */
+  open: ChapterRef
   passages: Passage[]
-  /** Changes whenever verses were shown some other way; the picker then jumps to them. */
-  jumpSignal: number
-  onChange(passages: Passage[]): void
+  /** The verse the reading pane was last asked to show, kept in view here too. */
+  focus: VerseRef | null
+  onOpen(chapter: ChapterRef): void
+  onVerse(verse: VerseRef, mods: ClickMods): void
+  onWholeChapter(chapter: ChapterRef): void
 }
 
-export function BrowsePanel({ index, passages, jumpSignal, onChange }: Props) {
-  const [bookId, setBookId] = useState(() => passages[0]?.bookId ?? 1)
-  const [chapter, setChapter] = useState(() => passages[0]?.startChapter ?? 1)
-  const [anchor, setAnchor] = useState<VerseRef | null>(null)
+export function BrowsePanel({ index, open, passages, focus, onOpen, onVerse, onWholeChapter }: Props) {
+  const { bookId, chapter } = open
   const rootRef = useRef<HTMLDivElement>(null)
-  const chaptersRef = useRef<HTMLUListElement>(null)
-  const versesRef = useRef<HTMLUListElement>(null)
 
-  // Intentionally reads `passages` from the render in which jumpSignal changed:
-  // the parent bumps the signal only after the shown list has been updated.
-  useEffect(() => {
-    setAnchor(null)
-    const first = passages[0]
-    if (first) {
-      setBookId(first.bookId)
-      setChapter(first.startChapter)
-    }
-  }, [jumpSignal])
-
-  // Keep the current book/chapter (and the first selected verse) visible after a jump or a click.
+  // Keep the open book and chapter, and the verse asked for, in view.
   useEffect(() => {
     const el = rootRef.current
-    if (!el) return
-    if (chaptersRef.current && chapter === 1) chaptersRef.current.scrollTop = 0
-    el.querySelector('[data-book].is-current')?.scrollIntoView?.({ block: 'nearest' })
-    el.querySelector('[data-chapter].is-current')?.scrollIntoView?.({ block: 'nearest' })
-    const firstSelected = el.querySelector('[data-verse].is-selected')
-    if (firstSelected) firstSelected.scrollIntoView?.({ block: 'nearest' })
-    else if (versesRef.current) versesRef.current.scrollTop = 0
-  }, [bookId, chapter, jumpSignal])
+    const show = (selector: string) => el?.querySelector(selector)?.scrollIntoView?.({ block: 'nearest' })
+    show('[data-book].is-current')
+    show('[data-chapter].is-current')
+    const inChapter = focus && focus.bookId === bookId && focus.chapter === chapter
+    show(`[data-verse="${inChapter ? focus.verse : 1}"]`)
+  }, [bookId, chapter, focus, index])
 
   const markedBooks = selectedBooks(passages)
   const markedChapters = selectedChapters(passages, bookId)
 
-  const pickBook = (id: number) => {
-    setBookId(id)
-    setChapter(1)
-  }
-
-  const showChapter = (c: number) => {
-    if (!index) return
-    setAnchor(null)
-    onChange([wholeChapter(bookId, c, index)])
-  }
-
-  const clickVerse = (verse: number, e: MouseEvent) => {
-    if (!index) return
-    const mods = { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }
-    const result = pickerClick(passages, { bookId, chapter, verse }, mods, anchor, index)
-    setAnchor(result.anchor)
-    onChange(result.passages)
-  }
+  const clickVerse = (verse: number, e: MouseEvent) =>
+    onVerse({ bookId, chapter, verse }, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })
 
   return (
     <div className="browse" ref={rootRef}>
@@ -89,7 +60,7 @@ export function BrowsePanel({ index, passages, jumpSignal, onChange }: Props) {
                   type="button"
                   data-book={b.id}
                   className={b.id === bookId ? 'browse-item is-current' : 'browse-item'}
-                  onClick={() => pickBook(b.id)}
+                  onClick={() => onOpen({ bookId: b.id, chapter: 1 })}
                 >
                   {b.name}
                   {markedBooks.has(b.id) && <span className="browse-mark">{MARK}</span>}
@@ -103,7 +74,7 @@ export function BrowsePanel({ index, passages, jumpSignal, onChange }: Props) {
 
       <div className="browse__col">
         <h4 className="browse__head">Chapters</h4>
-        <ul className="browse__list" ref={chaptersRef}>
+        <ul className="browse__list">
           {!index ? (
             <li className="muted browse__loading">{LOADING}</li>
           ) : (
@@ -113,9 +84,9 @@ export function BrowsePanel({ index, passages, jumpSignal, onChange }: Props) {
                   type="button"
                   data-chapter={c}
                   className={c === chapter ? 'browse-item is-current' : 'browse-item'}
-                  title="Double-click to show the whole chapter"
-                  onClick={() => setChapter(c)}
-                  onDoubleClick={() => showChapter(c)}
+                  title="Click to read; double-click to select the whole chapter"
+                  onClick={() => onOpen({ bookId, chapter: c })}
+                  onDoubleClick={() => onWholeChapter({ bookId, chapter: c })}
                 >
                   {c}
                   {markedChapters.has(c) && <span className="browse-mark">{MARK}</span>}
@@ -128,7 +99,7 @@ export function BrowsePanel({ index, passages, jumpSignal, onChange }: Props) {
 
       <div className="browse__col">
         <h4 className="browse__head">Verses</h4>
-        <ul className="browse__list" ref={versesRef}>
+        <ul className="browse__list">
           {!index ? (
             <li className="muted browse__loading">{LOADING}</li>
           ) : (
````

Modify `src/renderer/src/control/ListTabs.tsx`:

````diff
--- a/src/renderer/src/control/ListTabs.tsx
+++ b/src/renderer/src/control/ListTabs.tsx
@@ -1,9 +1,8 @@
-export type ListTab = 'imported' | 'recent' | 'search'
+export type ListTab = 'imported' | 'recent'
 
 const TABS: { id: ListTab; label: string }[] = [
   { id: 'imported', label: 'Imported' },
   { id: 'recent', label: 'Recent' },
-  { id: 'search', label: 'Search' },
 ]
 
 interface Props {
````

Replace the whole of `src/renderer/src/control/PreviewPanel.tsx`:

````tsx
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Styles } from '../../../shared/styles'
import type { DisplayGroup, DisplayInfo, DisplayStrongs, ScrollCommand } from '../../../shared/types'
import { DisplayLayout } from '../verse/DisplayLayout'
import { setHighlight } from '../verse/highlights'
import { verseTextRange } from './selection'

interface Size {
  width: number
  height: number
}

/** Room kept beside the preview for its scrollbar (bar width + gap). */
const BAR_SPACE = 20
/** How long after the user moves the scrollbar before display reports may move it again. */
const BAR_HOLD_MS = 300

interface Props {
  groups: DisplayGroup[]
  styles: Styles
  blank: boolean
  info: DisplayInfo
  scrollTop: number
  onScroll(cmd: ScrollCommand): void
  /** The Strong's entry the display shows in its band (mirrored here). */
  strongs: DisplayStrongs | null
}

export function previewScale(panel: Size, display: Size): number {
  if (!panel.width || !panel.height || !display.width || !display.height) return 0
  return Math.min(panel.width / display.width, panel.height / display.height)
}

/** A small live picture of the display. The wheel and the scrollbar scroll the display itself. */
export function PreviewPanel({
  groups,
  styles,
  blank,
  info,
  scrollTop,
  onScroll,
  strongs,
}: Props) {
  const outer = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const versesEl = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<Size>({ width: 0, height: 0 })
  const bar = useRef<HTMLDivElement>(null)
  const [content, setContent] = useState({ scroll: 0, client: 0 })
  const barLastSet = useRef(0)
  const barUserAt = useRef(0)
  const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const el = outer.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      setPanel({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (versesEl.current) versesEl.current.scrollTop = scrollTop
  }, [scrollTop, groups, strongs])

  // Measure the verses area so the scrollbar beside the preview matches it.
  useLayoutEffect(() => {
    const el = versesEl.current
    if (!el) return
    const measure = () =>
      setContent(c =>
        c.scroll === el.scrollHeight && c.client === el.clientHeight ? c : { scroll: el.scrollHeight, client: el.clientHeight },
      )
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [groups, strongs, styles, blank, info])

  const k = previewScale({ width: Math.max(0, panel.width - BAR_SPACE), height: panel.height }, info)

  // Keep the scrollbar where the display is (unless the user is moving it right now).
  // Reads the latest values from a ref, since it also runs later from a timer.
  const barTarget = useRef(0)
  barTarget.current = scrollTop * k
  const syncBar = () => {
    const el = bar.current
    if (!el || Date.now() - barUserAt.current < BAR_HOLD_MS) return
    el.scrollTop = barTarget.current
    barLastSet.current = el.scrollTop
  }
  useEffect(syncBar)
  useEffect(() => () => {
    if (barTimer.current) clearTimeout(barTimer.current)
  }, [])

  const handleBarScroll = () => {
    const el = bar.current
    if (!el || k <= 0 || Math.abs(el.scrollTop - barLastSet.current) < 1) return
    barUserAt.current = Date.now()
    onScroll({ kind: 'to', px: el.scrollTop / k })
    if (barTimer.current) clearTimeout(barTimer.current)
    barTimer.current = setTimeout(syncBar, BAR_HOLD_MS)
  }
  const scrollable = content.scroll > content.client + 1

  // Tint the looked-up word, as the display does.
  useEffect(() => {
    const m = strongs?.mark
    setHighlight(
      'strongs-preview',
      viewport.current && m && !blank ? verseTextRange(viewport.current, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
    )
  }, [strongs, groups, blank, styles])

  useEffect(() => () => setHighlight('strongs-preview', null), [])

  return (
    <div
      className="preview"
      ref={outer}
      onWheel={e => onScroll({ kind: 'by', px: e.deltaY / Math.max(k, 0.1) })}
    >
      <div className="preview__stage">
        <div className="preview__frame" style={{ width: info.width * k, height: info.height * k }}>
          <div
            className="preview__viewport"
            ref={viewport}
            style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
          >
            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} versesRef={versesEl} />
          </div>
        </div>
        <div
          className="preview__scrollbar"
          ref={bar}
          title="Scroll the display"
          style={{ height: content.client * k, visibility: scrollable ? 'visible' : 'hidden' }}
          onScroll={handleBarScroll}
          onWheel={e => e.stopPropagation()}
        >
          <div className="preview__scrollbar-track" style={{ height: content.scroll * k }} />
        </div>
      </div>
    </div>
  )
}
````

```bash
git rm src/renderer/src/control/SelectedList.tsx
```

Modify `src/renderer/src/control/SidePanel.tsx`:

````diff
--- a/src/renderer/src/control/SidePanel.tsx
+++ b/src/renderer/src/control/SidePanel.tsx
@@ -28,6 +28,7 @@ export function SidePanel({ side, label, className, collapsed, onToggle, childre
       >
         {collapsed ? showArrow : hideArrow}
       </button>
+      <h2 className="panel__name">{label}</h2>
       {!collapsed && children}
     </aside>
   )
````

Modify `src/renderer/src/control/StrongsPanel.tsx`:

````diff
--- a/src/renderer/src/control/StrongsPanel.tsx
+++ b/src/renderer/src/control/StrongsPanel.tsx
@@ -3,8 +3,6 @@ import { StrongsEntryView } from './StrongsEntryView'
 
 interface Props {
   state: StrongsState
-  collapsed: boolean
-  onToggle(): void
   onLink(id: string): void
   onBack(): void
   onDisplay: boolean
@@ -12,14 +10,12 @@ interface Props {
 }
 
 const DOT = '\u00b7'
-const OPEN = '\u25be'
-const CLOSED = '\u25b4'
 
 function body(state: StrongsState, onLink: (id: string) => void) {
   const v = state.view
   switch (v.kind) {
     case 'empty':
-      return <p className="muted">Click a word in the preview to see its Strong&apos;s entry.</p>
+      return <p className="muted">Click a word in the text to see its Strong&apos;s entry.</p>
     case 'unavailable':
       return <p className="muted">Strong&apos;s data not installed {'\u2014'} run npm run import-strongs.</p>
     case 'untagged':
@@ -31,21 +27,12 @@ function body(state: StrongsState, onLink: (id: string) => void) {
   }
 }
 
-export function StrongsPanel({ state, collapsed, onToggle, onLink, onBack, onDisplay, onToggleDisplay }: Props) {
+export function StrongsPanel({ state, onLink, onBack, onDisplay, onToggleDisplay }: Props) {
   const v = state.view
   return (
-    <section className={`strongs-panel${collapsed ? ' strongs-panel--collapsed' : ''}`}>
+    <div className="strongs-panel">
       <div className="strongs-panel__bar">
-        <button
-          type="button"
-          className="link-btn strongs-panel__toggle"
-          aria-expanded={!collapsed}
-          title={collapsed ? "Show Strong's" : "Hide Strong's"}
-          onClick={onToggle}
-        >
-          {collapsed ? CLOSED : OPEN} Strong&apos;s
-        </button>
-        {!collapsed && v.kind === 'entry' && (
+        {v.kind === 'entry' && (
           <span className="strongs-panel__title">
             {`${v.entry.id} ${DOT} ${v.entry.id.startsWith('H') ? 'Hebrew' : 'Greek'}`}
             {v.context && ` ${DOT} ${v.context}`}
@@ -54,13 +41,13 @@ export function StrongsPanel({ state, collapsed, onToggle, onLink, onBack, onDis
         <label className="strongs-panel__display" title="Also show the entry on the display, under the verses">
           <input type="checkbox" checked={onDisplay} onChange={e => { onToggleDisplay(e.target.checked); e.currentTarget.blur() }} /> Show on display
         </label>
-        {!collapsed && state.back.length > 0 && (
+        {state.back.length > 0 && (
           <button type="button" className="btn strongs-panel__back" onClick={onBack}>
             Back
           </button>
         )}
       </div>
-      {!collapsed && <div className="strongs-panel__body">{body(state, onLink)}</div>}
-    </section>
+      <div className="strongs-panel__body">{body(state, onLink)}</div>
+    </div>
   )
 }
````

Modify `src/renderer/src/control/StylePanel.tsx`:

````diff
--- a/src/renderer/src/control/StylePanel.tsx
+++ b/src/renderer/src/control/StylePanel.tsx
@@ -1,6 +1,6 @@
 import { useEffect, useState } from 'react'
 import { stepScale, type Styles, type TextStyle } from '../../../shared/styles'
-import { ColorField, HIGHLIGHT_COLORS } from './ColorField'
+import { ColorField } from './ColorField'
 import { FontSelect } from './FontSelect'
 
 interface Props {
@@ -9,9 +9,6 @@ interface Props {
   onChange(styles: Styles): void
   blank: boolean
   onToggleBlank(): void
-  hasSelection: boolean
-  onHighlight(color: string): void
-  onRemoveHighlight(): void
 }
 
 function SizeField({ value, onChange }: { value: number; onChange(size: number): void }) {
@@ -36,8 +33,7 @@ function SizeField({ value, onChange }: { value: number; onChange(size: number):
   )
 }
 
-export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank, hasSelection, onHighlight, onRemoveHighlight }: Props) {
-  const [customHighlight, setCustomHighlight] = useState(HIGHLIGHT_COLORS[0])
+export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank }: Props) {
   const set = (patch: Partial<Styles>) => onChange({ ...styles, ...patch })
   const setHeading = (patch: Partial<Styles['heading']>) => set({ heading: { ...styles.heading, ...patch } })
   const setVerse = (patch: Partial<TextStyle>) => set({ verse: { ...styles.verse, ...patch } })
@@ -47,11 +43,11 @@ export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank, hasS
       <section>
         <h3 className="panel__title">Display</h3>
         <div className="button-row">
-          <button type="button" className="btn" title="Smaller (Ctrl −)" onClick={() => set({ scale: stepScale(styles.scale, -1) })}>
+          <button type="button" className="btn" title="Smaller" onClick={() => set({ scale: stepScale(styles.scale, -1) })}>
             A−
           </button>
           <span className="scale-value">{Math.round(styles.scale * 100)}%</span>
-          <button type="button" className="btn" title="Bigger (Ctrl +)" onClick={() => set({ scale: stepScale(styles.scale, 1) })}>
+          <button type="button" className="btn" title="Bigger" onClick={() => set({ scale: stepScale(styles.scale, 1) })}>
             A+
           </button>
           <button type="button" className={`btn${blank ? ' btn--active' : ''}`} title="Blank the display (B)" onClick={onToggleBlank}>
@@ -106,33 +102,6 @@ export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank, hasS
           onChange={color => set({ verseNumbers: { ...styles.verseNumbers, color } })}
         />
       </section>
-
-      <section>
-        <h3 className="panel__title">Highlight</h3>
-        <p className="muted">{hasSelection ? 'Pick a color for the selected words.' : 'Select words in the preview first.'}</p>
-        <div className="swatches">
-          {HIGHLIGHT_COLORS.map(c => (
-            <button
-              key={c}
-              type="button"
-              className="swatch"
-              style={{ background: c }}
-              title={c}
-              disabled={!hasSelection}
-              onClick={() => onHighlight(c)}
-            />
-          ))}
-        </div>
-        <div className="button-row">
-          <input type="color" value={customHighlight} title="Custom color" onChange={e => setCustomHighlight(e.target.value)} />
-          <button type="button" className="btn" disabled={!hasSelection} onClick={() => onHighlight(customHighlight)}>
-            Apply color
-          </button>
-          <button type="button" className="btn" disabled={!hasSelection} onClick={onRemoveHighlight}>
-            Remove highlight
-          </button>
-        </div>
-      </section>
     </div>
   )
 }
````

Modify `src/shared/panels.ts`:

````diff
--- a/src/shared/panels.ts
+++ b/src/shared/panels.ts
@@ -1,5 +1,5 @@
-/** Everything that folds: "find" and "study" are columns, "settings" is the old right panel, the rest are sections. */
-export const PANEL_NAMES = ['settings', 'find', 'study', 'browse', 'search', 'lists', 'strongs', 'display'] as const
+/** Everything that folds: "find" and "study" are columns, the rest are sections. */
+export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'display'] as const
 export type PanelName = (typeof PANEL_NAMES)[number]
 
 export const isPanelName = (x: unknown): x is PanelName => (PANEL_NAMES as readonly unknown[]).includes(x)
````

- [ ] **Step 5: Rebuild the window**

Modify `src/renderer/src/control/ControlScreen.tsx`:

````diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -1,15 +1,19 @@
-import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
+import { useEffect, useMemo, useRef, useState } from 'react'
 import type { ControlApi } from '../../../shared/api'
 import { bookById } from '../../../shared/books'
+import type { ChapterRef } from '../../../shared/chapters'
 import { toVerseList, toVerseText } from '../../../shared/exportVerses'
 import { EMPTY_SELECTION, clickSelection, contextSelection, joinSelected, type ListSelection } from '../../../shared/listSelection'
 import { parseReferences } from '../../../shared/parser'
+import { toReferenceText, type ClickMods, type VerseRef } from '../../../shared/pickerSelection'
 import { buildPrintHtml } from '../../../shared/printHtml'
 import { DEFAULT_SEARCH_PREFS, hitReference, parseSearchPrefix, type SearchPrefs, type SearchQuery } from '../../../shared/search'
-import { toReferenceText, type Passage } from '../../../shared/pickerSelection'
 import { lookupTarget, type VersePoint } from '../../../shared/strongs'
-import { stepScale, type Styles } from '../../../shared/styles'
-import type { DisplayGroup, DisplayInfo, RefError, RefGroup, VerseRange } from '../../../shared/types'
+import { DEFAULT_STUDY_PREFS, stepReadingSize } from '../../../shared/studyPrefs'
+import type { Styles } from '../../../shared/styles'
+import { themeVars } from '../../../shared/theme'
+import type { DisplayInfo, RefError, RefGroup, ScrollCommand, VerseRange } from '../../../shared/types'
+import { scrollTarget } from '../display/scroll'
 import { BrowsePanel } from './BrowsePanel'
 import './control.css'
 import { ExportPanel } from './ExportPanel'
@@ -19,27 +23,37 @@ import { keyToAction } from './keys'
 import { ListTabs, type ListTab } from './ListTabs'
 import { MonitorSelect } from './MonitorSelect'
 import { PreviewPanel } from './PreviewPanel'
+import { ReadingPane } from './ReadingPane'
 import { RecentList } from './RecentList'
 import { ReferenceInput } from './ReferenceInput'
-import type { ClickMods } from './SelectableList'
 import { SearchPanel } from './SearchPanel'
-import { SelectedList } from './SelectedList'
+import { Section } from './Section'
 import { SidePanel } from './SidePanel'
 import { StrongsPanel } from './StrongsPanel'
 import { displayStrongs, followLink, goBack, INITIAL_STRONGS, showLookup, type StrongsState, type StrongsView } from './strongsState'
 import { StylePanel } from './StylePanel'
+import { TextStyleDialog } from './TextStyleDialog'
 import { useBibleIndex } from './useBibleIndex'
+import { useReading } from './useReading'
 import { useSearch } from './useSearch'
+import { useSelection } from './useSelection'
+import { usePanels, useStudyPrefs } from './useStudyPrefs'
 
 const api = () => window.bible.control
+/** Matches line-height in reading.css. */
+const READING_LINE_HEIGHT = 1.6
 const subscribeExportProgress: ControlApi['onExportProgress'] = cb => api().onExportProgress(cb)
 
 export function ControlScreen() {
   const index = useBibleIndex()
   const [input, setInput] = useState('')
   const [errors, setErrors] = useState<RefError[]>([])
-  const [refGroups, setRefGroups] = useState<RefGroup[]>([])
-  const [groups, setGroups] = useState<DisplayGroup[]>([])
+  const selection = useSelection(index)
+  const reading = useReading(index)
+  const { prefs: savedPrefs, update: updatePrefs } = useStudyPrefs()
+  const prefs = savedPrefs ?? DEFAULT_STUDY_PREFS
+  const { folded, fold } = usePanels()
+  const paneRef = useRef<HTMLDivElement>(null)
   const [blank, setBlank] = useState(false)
   const [recent, setRecent] = useState<string[]>([])
   const [imported, setImported] = useState<string[]>([])
@@ -60,18 +74,14 @@ export function ControlScreen() {
   })
   const [helpOpen, setHelpOpen] = useState(false)
   const [exportOpen, setExportOpen] = useState(false)
-  const [panelCollapsed, setPanelCollapsed] = useState(false)
-  const [browseCollapsed, setBrowseCollapsed] = useState(false)
-  // Bumped whenever verses are shown some way other than the picker, so the picker jumps to them.
-  const [browseJump, setBrowseJump] = useState(0)
+  const [styleOpen, setStyleOpen] = useState(false)
   const [strongsAvailable, setStrongsAvailable] = useState(false)
   const [strongs, setStrongs] = useState<StrongsState>(INITIAL_STRONGS)
-  const [strongsCollapsed, setStrongsCollapsed] = useState(false)
   const [strongsMark, setStrongsMark] = useState<VerseRange | null>(null)
   const [strongsOnDisplay, setStrongsOnDisplay] = useState(false)
   const shownStrongs = useMemo(() => displayStrongs(strongs, strongsOnDisplay, strongsMark), [strongs, strongsOnDisplay, strongsMark])
   const [scrollTop, setScrollTop] = useState(0)
-  const [selection, setSelection] = useState<VerseRange[]>([])
+  const [words, setWords] = useState<VerseRange[]>([])
   const [saveNotice, setSaveNotice] = useState<string | null>(null)
   const saveNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
   const [listTab, setListTab] = useState<ListTab>('imported')
@@ -95,91 +105,109 @@ export function ControlScreen() {
     void a.listImported().then(setImported)
     void a.listFonts().then(setFonts)
     void a.getDisplayInfo().then(setInfo)
-    void a.getPanelCollapsed('settings').then(setPanelCollapsed)
-    void a.getPanelCollapsed('browse').then(setBrowseCollapsed)
     void a.hasStrongs().then(setStrongsAvailable)
-    void a.getPanelCollapsed('strongs').then(setStrongsCollapsed)
     void a.getStrongsOnDisplay().then(setStrongsOnDisplay)
     const offs = [a.onDisplayInfo(setInfo), a.onScrollPos(setScrollTop)]
     return () => offs.forEach(off => off())
   }, [])
 
+  // Reopen the last chapter read.
+  const ready = index !== null && savedPrefs !== null
+  useEffect(() => {
+    if (ready) reading.open(prefs.chapter)
+  }, [ready])
+  useEffect(() => {
+    if (reading.group) updatePrefs({ chapter: reading.chapter })
+  }, [reading.chapter])
+
   // The one place the display is told what to show: verses, blank, and the Strong's band.
   useEffect(() => {
-    api().present({ groups, blank, strongs: shownStrongs })
-  }, [groups, blank, shownStrongs])
+    api().present({ groups: selection.groups, blank, strongs: shownStrongs })
+  }, [selection.groups, blank, shownStrongs])
 
   // New results invalidate the old selection.
   useEffect(() => setSearchSel(EMPTY_SELECTION), [search.hits])
 
-  // Opening the Search tab retries loading the Bible text if it failed.
+  // Opening the Search section retries loading the Bible text if it failed.
+  const searchHidden = folded.find || folded.search
   useEffect(() => {
-    if (listTab === 'search' && search.status === 'unavailable') search.retry()
-  }, [listTab])
-
-  const present = useCallback(async (next: RefGroup[]) => {
-    const loaded = await api().loadGroups(next)
-    setRefGroups(next)
-    setGroups(loaded)
-    setStrongsMark(null) // new verses: the looked-up word is no longer shown
-    setSelection([])
-  }, [])
+    if (!searchHidden && search.status === 'unavailable') search.retry()
+  }, [searchHidden])
+
+  const openAt = (p: RefGroup) => {
+    const chapter = { bookId: p.bookId, chapter: p.startChapter }
+    reading.open(chapter, { ...chapter, verse: p.startVerse })
+  }
 
-  const show = async (text: string, recordRecent = true, fromPicker = false) => {
+  const show = async (text: string, recordRecent = true) => {
     if (!index) return
     const result = parseReferences(text, index)
     setErrors(result.errors)
     if (result.groups.length === 0) return
-    await present(result.groups)
-    if (!fromPicker) setBrowseJump(n => n + 1)
+    setWords([])
+    if (!(await selection.set(result.groups))) return
+    openAt(result.groups[0])
     if (!recordRecent) return
     resetListSel()
     await api().addRecent(text)
     setRecent(await api().listRecent())
   }
 
-  const clear = () => {
-    setInput('')
-    verseInputRef.current?.focus()
-    setErrors([])
+  // Opening a chapter to read never touches the selection.
+  const readChapter = (chapter: ChapterRef) => {
+    updatePrefs({ view: 'chapter' })
+    reading.open(chapter)
+  }
+
+  const goToPassage = (p: RefGroup) => {
+    if (prefs.view === 'chapter') openAt(p)
+    else reading.scrollTo({ bookId: p.bookId, chapter: p.startChapter, verse: p.startVerse })
+  }
+
+  // Verses were picked by clicking: show them as a reference in the verse box (not added to Recent).
+  const picked = (text: string) => {
     resetListSel()
-    void present([]).then(() => setBrowseJump(n => n + 1))
+    setSearchSel(EMPTY_SELECTION)
+    setInput(text)
+    setErrors([])
   }
 
-  // Saves what is on screen (not the verse box text) as a Recent entry.
-  const addShownToRecent = async () => {
-    if (refGroups.length === 0) return
-    await api().addRecent(toReferenceText(refGroups))
-    setRecent(await api().listRecent())
+  const pickInBrowse = (verse: VerseRef, mods: ClickMods) => {
+    picked(selection.pick(verse, mods))
+    reading.scrollTo(verse)
   }
 
-  const removeGroup = (i: number) => {
-    void present(refGroups.filter((_, j) => j !== i)).then(() => setBrowseJump(n => n + 1))
+  const clear = () => {
+    picked('')
+    verseInputRef.current?.focus()
+    setWords([])
+    selection.clear()
   }
 
-  const toggleBlank = () => {
-    const next = !blank
-    setBlank(next)
+  // Saves the selected verses (not the verse box text) as a Recent entry.
+  const addShownToRecent = async () => {
+    if (selection.passages.length === 0) return
+    await api().addRecent(toReferenceText(selection.passages))
+    setRecent(await api().listRecent())
   }
 
+  const toggleBlank = () => setBlank(b => !b)
+
   const updateStyles = (next: Styles) => {
     setStyles(next)
     void api().setStyles(next)
   }
 
-  const highlight = async (color: string) => {
-    if (selection.length === 0) return
-    await api().addHighlights(selection, color)
+  const changeHighlight = async (change: () => Promise<void>) => {
+    if (words.length === 0) return
+    await change()
     window.getSelection()?.removeAllRanges()
-    await present(refGroups)
-  }
-
-  const removeHighlight = async () => {
-    if (selection.length === 0) return
-    await api().removeHighlights(selection)
-    window.getSelection()?.removeAllRanges()
-    await present(refGroups)
+    setWords([])
+    reading.reload()
+    selection.reload()
   }
+  const highlight = (color: string) => changeHighlight(() => api().addHighlights(words, color))
+  const removeHighlight = () => changeHighlight(() => api().removeHighlights(words))
 
   const updateSearchPrefs = (patch: Partial<SearchPrefs>) => {
     const next = { ...searchPrefs, ...patch }
@@ -189,7 +217,8 @@ export function ControlScreen() {
 
   const openSearch = (text?: string) => {
     if (text !== undefined) setSearchText(text)
-    setListTab('search')
+    fold('find', false)
+    fold('search', false)
     requestAnimationFrame(() => {
       searchInputRef.current?.focus()
       searchInputRef.current?.select()
@@ -252,44 +281,28 @@ export function ControlScreen() {
     notify(result.kind === 'saved' ? `Saved: ${result.fileName}` : `Could not save: ${result.message}`)
   }
 
-  const saveList = () => void save('Verse list.txt', toVerseList(groups))
-  const saveText = () => void save('Verse text.txt', toVerseText(groups))
+  const saveList = () => void save('Verse list.txt', toVerseList(selection.groups))
+  const saveText = () => void save('Verse text.txt', toVerseText(selection.groups))
 
   const print = async () => {
     if (!styles) return
-    const html = buildPrintHtml(groups, { heading: styles.heading.font, verse: styles.verse.font })
+    const html = buildPrintHtml(selection.groups, { heading: styles.heading.font, verse: styles.verse.font })
     const result = await api().printHtml(html)
     if (result.kind === 'error') notify(`Could not print: ${result.message}`)
   }
 
-  const togglePanel = () => {
-    const next = !panelCollapsed
-    setPanelCollapsed(next)
-    void api().setPanelCollapsed('settings', next)
-  }
-
-  const toggleBrowse = () => {
-    const next = !browseCollapsed
-    setBrowseCollapsed(next)
-    void api().setPanelCollapsed('browse', next)
-  }
-
-  const setStrongsPanel = (collapsed: boolean) => {
-    setStrongsCollapsed(collapsed)
-    void api().setPanelCollapsed('strongs', collapsed)
-  }
-
   const entryView = async (id: string, context: string | null): Promise<StrongsView> => {
     const entry = await api().getStrongsEntry(id)
     return entry ? { kind: 'entry', entry, context } : { kind: 'missing', id }
   }
 
-  // A click on a word in the live preview.
+  // A click on a word in the reading pane.
   const lookupWord = async (p: VersePoint) => {
-    const verses = groups.flatMap(g => g.verses)
+    const verses = [reading.group, ...selection.groups].flatMap(g => g?.verses ?? [])
     const target = lookupTarget(verses, p)
     if (!target) return
-    if (strongsCollapsed) setStrongsPanel(false)
+    fold('study', false)
+    fold('strongs', false)
     if (!strongsAvailable) {
       setStrongs(showLookup({ kind: 'unavailable' }))
       return
@@ -314,20 +327,6 @@ export function ControlScreen() {
     setStrongs(s => followLink(s, next))
   }
 
-  // The picker produced a new selection: write it to the verse box and show it (not added to Recent).
-  const pickVerses = (next: Passage[]) => {
-    if (next.length === 0) {
-      clear()
-      return
-    }
-    const text = toReferenceText(next)
-    resetListSel()
-    setSearchSel(EMPTY_SELECTION)
-    setInput(text)
-    setErrors([])
-    void show(text, false, true)
-  }
-
   const clearRecent = async () => {
     await api().clearRecent()
     setRecent(await api().listRecent())
@@ -378,8 +377,23 @@ export function ControlScreen() {
     [imported, index],
   )
 
-  const latest = useRef({ styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, exportOpen, openSearch })
-  latest.current = { styles, toggleBlank, updateStyles, clear, helpOpen, setHelpOpen, exportOpen, openSearch }
+  const scrollPane = (cmd: ScrollCommand) => {
+    const el = paneRef.current
+    if (!el) return
+    const top = scrollTarget(cmd, {
+      top: el.scrollTop,
+      clientHeight: el.clientHeight,
+      scrollHeight: el.scrollHeight,
+      lineHeight: prefs.text.size * READING_LINE_HEIGHT,
+    })
+    el.scrollTo({ top, behavior: 'smooth' })
+  }
+
+  const stepText = (dir: 1 | -1) => updatePrefs({ text: { ...prefs.text, size: stepReadingSize(prefs.text.size, dir) } })
+
+  const dialogOpen = exportOpen || styleOpen
+  const latest = useRef({ toggleBlank, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText })
+  latest.current = { toggleBlank, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText }
 
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
@@ -389,22 +403,21 @@ export function ControlScreen() {
       const inputFocused = !!el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)
       const action = keyToAction({ key: e.key, ctrlKey: e.ctrlKey, inputFocused })
       const cur = latest.current
-      // The Export window handles Esc itself; no other shortcut may reach the display from behind it.
-      if (cur.exportOpen) return
+      // These windows handle Esc themselves; no other shortcut may act from behind them.
+      if (cur.dialogOpen) return
       if (cur.helpOpen) {
         if (action && (action.type === 'clear' || action.type === 'help')) {
           e.preventDefault()
-          cur.setHelpOpen(false)
+          setHelpOpen(false)
         }
         return
       }
       if (!action) return
       e.preventDefault()
-      if (action.type === 'scroll') api().scroll(action.cmd)
-      else if (action.type === 'scale') {
-        if (cur.styles) cur.updateStyles({ ...cur.styles, scale: stepScale(cur.styles.scale, action.dir) })
-      } else if (action.type === 'clear') cur.clear()
-      else if (action.type === 'help') cur.setHelpOpen(true)
+      if (action.type === 'scroll') cur.scrollPane(action.cmd)
+      else if (action.type === 'scale') cur.stepText(action.dir)
+      else if (action.type === 'clear') cur.clear()
+      else if (action.type === 'help') setHelpOpen(true)
       else if (action.type === 'search') cur.openSearch()
       else cur.toggleBlank()
     }
@@ -413,25 +426,12 @@ export function ControlScreen() {
   }, [])
 
   return (
-    <div className="control">
+    <div className="control" style={{ ...themeVars(prefs.theme), colorScheme: prefs.theme }}>
       {!info.secondMonitor && info.chosenMonitorId === null && (
         <div className="banner">No second monitor detected — the display is showing in a window on this screen.</div>
       )}
-      <div className="control__bar">
-        <button type="button" className="btn help-btn" title="Help (F1)" onClick={() => setHelpOpen(true)}>
-          ? Help
-        </button>
-        <button type="button" className="btn help-btn" disabled={!index} onClick={() => setExportOpen(true)}>
-          Export…
-        </button>
-      </div>
-      <div
-        className={`control__panels${panelCollapsed ? ' control__panels--settings-collapsed' : ''}${
-          browseCollapsed ? ' control__panels--browse-collapsed' : ''
-        }`}
-      >
-        <aside className="panel panel--left">
-          <h3 className="panel__title">Enter verses</h3>
+      <div className="toolbar">
+        <div className="toolbar__verses">
           <ReferenceInput
             value={input}
             onChange={v => {
@@ -443,40 +443,38 @@ export function ControlScreen() {
             index={index}
             inputRef={verseInputRef}
           />
-          <div className="button-row">
-            <button type="button" className="btn btn--primary" onClick={submitInput}>
-              Show ▶
-            </button>
-            <button type="button" className="btn" onClick={clear}>
-              Clear
-            </button>
-          </div>
-          <SelectedList groups={refGroups} onRemove={removeGroup} />
-          <ListTabs active={listTab} onChange={setListTab} />
-          {listTab === 'imported' && (
-            <ImportedList
-              items={imported}
-              problems={importProblems}
-              selected={importedSelected}
-              error={importError}
-              onClick={(i, mods) => clickList('imported', i, mods)}
-              onContext={i => contextList('imported', i)}
-              onDelete={() => void deleteFromList('imported')}
-              onImport={() => void importList()}
-              onClear={() => void clearImported()}
-            />
-          )}
-          {listTab === 'recent' && (
-            <RecentList
-              items={recent}
-              selected={recentSelected}
-              onClick={(i, mods) => clickList('recent', i, mods)}
-              onContext={i => contextList('recent', i)}
-              onDelete={() => void deleteFromList('recent')}
-              onClear={() => void clearRecent()}
+        </div>
+        <button type="button" className="btn btn--primary" onClick={submitInput}>
+          Show
+        </button>
+        <button type="button" className="btn" onClick={clear}>
+          Clear
+        </button>
+        <button type="button" className="btn" disabled={!styles} onClick={() => setStyleOpen(true)}>
+          Text style
+        </button>
+        <button type="button" className="btn" disabled={!index} onClick={() => setExportOpen(true)}>
+          Export…
+        </button>
+        <button type="button" className="btn" title="Help (F1)" onClick={() => setHelpOpen(true)}>
+          ? Help
+        </button>
+      </div>
+
+      <div className={`columns${folded.find ? ' columns--find-folded' : ''}${folded.study ? ' columns--study-folded' : ''}`}>
+        <SidePanel side="left" label="Find" className="panel--side" collapsed={folded.find} onToggle={() => fold('find', !folded.find)}>
+          <Section title="Browse" folded={folded.browse} onFold={f => fold('browse', f)}>
+            <BrowsePanel
+              index={index}
+              open={reading.chapter}
+              passages={selection.passages}
+              focus={reading.target.verse}
+              onOpen={readChapter}
+              onVerse={pickInBrowse}
+              onWholeChapter={c => picked(selection.pickChapter(c))}
             />
-          )}
-          {listTab === 'search' && (
+          </Section>
+          <Section title="Search" folded={folded.search} onFold={f => fold('search', f)}>
             <SearchPanel
               inputRef={searchInputRef}
               text={searchText}
@@ -490,69 +488,97 @@ export function ControlScreen() {
               onClick={clickSearch}
               onSubmit={submitSearch}
             />
-          )}
-        </aside>
-
-        <SidePanel side="left" label="Browse" className="panel--browse" collapsed={browseCollapsed} onToggle={toggleBrowse}>
-          <h3 className="panel__title">Browse</h3>
-          <BrowsePanel index={index} passages={refGroups} jumpSignal={browseJump} onChange={pickVerses} />
+          </Section>
+          <Section title="Lists" folded={folded.lists} onFold={f => fold('lists', f)}>
+            <ListTabs active={listTab} onChange={setListTab} />
+            {listTab === 'imported' ? (
+              <ImportedList
+                items={imported}
+                problems={importProblems}
+                selected={importedSelected}
+                error={importError}
+                onClick={(i, mods) => clickList('imported', i, mods)}
+                onContext={i => contextList('imported', i)}
+                onDelete={() => void deleteFromList('imported')}
+                onImport={() => void importList()}
+                onClear={() => void clearImported()}
+              />
+            ) : (
+              <RecentList
+                items={recent}
+                selected={recentSelected}
+                onClick={(i, mods) => clickList('recent', i, mods)}
+                onContext={i => contextList('recent', i)}
+                onDelete={() => void deleteFromList('recent')}
+                onClear={() => void clearRecent()}
+              />
+            )}
+          </Section>
         </SidePanel>
 
-        <main className="panel panel--middle">
-          <h3 className="panel__title">
-            Live preview {saveNotice && <span className="save-notice">{saveNotice}</span>}
-          </h3>
-          {styles && (
-            <PreviewPanel
-              groups={groups}
-              strongs={shownStrongs}
-              styles={styles}
-              blank={blank}
-              info={info}
-              scrollTop={scrollTop}
-              onScroll={cmd => api().scroll(cmd)}
-              onSelect={setSelection}
-              hasSelection={selection.length > 0}
-              onHighlight={c => void highlight(c)}
-              onRemoveHighlight={() => void removeHighlight()}
-              canSave={groups.length > 0}
-              onSaveList={saveList}
-              onSaveText={saveText}
-              onPrint={() => void print()}
-              onAddRecent={() => void addShownToRecent()}
-              onClear={clear}
-              strongsEnabled={strongsAvailable}
-              strongsMark={strongsMark}
-              onLookup={p => void lookupWord(p)}
-            />
-          )}
-          <StrongsPanel
-            state={strongs}
-            collapsed={strongsCollapsed}
-            onToggle={() => setStrongsPanel(!strongsCollapsed)}
-            onLink={id => void followStrongsLink(id)}
-            onBack={() => setStrongs(goBack)}
-            onDisplay={strongsOnDisplay}
-            onToggleDisplay={toggleStrongsOnDisplay}
-          />
-        </main>
+        <ReadingPane
+          chapter={reading.chapter}
+          group={reading.group}
+          view={prefs.view}
+          passages={selection.passages}
+          selected={selection.groups}
+          text={prefs.text}
+          theme={prefs.theme}
+          target={reading.target}
+          error={reading.error ?? selection.error}
+          notice={saveNotice}
+          scrollerRef={paneRef}
+          onView={view => updatePrefs({ view })}
+          onChapter={readChapter}
+          onPassage={goToPassage}
+          onRemove={selection.remove}
+          onVerseNumber={(verse, mods) => picked(selection.pick(verse, mods))}
+          words={words}
+          onWords={setWords}
+          onHighlight={c => void highlight(c)}
+          onRemoveHighlight={() => void removeHighlight()}
+          strongsEnabled={strongsAvailable}
+          strongsMark={strongsMark}
+          onLookup={p => void lookupWord(p)}
+          onSaveList={saveList}
+          onSaveText={saveText}
+          onPrint={() => void print()}
+          onAddRecent={() => void addShownToRecent()}
+          onClear={clear}
+        />
 
-        <SidePanel side="right" label="settings" className="panel--right" collapsed={panelCollapsed} onToggle={togglePanel}>
-          <MonitorSelect monitors={info.monitors} chosenId={info.chosenMonitorId} onChange={id => void api().setDisplayMonitor(id)} />
+        <SidePanel side="right" label="Study" className="panel--side" collapsed={folded.study} onToggle={() => fold('study', !folded.study)}>
           {styles && (
-            <StylePanel
-              styles={styles}
-              fonts={fonts}
-              onChange={updateStyles}
-              blank={blank}
-              onToggleBlank={toggleBlank}
-              hasSelection={selection.length > 0}
-              onHighlight={c => void highlight(c)}
-              onRemoveHighlight={() => void removeHighlight()}
-            />
+            <Section title="Display" className="section--display" folded={folded.display} onFold={f => fold('display', f)}>
+              <PreviewPanel
+                groups={selection.groups}
+                strongs={shownStrongs}
+                styles={styles}
+                blank={blank}
+                info={info}
+                scrollTop={scrollTop}
+                onScroll={cmd => api().scroll(cmd)}
+              />
+            </Section>
           )}
+          <Section title="Strong's" folded={folded.strongs} onFold={f => fold('strongs', f)}>
+            <StrongsPanel
+              state={strongs}
+              onLink={id => void followStrongsLink(id)}
+              onBack={() => setStrongs(goBack)}
+              onDisplay={strongsOnDisplay}
+              onToggleDisplay={toggleStrongsOnDisplay}
+            />
+          </Section>
         </SidePanel>
       </div>
+
+      {styleOpen && styles && (
+        <TextStyleDialog onClose={() => setStyleOpen(false)}>
+          <MonitorSelect monitors={info.monitors} chosenId={info.chosenMonitorId} onChange={id => void api().setDisplayMonitor(id)} />
+          <StylePanel styles={styles} fonts={fonts} onChange={updateStyles} blank={blank} onToggleBlank={toggleBlank} />
+        </TextStyleDialog>
+      )}
       {exportOpen && index && (
         <ExportPanel
           index={index}
````

Modify `src/renderer/src/control/control.css`:

````diff
--- a/src/renderer/src/control/control.css
+++ b/src/renderer/src/control/control.css
@@ -1,11 +1,4 @@
 .control {
-  --bg: #eef0f3;
-  --panel: #ffffff;
-  --border: #c9ced6;
-  --text: #1f2328;
-  --muted: #6b7280;
-  --accent: #2f6fdb;
-  --error: #d33a3a;
   display: flex;
   flex-direction: column;
   height: 100%;
@@ -15,20 +8,44 @@
 }
 
 .banner {
-  background: #fff4d6;
-  border-bottom: 1px solid #e6c65c;
+  background: var(--notice-bg);
+  border-bottom: 1px solid var(--notice-border);
   padding: 6px 12px;
 }
 
-.control__panels {
+.toolbar {
+  display: flex;
+  align-items: flex-start;
+  gap: 8px;
+  padding: 8px 8px 0;
+}
+
+.toolbar__verses {
+  flex: 1;
+  min-width: 0;
+}
+
+.columns {
   display: grid;
-  grid-template-columns: 300px 260px 1fr 300px;
+  grid-template-columns: 290px minmax(0, 1fr) 320px;
   gap: 8px;
   padding: 8px;
   flex: 1;
   min-height: 0;
 }
 
+.columns--find-folded {
+  grid-template-columns: 30px minmax(0, 1fr) 320px;
+}
+
+.columns--study-folded {
+  grid-template-columns: 290px minmax(0, 1fr) 30px;
+}
+
+.columns--find-folded.columns--study-folded {
+  grid-template-columns: 30px minmax(0, 1fr) 30px;
+}
+
 .panel {
   background: var(--panel);
   border: 1px solid var(--border);
@@ -38,39 +55,82 @@
   overflow-y: auto;
 }
 
-.control__panels--browse-collapsed {
-  grid-template-columns: 300px 28px 1fr 300px;
+.panel--side {
+  display: flex;
+  flex-direction: column;
 }
 
-.control__panels--settings-collapsed {
-  grid-template-columns: 300px 260px 1fr 28px;
+.panel__name {
+  flex: none;
+  margin: 0 0 8px;
+  font-size: 14px;
 }
 
-.control__panels--browse-collapsed.control__panels--settings-collapsed {
-  grid-template-columns: 300px 28px 1fr 28px;
+.panel--collapsed .panel__name {
+  margin: 8px auto;
+  writing-mode: vertical-rl;
 }
 
-.panel--right {
-  position: relative;
+.section {
+  flex: none;
+  border-top: 1px solid var(--border);
+}
+
+/* Open sections share the column; when they cannot all fit, the column scrolls. */
+.section--open {
+  display: flex;
+  flex: 1 1 0;
+  flex-direction: column;
+  min-height: 190px;
+}
+
+.section--display.section--open {
+  flex: none;
+}
+
+.section__head {
+  margin: 0;
+  font-size: 13px;
+}
+
+.section__head button {
+  width: 100%;
+  padding: 7px 0;
+  border: none;
+  background: none;
+  color: inherit;
+  font: inherit;
+  text-align: left;
+  cursor: pointer;
+}
+
+.section__body {
+  flex: 1;
+  min-height: 0;
+  padding-bottom: 8px;
+  overflow-y: auto;
+}
+
+.section--display .section__body {
+  display: flex;
+  height: 170px;
 }
 
 .panel__toggle {
-  position: sticky;
-  top: 0;
-  float: right;
-  z-index: 1;
+  align-self: flex-end;
+  flex: none;
+  margin-bottom: -22px;
   padding: 0 6px;
   line-height: 18px;
 }
 
-.panel--collapsed {
-  padding: 0;
-  overflow: hidden;
+.panel--collapsed .panel__toggle {
+  align-self: center;
+  margin: 6px 0 0;
 }
 
-.panel--middle {
-  display: flex;
-  flex-direction: column;
+.panel--collapsed {
+  padding: 0;
   overflow: hidden;
 }
 
@@ -102,7 +162,8 @@
 
 .btn {
   border: 1px solid var(--border);
-  background: #f7f8fa;
+  background: var(--button);
+  color: var(--text);
   border-radius: 4px;
   padding: 5px 10px;
   cursor: pointer;
@@ -117,25 +178,27 @@
 .btn--primary {
   background: var(--accent);
   border-color: var(--accent);
-  color: #fff;
+  color: var(--on-accent);
 }
 
 .btn--active {
-  background: #333;
-  color: #fff;
+  background: var(--accent);
+  border-color: var(--accent);
+  color: var(--on-accent);
 }
 
 .icon-btn,
 .link-btn {
   border: none;
   background: none;
+  color: inherit;
   cursor: pointer;
   font: inherit;
   padding: 2px 4px;
 }
 
 .link-btn {
-  color: var(--accent);
+  color: var(--link);
   text-align: left;
 }
 
@@ -149,14 +212,14 @@
   display: flex;
   justify-content: space-between;
   align-items: center;
-  border-bottom: 1px solid #eceef1;
+  border-bottom: 1px solid var(--rule);
   padding: 3px 0;
 }
 
 /* Reference input: transparent input over a mirror that draws error underlines */
 .ref-input__field {
   position: relative;
-  background: #fff;
+  background: var(--panel);
   border-radius: 4px;
 }
 
@@ -201,7 +264,7 @@
   margin: 2px 0 0;
   padding: 2px 0;
   list-style: none;
-  background: #fff;
+  background: var(--panel);
   border: 1px solid var(--border);
   border-radius: 4px;
   box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
@@ -214,7 +277,7 @@
 
 .ref-input__menu li.is-active {
   background: var(--accent);
-  color: #fff;
+  color: var(--on-accent);
 }
 
 .ref-input__abbr {
@@ -300,7 +363,7 @@
   align-items: center;
   gap: 6px;
   padding: 6px 8px;
-  background: #fff;
+  background: var(--panel);
   border: 1px solid var(--border);
   border-radius: 6px;
   box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
@@ -308,7 +371,7 @@
 
 /* Style panel */
 .style-panel section + section {
-  border-top: 1px solid #eceef1;
+  border-top: 1px solid var(--rule);
   margin-top: 10px;
 }
 
@@ -351,7 +414,7 @@
 .swatch {
   width: 20px;
   height: 20px;
-  border: 1px solid #888;
+  border: 1px solid var(--muted);
   border-radius: 3px;
   padding: 0;
   cursor: pointer;
@@ -371,11 +434,11 @@ input[type='color'] {
   width: 28px;
   height: 22px;
   padding: 0;
-  border: 1px solid #888;
+  border: 1px solid var(--muted);
 }
 
 .link-btn.is-active {
-  background: #e3ecfb;
+  background: var(--current);
   border-radius: 3px;
   font-weight: 600;
 }
@@ -400,12 +463,6 @@ input[type='color'] {
   margin: 4px 0;
 }
 
-.panel--left .list {
-  border-top: 1px solid var(--border);
-  margin-top: 14px;
-  padding-top: 10px;
-}
-
 .selectable {
   list-style: none;
   margin: 0;
@@ -424,7 +481,7 @@ input[type='color'] {
   z-index: 30;
   min-width: 140px;
   padding: 2px 0;
-  background: #fff;
+  background: var(--panel);
   border: 1px solid var(--border);
   border-radius: 4px;
   box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
@@ -444,7 +501,7 @@ input[type='color'] {
 .context-menu button:hover,
 .context-menu button:focus {
   background: var(--accent);
-  color: #fff;
+  color: var(--on-accent);
   outline: none;
 }
 
@@ -469,13 +526,6 @@ input[type='color'] {
   color: var(--muted);
 }
 
-.control__bar {
-  display: flex;
-  justify-content: flex-end;
-  gap: 6px;
-  padding: 6px 8px 0;
-}
-
 .help-overlay {
   position: fixed;
   inset: 0;
@@ -492,7 +542,7 @@ input[type='color'] {
   max-height: 86vh;
   overflow-y: auto;
   padding: 18px 24px;
-  background: #fff;
+  background: var(--panel);
   border-radius: 8px;
   box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
   line-height: 1.5;
@@ -519,7 +569,7 @@ input[type='color'] {
   border: 1px solid var(--border);
   border-bottom-width: 2px;
   border-radius: 3px;
-  background: #f7f8fa;
+  background: var(--button);
   font: 12px Consolas, monospace;
 }
 
@@ -571,15 +621,15 @@ input[type='color'] {
 .export-warning {
   margin: 0 0 10px;
   padding: 6px 10px;
-  background: #fff4d6;
-  border: 1px solid #e6c65c;
+  background: var(--notice-bg);
+  border: 1px solid var(--notice-border);
   border-radius: 4px;
 }
 
 .list-tabs {
   display: flex;
   gap: 2px;
-  margin-top: 14px;
+  margin-bottom: 8px;
   border-bottom: 1px solid var(--border);
 }
 
@@ -605,12 +655,6 @@ input[type='color'] {
   margin-bottom: -1px;
 }
 
-/* The tab strip already separates the lists from the controls above. */
-.panel--left .list-tabs + .list {
-  border-top: none;
-  margin-top: 0;
-}
-
 .search__box {
   display: flex;
   gap: 4px;
@@ -652,41 +696,19 @@ input[type='color'] {
 }
 
 .search-hit__ref {
-  color: var(--accent);
+  color: var(--link);
   font-weight: 600;
   white-space: nowrap;
 }
 
 .search-hit b {
-  background: #fff3b0;
-}
-
-.panel--browse {
-  position: relative;
-  display: flex;
-  flex-direction: column;
-  overflow: hidden;
-}
-
-.panel--browse > .panel__toggle {
-  align-self: flex-end;
-  margin-bottom: -20px;
-}
-
-.panel--browse > .panel__title {
-  margin-top: 0;
-}
-
-.panel--browse.panel--collapsed > .panel__toggle {
-  align-self: center;
-  margin-bottom: 0;
+  background: var(--match);
 }
 
 .browse {
   display: flex;
   gap: 4px;
-  flex: 1;
-  min-height: 0;
+  height: 100%;
 }
 
 .browse__col {
@@ -717,7 +739,7 @@ input[type='color'] {
   overflow-y: auto;
   border: 1px solid var(--border);
   border-radius: 4px;
-  background: #fff;
+  background: var(--panel);
   user-select: none;
 }
 
@@ -733,6 +755,7 @@ input[type='color'] {
   width: 100%;
   border: none;
   background: none;
+  color: inherit;
   padding: 2px 6px;
   font: inherit;
   font-size: 12px;
@@ -741,17 +764,17 @@ input[type='color'] {
 }
 
 .browse-item:hover {
-  background: #f0f3f8;
+  background: var(--hover);
 }
 
 .browse-item.is-current {
-  background: #e3ecfb;
+  background: var(--current);
   font-weight: 600;
 }
 
 .browse-item.is-selected {
   background: var(--accent);
-  color: #fff;
+  color: var(--on-accent);
 }
 
 .browse-mark {
@@ -774,21 +797,7 @@ input[type='color'] {
 .btn--danger {
   background: var(--error);
   border-color: var(--error);
-  color: #fff;
-}
-
-.strongs-panel {
-  flex: none;
-  height: 200px;
-  display: flex;
-  flex-direction: column;
-  margin-top: 8px;
-  border-top: 1px solid var(--border);
-  min-height: 0;
-}
-
-.strongs-panel--collapsed {
-  height: auto;
+  color: var(--on-error);
 }
 
 .strongs-panel__bar {
@@ -799,11 +808,6 @@ input[type='color'] {
   font-size: 12px;
 }
 
-.strongs-panel__toggle {
-  font-weight: 600;
-  color: var(--muted);
-}
-
 .strongs-panel__title {
   flex: 1;
   min-width: 0;
@@ -817,9 +821,6 @@ input[type='color'] {
 }
 
 .strongs-panel__body {
-  flex: 1;
-  min-height: 0;
-  overflow-y: auto;
   font-size: 13px;
   line-height: 1.45;
 }
@@ -849,7 +850,8 @@ input[type='color'] {
   text-decoration: underline dotted;
 }
 
-::highlight(strongs-current) {
+::highlight(strongs-current),
+::highlight(strongs-preview) {
   background-color: rgba(255, 214, 0, 0.35);
 }
 
````

- [ ] **Step 6: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (511 tests), no type errors.

- [ ] **Step 7: Look at it**

Ask the user before starting the app: it opens the display on their second monitor, and only one copy can run. Then run `npm run dev` and check that both columns and every section fold, the open chapter scrolls, and typed verses still reach the display.

- [ ] **Step 8: Commit**

```bash
git add src/main/userDb.ts src/renderer/src/control/BrowsePanel.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/ListTabs.tsx src/renderer/src/control/PreviewPanel.tsx src/renderer/src/control/Section.tsx src/renderer/src/control/SidePanel.tsx src/renderer/src/control/StrongsPanel.tsx src/renderer/src/control/StylePanel.tsx src/renderer/src/control/TextStyleDialog.tsx src/renderer/src/control/control.css src/shared/panels.ts tests/helpers/studyWindow.tsx tests/main/userDb.test.ts tests/renderer/BrowsePanel.test.tsx tests/renderer/SearchPanel.test.tsx tests/renderer/Section.test.tsx tests/renderer/StrongsPanel.test.tsx tests/renderer/StudyWindow.test.tsx tests/renderer/StylePanel.test.tsx tests/renderer/lists.test.tsx
git commit -m "feat: study window with folding columns and a reading pane" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: Display window on request

`DisplayWindow` takes a function that creates the window, so it can be tested without Electron. Until Task 7 adds the button, the main process still calls `start()` at startup.

**Files:**
- Create: `src/main/displayWindow.ts`
- Modify: `src/main/index.ts`, `src/main/ipc.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/shared/ipc.ts`
- Test (create): `tests/main/displayWindow.test.ts`
- Test (modify): `tests/helpers/fakeControlApi.ts`

**Interfaces:**
- Consumes: `createDisplayWindow`, `placeDisplayWindow` from `src/main/windows.ts`.
- Produces: `new DisplayWindow(create, { onReady, onResize, onClosed })` with `current`, `start()`, `stop()`; API calls `startPresenting(): Promise<void>`, `stopPresenting(): Promise<void>`, `onPresentingEnded(cb): Unsubscribe`, which fires only when the window was closed some other way.

- [ ] **Step 1: Write the failing tests**

Modify `tests/helpers/fakeControlApi.ts`:

````diff
--- a/tests/helpers/fakeControlApi.ts
+++ b/tests/helpers/fakeControlApi.ts
@@ -64,10 +64,13 @@ export function fakeControlApi(overrides: Partial<ControlApi> = {}) {
     setDisplayMonitor: vi.fn(async () => {}),
     getPanelCollapsed: vi.fn(async (panel: Parameters<ControlApi['getPanelCollapsed']>[0]) => FOLDED_AT_FIRST.includes(panel)),
     setPanelCollapsed: vi.fn(async () => {}),
+    startPresenting: vi.fn(async () => {}),
+    stopPresenting: vi.fn(async () => {}),
     present: vi.fn(),
     scroll: vi.fn(),
     onDisplayInfo: vi.fn(() => nothing),
     onScrollPos: vi.fn(() => nothing),
+    onPresentingEnded: vi.fn((_cb: () => void) => nothing),
     onExportProgress: vi.fn(() => nothing),
   } satisfies ControlApi
   const api = Object.assign(fake, overrides as object)
````

Create `tests/main/displayWindow.test.ts`:

````ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DisplayWindow, type WindowLike } from '../../src/main/displayWindow'

class FakeWindow implements WindowLike {
  private readonly handlers: Record<string, (() => void)[]> = {}
  closing = false
  on(event: string, cb: () => void) {
    ;(this.handlers[event] ??= []).push(cb)
  }
  once(event: string, cb: () => void) {
    this.on(event, cb)
  }
  emit(event: string) {
    for (const cb of this.handlers[event] ?? []) cb()
  }
  close() {
    this.closing = true
  }
}

let windows: FakeWindow[]
let events: { onReady: () => void; onResize: () => void; onClosed: () => void }
let display: DisplayWindow<FakeWindow>

beforeEach(() => {
  windows = []
  events = { onReady: vi.fn(), onResize: vi.fn(), onClosed: vi.fn() }
  display = new DisplayWindow(() => {
    const w = new FakeWindow()
    windows.push(w)
    return w
  }, events)
})

describe('DisplayWindow', () => {
  it('has no window until started, and only ever one', () => {
    expect(display.current).toBeNull()
    display.start()
    display.start()
    expect(windows).toHaveLength(1)
    expect(display.current).toBe(windows[0])
  })

  it('reports being ready, resized, and closed by the user', () => {
    display.start()
    windows[0].emit('ready-to-show')
    windows[0].emit('resize')
    windows[0].emit('closed')
    expect(events.onReady).toHaveBeenCalledTimes(1)
    expect(events.onResize).toHaveBeenCalledTimes(1)
    expect(events.onClosed).toHaveBeenCalledTimes(1)
    expect(display.current).toBeNull()
  })

  it('closes on stop without reporting it', () => {
    display.start()
    display.stop()
    expect(windows[0].closing).toBe(true)
    windows[0].emit('closed')
    expect(events.onClosed).not.toHaveBeenCalled()
    display.stop() // nothing open: does nothing
  })

  it('can start again while the old window is still closing', () => {
    display.start()
    display.stop()
    display.start()
    windows[0].emit('closed')
    expect(display.current).toBe(windows[1])
    expect(events.onClosed).not.toHaveBeenCalled()
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/main/displayWindow.test.ts`
Expected: FAIL. The `displayWindow` module does not exist.

- [ ] **Step 3: Write the window holder**

Create `src/main/displayWindow.ts`:

````ts
/** The parts of a BrowserWindow used here. */
export interface WindowLike {
  once(event: 'ready-to-show', cb: () => void): unknown
  on(event: 'resize' | 'closed', cb: () => void): unknown
  close(): void
}

interface Events {
  /** The window is ready to be placed on its monitor and shown. */
  onReady(): void
  onResize(): void
  /** The window was closed some way other than stop(), e.g. with Alt+F4. */
  onClosed(): void
}

/** Opens and closes the display window. At most one is current at a time. */
export class DisplayWindow<W extends WindowLike> {
  private win: W | null = null

  constructor(
    private readonly create: () => W,
    private readonly events: Events,
  ) {}

  get current(): W | null {
    return this.win
  }

  start(): void {
    if (this.win) return
    const win = this.create()
    this.win = win
    // A window that stop() has let go of may still send events while it closes; they no longer matter.
    const whileCurrent = (cb: () => void) => () => {
      if (this.win === win) cb()
    }
    win.once('ready-to-show', whileCurrent(this.events.onReady))
    win.on('resize', whileCurrent(this.events.onResize))
    win.on('closed', whileCurrent(() => {
      this.win = null
      this.events.onClosed()
    }))
  }

  stop(): void {
    const win = this.win
    this.win = null
    win?.close()
  }
}
````

- [ ] **Step 4: Wire it to the study window**

Modify `src/main/index.ts`:

````diff
--- a/src/main/index.ts
+++ b/src/main/index.ts
@@ -4,6 +4,7 @@ import { IPC } from '../shared/ipc'
 import type { DisplayInfo } from '../shared/types'
 import { BibleDb } from './bibleDb'
 import { describeMonitors } from './displayPick'
+import { DisplayWindow } from './displayWindow'
 import { ExportJobs } from './export/exportJob'
 import createExportWorker from './export/exportWorker?nodeWorker'
 import { registerIpc } from './ipc'
@@ -11,7 +12,6 @@ import { UserDb } from './userDb'
 import { createControlWindow, createDisplayWindow, placeDisplayWindow } from './windows'
 
 let control: BrowserWindow | null = null
-let display: BrowserWindow | null = null
 let secondMonitor = false
 let preferredMonitorId: number | null = null
 let activeMonitorId: number | null = null
@@ -22,8 +22,14 @@ function bibleDbPath(): string {
     : join(app.getAppPath(), 'resources', 'bible.db')
 }
 
+const display = new DisplayWindow(createDisplayWindow, {
+  onReady: reposition,
+  onResize: sendDisplayInfo,
+  onClosed: () => control?.webContents.send(IPC.evtPresentingEnded),
+})
+
 function displayInfo(): DisplayInfo {
-  const [width, height] = display?.getContentSize() ?? [1920, 1080]
+  const [width, height] = display.current?.getContentSize() ?? [1920, 1080]
   return {
     width,
     height,
@@ -39,8 +45,12 @@ function sendDisplayInfo(): void {
 }
 
 function reposition(): void {
-  if (!display) return
-  const placed = placeDisplayWindow(display, preferredMonitorId)
+  // Not presenting: there is nothing to move, but the list of monitors may have changed.
+  if (!display.current) {
+    sendDisplayInfo()
+    return
+  }
+  const placed = placeDisplayWindow(display.current, preferredMonitorId)
   secondMonitor = placed.secondMonitor
   activeMonitorId = placed.monitorId
   sendDisplayInfo()
@@ -95,15 +105,20 @@ if (!app.requestSingleInstanceLock()) {
       void exports.cancel().then(() => app.quit())
     })
 
-    registerIpc({ bible, user, exports, getControl: () => control, getDisplay: () => display, displayInfo, setMonitor })
+    registerIpc({
+      bible,
+      user,
+      exports,
+      getControl: () => control,
+      getDisplay: () => display.current,
+      startPresenting: () => display.start(),
+      stopPresenting: () => display.stop(),
+      displayInfo,
+      setMonitor,
+    })
 
     control = createControlWindow()
-    display = createDisplayWindow()
-    display.once('ready-to-show', reposition)
-    display.on('resize', sendDisplayInfo)
-    display.on('closed', () => {
-      display = null
-    })
+    display.start()
     control.on('closed', () => {
       control = null
       app.quit()
````

Modify `src/main/ipc.ts`:

````diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -31,6 +31,8 @@ export interface MainContext {
   exports: ExportJobs
   getControl(): BrowserWindow | null
   getDisplay(): BrowserWindow | null
+  startPresenting(): void
+  stopPresenting(): void
   displayInfo(): DisplayInfo
   setMonitor(id: number | null): void
 }
@@ -151,6 +153,8 @@ export function registerIpc(ctx: MainContext): void {
   ipcMain.handle(IPC.setPanelCollapsed, (_e, panel: unknown, collapsed: unknown) => {
     if (isPanelName(panel)) ctx.user.setPanelCollapsed(panel, collapsed === true)
   })
+  ipcMain.handle(IPC.startPresenting, () => ctx.startPresenting())
+  ipcMain.handle(IPC.stopPresenting, () => ctx.stopPresenting())
   ipcMain.handle(IPC.displayReady, () => ({ state, styles: ctx.user.getStyles() }))
 
   ipcMain.on(IPC.present, (_e, next: DisplayState) => {
````

Modify `src/preload/index.ts`:

````diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -42,10 +42,13 @@ const api: BibleApi = {
     setDisplayMonitor: id => ipcRenderer.invoke(IPC.setDisplayMonitor, id),
     getPanelCollapsed: panel => ipcRenderer.invoke(IPC.getPanelCollapsed, panel),
     setPanelCollapsed: (panel, collapsed) => ipcRenderer.invoke(IPC.setPanelCollapsed, panel, collapsed),
+    startPresenting: () => ipcRenderer.invoke(IPC.startPresenting),
+    stopPresenting: () => ipcRenderer.invoke(IPC.stopPresenting),
     present: state => ipcRenderer.send(IPC.present, state),
     scroll: cmd => ipcRenderer.send(IPC.scroll, cmd),
     onDisplayInfo: cb => subscribe(IPC.evtDisplayInfo, cb),
     onScrollPos: cb => subscribe(IPC.evtScrollPos, cb),
+    onPresentingEnded: cb => subscribe(IPC.evtPresentingEnded, cb),
     onExportProgress: cb => subscribe(IPC.evtExportProgress, cb),
   },
   display: {
````

Modify `src/shared/api.ts`:

````diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -52,10 +52,15 @@ export interface ControlApi {
   setDisplayMonitor(id: number | null): Promise<void>
   getPanelCollapsed(panel: PanelName): Promise<boolean>
   setPanelCollapsed(panel: PanelName, collapsed: boolean): Promise<void>
+  /** Opens the display window, which shows whatever was last given to present(). */
+  startPresenting(): Promise<void>
+  stopPresenting(): Promise<void>
   present(state: DisplayState): void
   scroll(cmd: ScrollCommand): void
   onDisplayInfo(cb: (info: DisplayInfo) => void): Unsubscribe
   onScrollPos(cb: (top: number) => void): Unsubscribe
+  /** The display window was closed some way other than stopPresenting(). */
+  onPresentingEnded(cb: () => void): Unsubscribe
   onExportProgress(cb: (progress: ExportProgress) => void): Unsubscribe
 }
 
````

Modify `src/shared/ipc.ts`:

````diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -31,6 +31,8 @@ export const IPC = {
   setDisplayMonitor: 'display:set-monitor',
   getPanelCollapsed: 'panel:get-collapsed',
   setPanelCollapsed: 'panel:set-collapsed',
+  startPresenting: 'display:start',
+  stopPresenting: 'display:stop',
   present: 'display:present',
   scroll: 'display:scroll',
   displayReady: 'display:ready',
@@ -40,5 +42,6 @@ export const IPC = {
   evtScroll: 'event:scroll',
   evtScrollPos: 'event:scroll-pos',
   evtDisplayInfo: 'event:display-info',
+  evtPresentingEnded: 'event:presenting-ended',
   evtExportProgress: 'event:export-progress',
 } as const
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (515 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/main/displayWindow.ts src/main/index.ts src/main/ipc.ts src/preload/index.ts src/shared/api.ts src/shared/ipc.ts tests/helpers/fakeControlApi.ts tests/main/displayWindow.test.ts
git commit -m "feat: open and close the display window on request" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 7: Presenting

The heart of the change. `tests/renderer/Presenting.test.tsx` holds the key test: with Follow off, reading, searching, selecting, looking up words and Esc make no call to `present`.

**Files:**
- Create: `src/renderer/src/control/PresentBar.tsx`, `src/renderer/src/control/usePresenting.ts`, `src/shared/presenting.ts`
- Modify: `src/main/index.ts`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/ReferenceInput.tsx`, `src/renderer/src/control/SearchPanel.tsx`, `src/renderer/src/control/StylePanel.tsx`, `src/renderer/src/control/control.css`, `src/renderer/src/control/keys.ts`
- Test (create): `tests/renderer/Presenting.test.tsx`, `tests/shared/presenting.test.ts`
- Test (modify): `tests/helpers/studyWindow.tsx`, `tests/renderer/StylePanel.test.tsx`, `tests/renderer/keys.test.ts`

**Interfaces:**
- Consumes: `startPresenting`, `stopPresenting`, `onPresentingEnded` (Task 6); `useSelection` (Task 3); `stepScale` from `src/shared/styles.ts`.
- Produces: `Shown { passages, groups, strongs }`, `NOTHING_SHOWN`, `wouldChange(shown, next)`, `toDisplayState(shown, blank)`, `shownLabel(shown, blank)`; `usePresenting(next: Shown)` returning `{ presenting, follow, blank, shown, changed, start, stop, send, setFollow, toggleBlank, refresh }`; `<PresentBar presenting onScroll onScale />`; the key action `{ type: 'send' }` for Ctrl+Enter; `StylePanel` without `blank` and `onToggleBlank`; test helpers `clickWord(key)`, `dragWord(key)`.

- [ ] **Step 1: Write the failing tests**

Modify `tests/helpers/studyWindow.tsx`:

````diff
--- a/tests/helpers/studyWindow.tsx
+++ b/tests/helpers/studyWindow.tsx
@@ -44,6 +44,32 @@ export async function click(target: HTMLElement | null | undefined, mods: MouseE
   await settle(() => target.dispatchEvent(new MouseEvent('click', { bubbles: true, ...mods })))
 }
 
+/** The text node holding the start of a verse in the reading pane. */
+function verseText(key: string): Node {
+  const walker = document.createTreeWalker(find(`.reading [data-verse-key="${key}"] [data-offset]`)!, NodeFilter.SHOW_TEXT)
+  return walker.nextNode()!
+}
+
+const mouseUp = (node: Node) =>
+  settle(() => node.parentElement!.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 5, clientY: 5 })))
+
+/** Clicks the first word of a verse. jsdom has no layout, so every word is placed under the pointer. */
+export async function clickWord(key: string) {
+  window.getSelection()!.removeAllRanges()
+  const node = verseText(key)
+  Object.assign(document, { caretPositionFromPoint: () => ({ offsetNode: node, offset: 1 }) })
+  Range.prototype.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList
+  await mouseUp(node)
+}
+
+/** Drags across the first word of a verse. */
+export async function dragWord(key: string) {
+  const node = verseText(key)
+  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 10, 10)
+  window.getSelection()!.setBaseAndExtent(node, 0, node, 3)
+  await mouseUp(node)
+}
+
 export async function type(selector: string, value: string) {
   const el = find<HTMLInputElement>(selector)!
   await settle(() => {
````

Create `tests/renderer/Presenting.test.tsx`:

````tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DisplayGroup, DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, clickWord, closeStudyWindow, dragWord, find, openStudyWindow, passages, press, show, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const sentLabels = (api: Api) => lastSent(api).groups.map(g => g.label)
const bar = () => find('.present-bar__shown')!.textContent
const follow = () => find<HTMLInputElement>('.present-bar__follow input')!

/** Presents John 3:16, then forgets the calls made so far. */
async function presentJohn316(api: Api) {
  await show('jn 3:16')
  await click(button('Present ▶'))
  api.present.mockClear()
}

/** Everything a user might do privately. */
async function studyPrivately() {
  await show('ps 23')
  await clickWord('19.23.1')
  expect(find('.strongs-panel')!.textContent).toContain('G2316')
  await click(button('Next chapter'))
  await click(find('[data-book="1"]'))
  await click(find('[data-verse="2"]'))
  await click(find('[data-number="1.1.3"]'), { ctrlKey: true })
  await type('.search__input', 'still waters')
  await click(find('.search-hit'))
  await click(button('Selected verses'))
  await click(find('.passages .icon-btn'))
  await click(button('▸ Lists'))
  await click(button('Recent'))
  await click([...document.querySelectorAll<HTMLElement>('.selectable button')].find(b => b.textContent === 'ps 23'))
  await click(find('.strongs-panel__display input'))
  await press('=', { ctrlKey: true })
  await press('PageDown')
  await press('Escape')
}

describe('before presenting', () => {
  it('opens no display and sends it nothing', async () => {
    const api = await openStudyWindow()
    await studyPrivately()
    await press('Enter', { ctrlKey: true })
    await press('b')
    expect(api.startPresenting).not.toHaveBeenCalled()
    expect(api.present).not.toHaveBeenCalled()
    expect(find('.present-bar')).toBeNull()
    expect(find('[aria-label="Display"]')).toBeNull()
  })
})

describe('with Follow off', () => {
  it('sends the selected verses before opening the display', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(sentLabels(api)).toEqual(['John 3:16'])
    expect(api.present.mock.invocationCallOrder[0]).toBeLessThan(api.startPresenting.mock.invocationCallOrder[0])
    expect(bar()).toBe('On display: John 3:16')
    expect(button('Present ▶')).toBeUndefined()
  })

  it('never changes the display while the user reads, searches and selects', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await studyPrivately()
    expect(api.present).not.toHaveBeenCalled()
    expect(api.scroll).not.toHaveBeenCalled()
    expect(api.setStyles).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })

  it('sends on request, and shows when there is something to send', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    expect(button('Send to display')!.className).toBe('btn')
    await show('ps 23')
    expect(button('Send to display')!.className).toBe('btn btn--primary')
    await click(button('Send to display'))
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(button('Send to display')!.className).toBe('btn')
  })

  it('sends with Ctrl+Enter from the verse box without submitting what is typed there', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await type(VERSE_BOX, 'gen 1:1')
    await press('Enter', { ctrlKey: true }, find(VERSE_BOX)!)
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(passages()).toEqual(['Psalms 23'])
  })

  it('empties the display when nothing is selected', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await press('Escape')
    await press('Enter', { ctrlKey: true })
    expect(sentLabels(api)).toEqual([])
    expect(bar()).toBe('On display: nothing')
  })

  it('stays blank when new verses are sent', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    ;(document.activeElement as HTMLElement).blur()
    await press('b')
    expect(lastSent(api).blank).toBe(true)
    await show('ps 23')
    await click(button('Send to display'))
    expect(lastSent(api)).toMatchObject({ blank: true, groups: [{ label: 'Psalms 23' }] })
    await click(button('Unblank'))
    expect(lastSent(api).blank).toBe(false)
  })
})

describe('highlights', () => {
  it('reach the display when their verses are on it, without sending the selection', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await click(button('Go to Psalms 23'))
    await dragWord('19.23.1')
    await click(button('Apply color'))
    expect(api.addHighlights).toHaveBeenCalledWith([{ bookId: 19, chapter: 23, verse: 1, start: 0, end: 3 }], '#ffd84a')
    expect(sentLabels(api)).toEqual(['John 3:16'])
  })

  it('leave the display as it was when its verses cannot be reloaded', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await dragWord('43.3.16')
    api.loadGroups.mockRejectedValue(new Error('disk gone'))
    await click(button('Remove highlight'))
    expect(api.removeHighlights).toHaveBeenCalled()
    expect(api.present).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })
})

describe("Strong's", () => {
  it('goes to the display at the next send, only when Show on display is ticked', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await clickWord('43.3.16')
    expect(button('Send to display')!.className).toBe('btn')
    await click(find('.strongs-panel__display input'))
    expect(api.present).not.toHaveBeenCalled()
    expect(button('Send to display')!.className).toBe('btn btn--primary')
    await click(button('Send to display'))
    expect(lastSent(api).strongs).toMatchObject({ entry: { id: 'G2316' }, mark: { bookId: 43, chapter: 3, verse: 16, start: 0, end: 3 } })
  })

  it('goes to the display at once with Follow on', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    await click(find('.strongs-panel__display input'))
    await clickWord('43.3.16')
    expect(lastSent(api).strongs).toMatchObject({ entry: { id: 'G2316' } })
  })
})

describe('with Follow on', () => {
  it('sends the selection at once, then every change, including clearing it', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await click(follow())
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(button('Send to display')!.disabled).toBe(true)
    await show('gen 1:1')
    expect(sentLabels(api)).toEqual(['Genesis 1:1'])
    await press('Escape')
    expect(sentLabels(api)).toEqual([])
  })

  it('still keeps reading other chapters private', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    api.present.mockClear()
    await click(button('Next chapter'))
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('ending', () => {
  it('stops, and starts again unblanked with Follow off', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    await click(button('Blank'))
    await click(button('Stop'))
    expect(api.stopPresenting).toHaveBeenCalled()
    expect(find('.present-bar')).toBeNull()
    await click(button('Present ▶'))
    expect(follow().checked).toBe(false)
    expect(lastSent(api).blank).toBe(false)
  })

  it('notices when the display window is closed', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await settle(() => api.onPresentingEnded.mock.calls[0][0]())
    expect(find('.present-bar')).toBeNull()
    expect(api.stopPresenting).not.toHaveBeenCalled()
  })
})

describe('usePresenting.refresh', () => {
  it('reloads only what is on the display, unless something newer was sent', async () => {
    const { renderHook } = await import('../helpers/renderHook')
    const { fakeControlApi, COUNTS } = await import('../helpers/fakeControlApi')
    const { usePresenting } = await import('../../src/renderer/src/control/usePresenting')
    const { parseReferences } = await import('../../src/shared/parser')
    const { createIndex } = await import('../../src/shared/bibleIndex')
    const shownFor = (text: string) => {
      const refs: RefGroup[] = parseReferences(text, createIndex(COUNTS)).groups
      return { passages: refs, groups: fakeGroups(refs), strongs: null }
    }
    const waiting: (() => void)[] = []
    const api = fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    let next = shownFor('jn 3:16')
    const h = renderHook(() => usePresenting(next))
    await settle(() => h.current.start())
    next = shownFor('ps 23') // selected, but not sent
    await settle(() => void h.current.refresh())
    await settle(() => waiting[0]())
    expect(sentLabels(api)).toEqual(['John 3:16'])

    await settle(() => h.current.toggleBlank()) // re-renders with the new selection
    await settle(() => void h.current.refresh())
    await settle(() => h.current.send())
    await settle(() => waiting[1]())
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    h.unmount()
  })
})
````

Modify `tests/renderer/StylePanel.test.tsx`:

````diff
--- a/tests/renderer/StylePanel.test.tsx
+++ b/tests/renderer/StylePanel.test.tsx
@@ -11,8 +11,6 @@ const render = (fonts = ['Arial', 'Georgia']) =>
       styles={DEFAULT_STYLES}
       fonts={fonts}
       onChange={noop}
-      blank={false}
-      onToggleBlank={noop}
     />,
   )
 
@@ -39,7 +37,7 @@ describe('fontOptions', () => {
 describe('StylePanel', () => {
   it('shows every style section and the current scale', () => {
     const out = render()
-    for (const text of ['All headings', 'All verse text', 'Jesus&#x27; words', 'Verse numbers', 'Background', 'A−', 'A+', '100%', 'Blank']) {
+    for (const text of ['All headings', 'All verse text', 'Jesus&#x27; words', 'Verse numbers', 'Background', 'A−', 'A+', '100%']) {
       expect(out).toContain(text)
     }
   })
````

Modify `tests/renderer/keys.test.ts`:

````diff
--- a/tests/renderer/keys.test.ts
+++ b/tests/renderer/keys.test.ts
@@ -42,6 +42,11 @@ describe('keyToAction', () => {
     expect(k('b', false, true)).toBeNull()
   })
 
+  it('sends to the display with Ctrl+Enter, even while typing', () => {
+    expect(keyToAction({ key: 'Enter', ctrlKey: true, inputFocused: true })).toEqual({ type: 'send' })
+    expect(keyToAction({ key: 'Enter', ctrlKey: false, inputFocused: false })).toBeNull()
+  })
+
   it('opens search with Ctrl+F, even while typing', () => {
     expect(k('f', true, true)).toEqual({ type: 'search' })
     expect(k('F', false, true)).toEqual({ type: 'search' })
````

Create `tests/shared/presenting.test.ts`:

````ts
import { describe, expect, it } from 'vitest'
import { parseReferences } from '../../src/shared/parser'
import { NOTHING_SHOWN, shownLabel, toDisplayState, wouldChange, type Shown } from '../../src/shared/presenting'
import type { StrongsEntry } from '../../src/shared/types'
import { fakeIndex } from '../helpers/fakeIndex'

const entry = (id: string): StrongsEntry => ({ id, lemma: '', xlit: '', pron: '', derivation: '', definition: '', kjvDef: '' })
const shown = (text: string, strongs: string | null = null): Shown => ({
  passages: parseReferences(text, fakeIndex).groups, groups: [], strongs: strongs === null ? null : { entry: entry(strongs), mark: null },
})

describe('wouldChange', () => {
  it('compares the passages, in order', () => {
    expect(wouldChange(shown('jn 3:16'), shown('john 3.16'))).toBe(false)
    expect(wouldChange(shown('jn 3:16'), shown('jn 3:17'))).toBe(true)
    expect(wouldChange(shown('jn 3:16, ps 23'), shown('ps 23, jn 3:16'))).toBe(true)
    expect(wouldChange(shown('jn 3:16'), NOTHING_SHOWN)).toBe(true)
  })

  it("compares the Strong's entry, but only when there are verses to show it with", () => {
    expect(wouldChange(shown('jn 3:16'), shown('jn 3:16', 'G25'))).toBe(true)
    expect(wouldChange(shown('jn 3:16', 'G25'), shown('jn 3:16', 'G25'))).toBe(false)
    expect(wouldChange(NOTHING_SHOWN, shown('', 'G25'))).toBe(false)
  })
})

describe('shownLabel', () => {
  it('names the passages, or nothing, and says when blanked', () => {
    expect(shownLabel(shown('jn 3:16, ps 23'), false)).toBe('John 3:16, Psalms 23')
    expect(shownLabel(NOTHING_SHOWN, false)).toBe('nothing')
    expect(shownLabel(shown('ps 23'), true)).toBe('Psalms 23 (blank)')
  })
})

describe('toDisplayState', () => {
  it('holds exactly what the display needs', () => {
    expect(toDisplayState(NOTHING_SHOWN, true)).toEqual({ groups: [], strongs: null, blank: true })
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/Presenting.test.tsx tests/renderer/StylePanel.test.tsx tests/renderer/keys.test.ts tests/shared/presenting.test.ts`
Expected: FAIL. The `presenting` module does not exist, there is no Present button, and Ctrl+Enter does nothing.

- [ ] **Step 3: Write the rules and the hook**

`start` sends before it opens the window, because the window asks for its contents as soon as it loads.

Create `src/renderer/src/control/usePresenting.ts`:

````ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { NOTHING_SHOWN, toDisplayState, wouldChange, type Shown } from '../../../shared/presenting'

export interface Presenting {
  presenting: boolean
  follow: boolean
  blank: boolean
  /** What the display shows now. */
  shown: Shown
  /** Sending would change the display. */
  changed: boolean
  start(): void
  stop(): void
  send(): void
  setFollow(on: boolean): void
  toggleBlank(): void
  /** Reloads the verses already on the display, e.g. after a highlight. Never sends anything new. */
  refresh(): Promise<void>
}

/**
 * The only code that tells the display what to show. It keeps its own snapshot, so changes to the
 * selection (`next`) stay private until they are sent, or Follow is on.
 */
export function usePresenting(next: Shown): Presenting {
  const [presenting, setPresenting] = useState(false)
  const [follow, setFollow] = useState(false)
  const [blank, setBlank] = useState(false)
  const [shown, setShown] = useState<Shown>(NOTHING_SHOWN)
  const live = useRef({ presenting: false, blank: false, shown: NOTHING_SHOWN })

  const put = useCallback((now: Shown, isBlank: boolean) => {
    live.current = { ...live.current, shown: now, blank: isBlank }
    setShown(now)
    setBlank(isBlank)
    window.bible.control.present(toDisplayState(now, isBlank))
  }, [])

  const ended = useCallback(() => {
    live.current = { presenting: false, blank: false, shown: NOTHING_SHOWN }
    setPresenting(false)
    setFollow(false)
    setBlank(false)
    setShown(NOTHING_SHOWN)
  }, [])

  useEffect(() => window.bible.control.onPresentingEnded(ended), [ended])

  useEffect(() => {
    if (follow) put(next, live.current.blank)
  }, [follow, next.groups, next.strongs])

  return {
    presenting,
    follow,
    blank,
    shown,
    changed: wouldChange(shown, next),
    start: () => {
      if (live.current.presenting) return
      live.current.presenting = true
      setPresenting(true)
      // Sent first: the display window asks for it as soon as it opens.
      put(next, false)
      void window.bible.control.startPresenting()
    },
    stop: () => {
      ended()
      void window.bible.control.stopPresenting()
    },
    send: () => {
      if (live.current.presenting) put(next, live.current.blank)
    },
    setFollow,
    toggleBlank: () => {
      if (live.current.presenting) put(live.current.shown, !live.current.blank)
    },
    refresh: async () => {
      const before = live.current.shown
      if (!live.current.presenting || before.passages.length === 0) return
      // If they cannot be loaded, the display stays as it was.
      const groups = await window.bible.control.loadGroups(before.passages).catch(() => null)
      // Something else was sent while these were loading: that is newer.
      if (groups && live.current.shown === before) put({ ...before, groups }, live.current.blank)
    },
  }
}
````

Create `src/shared/presenting.ts`:

````ts
import type { DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'

/** A snapshot of what was last sent to the display, or what would be sent now. */
export interface Shown {
  passages: RefGroup[]
  groups: DisplayGroup[]
  strongs: DisplayStrongs | null
}

export const NOTHING_SHOWN: Shown = { passages: [], groups: [], strongs: null }

// Highlights are left out: they reach the display by themselves.
const keyOf = ({ passages, strongs }: Shown) =>
  JSON.stringify([
    passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
    // Without verses the display shows no Strong's entry either.
    strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
  ])

/** Whether sending `next` would change what the display shows. */
export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)

export const toDisplayState = ({ groups, strongs }: Shown, blank: boolean): DisplayState => ({ groups, strongs, blank })

export function shownLabel({ passages }: Shown, blank: boolean): string {
  const what = passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
  return blank ? `${what} (blank)` : what
}
````

- [ ] **Step 4: Add the bar and the shortcut**

The two text boxes ignore Ctrl+Enter so that it reaches the window instead of submitting what is typed.

Create `src/renderer/src/control/PresentBar.tsx`:

````tsx
import { shownLabel } from '../../../shared/presenting'
import type { ScrollCommand } from '../../../shared/types'
import type { Presenting } from './usePresenting'

interface Props {
  presenting: Presenting
  onScroll(cmd: ScrollCommand): void
  onScale(dir: 1 | -1): void
}

/** Controls for the display, shown only while presenting. */
export function PresentBar({ presenting: p, onScroll, onScale }: Props) {
  const label = shownLabel(p.shown, p.blank)
  return (
    <div className="present-bar" role="toolbar" aria-label="Display">
      <span className="present-bar__shown" title={label}>
        On display: <strong>{label}</strong>
      </span>
      <button
        type="button"
        className={p.changed && !p.follow ? 'btn btn--primary' : 'btn'}
        title="Send the selected verses to the display (Ctrl+Enter)"
        disabled={p.follow}
        onClick={p.send}
      >
        Send to display
      </button>
      <label className="present-bar__follow" title="Send every change to the selected verses at once">
        <input
          type="checkbox"
          checked={p.follow}
          onChange={e => {
            p.setFollow(e.target.checked)
            e.currentTarget.blur() // so B and the arrow keys work straight away
          }}
        />{' '}
        Follow
      </label>
      <button type="button" className={p.blank ? 'btn btn--active' : 'btn'} title="Hide or show the verses on the display (B)" onClick={p.toggleBlank}>
        {p.blank ? 'Unblank' : 'Blank'}
      </button>
      <button type="button" className="btn" title="Scroll the display up" onClick={() => onScroll({ kind: 'pageUp' })}>
        ▲
      </button>
      <button type="button" className="btn" title="Scroll the display down" onClick={() => onScroll({ kind: 'pageDown' })}>
        ▼
      </button>
      <button type="button" className="btn" title="Smaller text on the display" onClick={() => onScale(-1)}>
        A−
      </button>
      <button type="button" className="btn" title="Bigger text on the display" onClick={() => onScale(1)}>
        A+
      </button>
      <button type="button" className="btn" title="Stop presenting and close the display" onClick={p.stop}>
        Stop
      </button>
    </div>
  )
}
````

Modify `src/renderer/src/control/ReferenceInput.tsx`:

````diff
--- a/src/renderer/src/control/ReferenceInput.tsx
+++ b/src/renderer/src/control/ReferenceInput.tsx
@@ -38,6 +38,8 @@ export function ReferenceInput({ value, onChange, onSubmit, errors, index, input
   }
 
   const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
+    // Ctrl+Enter sends to the display; the study window handles it.
+    if (e.ctrlKey && e.key === 'Enter') return
     if (books.length > 0) {
       if (e.key === 'ArrowDown') {
         e.preventDefault()
````

Modify `src/renderer/src/control/SearchPanel.tsx`:

````diff
--- a/src/renderer/src/control/SearchPanel.tsx
+++ b/src/renderer/src/control/SearchPanel.tsx
@@ -45,6 +45,8 @@ export function SearchPanel({ inputRef, text, mode, scope, state, selected, onTe
   const status = searchStatus(text, state, scope)
 
   const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
+    // Ctrl+Enter sends to the display; the study window handles it.
+    if (e.ctrlKey && e.key === 'Enter') return
     const action = searchKeyAction(e.key, text)
     if (!action) return
     // preventDefault also tells the window-level shortcut handler to leave this key alone.
````

Modify `src/renderer/src/control/StylePanel.tsx`:

````diff
--- a/src/renderer/src/control/StylePanel.tsx
+++ b/src/renderer/src/control/StylePanel.tsx
@@ -7,8 +7,6 @@ interface Props {
   styles: Styles
   fonts: string[]
   onChange(styles: Styles): void
-  blank: boolean
-  onToggleBlank(): void
 }
 
 function SizeField({ value, onChange }: { value: number; onChange(size: number): void }) {
@@ -33,7 +31,7 @@ function SizeField({ value, onChange }: { value: number; onChange(size: number):
   )
 }
 
-export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank }: Props) {
+export function StylePanel({ styles, fonts, onChange }: Props) {
   const set = (patch: Partial<Styles>) => onChange({ ...styles, ...patch })
   const setHeading = (patch: Partial<Styles['heading']>) => set({ heading: { ...styles.heading, ...patch } })
   const setVerse = (patch: Partial<TextStyle>) => set({ verse: { ...styles.verse, ...patch } })
@@ -50,9 +48,6 @@ export function StylePanel({ styles, fonts, onChange, blank, onToggleBlank }: Pr
           <button type="button" className="btn" title="Bigger" onClick={() => set({ scale: stepScale(styles.scale, 1) })}>
             A+
           </button>
-          <button type="button" className={`btn${blank ? ' btn--active' : ''}`} title="Blank the display (B)" onClick={onToggleBlank}>
-            {blank ? 'Unblank' : 'Blank'}
-          </button>
         </div>
         <label className="field">
           <span className="field-label">Layout</span>
````

Modify `src/renderer/src/control/keys.ts`:

````diff
--- a/src/renderer/src/control/keys.ts
+++ b/src/renderer/src/control/keys.ts
@@ -7,6 +7,7 @@ export type KeyAction =
   | { type: 'clear' }
   | { type: 'help' }
   | { type: 'search' }
+  | { type: 'send' }
 
 export interface KeyInfo {
   key: string
@@ -23,6 +24,7 @@ export function keyToAction(k: KeyInfo): KeyAction | null {
   if (k.ctrlKey) {
     if (k.key === '=' || k.key === '+') return { type: 'scale', dir: 1 }
     if (k.key === '-' || k.key === '_') return { type: 'scale', dir: -1 }
+    if (k.key === 'Enter') return { type: 'send' }
     if (k.key === 'f' || k.key === 'F') return { type: 'search' }
     return null
   }
````

- [ ] **Step 5: Connect them, and stop opening the display at startup**

Modify `src/main/index.ts`:

````diff
--- a/src/main/index.ts
+++ b/src/main/index.ts
@@ -118,7 +118,6 @@ if (!app.requestSingleInstanceLock()) {
     })
 
     control = createControlWindow()
-    display.start()
     control.on('closed', () => {
       control = null
       app.quit()
````

Modify `src/renderer/src/control/ControlScreen.tsx`:

````diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -10,7 +10,7 @@ import { buildPrintHtml } from '../../../shared/printHtml'
 import { DEFAULT_SEARCH_PREFS, hitReference, parseSearchPrefix, type SearchPrefs, type SearchQuery } from '../../../shared/search'
 import { lookupTarget, type VersePoint } from '../../../shared/strongs'
 import { DEFAULT_STUDY_PREFS, stepReadingSize } from '../../../shared/studyPrefs'
-import type { Styles } from '../../../shared/styles'
+import { stepScale, type Styles } from '../../../shared/styles'
 import { themeVars } from '../../../shared/theme'
 import type { DisplayInfo, RefError, RefGroup, ScrollCommand, VerseRange } from '../../../shared/types'
 import { scrollTarget } from '../display/scroll'
@@ -22,6 +22,7 @@ import { ImportedList } from './ImportedList'
 import { keyToAction } from './keys'
 import { ListTabs, type ListTab } from './ListTabs'
 import { MonitorSelect } from './MonitorSelect'
+import { PresentBar } from './PresentBar'
 import { PreviewPanel } from './PreviewPanel'
 import { ReadingPane } from './ReadingPane'
 import { RecentList } from './RecentList'
@@ -34,6 +35,7 @@ import { displayStrongs, followLink, goBack, INITIAL_STRONGS, showLookup, type S
 import { StylePanel } from './StylePanel'
 import { TextStyleDialog } from './TextStyleDialog'
 import { useBibleIndex } from './useBibleIndex'
+import { usePresenting } from './usePresenting'
 import { useReading } from './useReading'
 import { useSearch } from './useSearch'
 import { useSelection } from './useSelection'
@@ -54,7 +56,6 @@ export function ControlScreen() {
   const prefs = savedPrefs ?? DEFAULT_STUDY_PREFS
   const { folded, fold } = usePanels()
   const paneRef = useRef<HTMLDivElement>(null)
-  const [blank, setBlank] = useState(false)
   const [recent, setRecent] = useState<string[]>([])
   const [imported, setImported] = useState<string[]>([])
   const [listSel, setListSel] = useState<{ list: 'imported' | 'recent'; sel: ListSelection }>({
@@ -80,6 +81,7 @@ export function ControlScreen() {
   const [strongsMark, setStrongsMark] = useState<VerseRange | null>(null)
   const [strongsOnDisplay, setStrongsOnDisplay] = useState(false)
   const shownStrongs = useMemo(() => displayStrongs(strongs, strongsOnDisplay, strongsMark), [strongs, strongsOnDisplay, strongsMark])
+  const presenting = usePresenting({ passages: selection.passages, groups: selection.groups, strongs: shownStrongs })
   const [scrollTop, setScrollTop] = useState(0)
   const [words, setWords] = useState<VerseRange[]>([])
   const [saveNotice, setSaveNotice] = useState<string | null>(null)
@@ -120,11 +122,6 @@ export function ControlScreen() {
     if (reading.group) updatePrefs({ chapter: reading.chapter })
   }, [reading.chapter])
 
-  // The one place the display is told what to show: verses, blank, and the Strong's band.
-  useEffect(() => {
-    api().present({ groups: selection.groups, blank, strongs: shownStrongs })
-  }, [selection.groups, blank, shownStrongs])
-
   // New results invalidate the old selection.
   useEffect(() => setSearchSel(EMPTY_SELECTION), [search.hits])
 
@@ -191,8 +188,6 @@ export function ControlScreen() {
     setRecent(await api().listRecent())
   }
 
-  const toggleBlank = () => setBlank(b => !b)
-
   const updateStyles = (next: Styles) => {
     setStyles(next)
     void api().setStyles(next)
@@ -205,6 +200,7 @@ export function ControlScreen() {
     setWords([])
     reading.reload()
     selection.reload()
+    await presenting.refresh()
   }
   const highlight = (color: string) => changeHighlight(() => api().addHighlights(words, color))
   const removeHighlight = () => changeHighlight(() => api().removeHighlights(words))
@@ -392,8 +388,8 @@ export function ControlScreen() {
   const stepText = (dir: 1 | -1) => updatePrefs({ text: { ...prefs.text, size: stepReadingSize(prefs.text.size, dir) } })
 
   const dialogOpen = exportOpen || styleOpen
-  const latest = useRef({ toggleBlank, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText })
-  latest.current = { toggleBlank, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText }
+  const latest = useRef({ presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText })
+  latest.current = { presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText }
 
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
@@ -419,7 +415,8 @@ export function ControlScreen() {
       else if (action.type === 'clear') cur.clear()
       else if (action.type === 'help') setHelpOpen(true)
       else if (action.type === 'search') cur.openSearch()
-      else cur.toggleBlank()
+      else if (action.type === 'send') cur.presenting.send()
+      else cur.presenting.toggleBlank()
     }
     window.addEventListener('keydown', onKey)
     return () => window.removeEventListener('keydown', onKey)
@@ -427,9 +424,6 @@ export function ControlScreen() {
 
   return (
     <div className="control" style={{ ...themeVars(prefs.theme), colorScheme: prefs.theme }}>
-      {!info.secondMonitor && info.chosenMonitorId === null && (
-        <div className="banner">No second monitor detected — the display is showing in a window on this screen.</div>
-      )}
       <div className="toolbar">
         <div className="toolbar__verses">
           <ReferenceInput
@@ -459,7 +453,22 @@ export function ControlScreen() {
         <button type="button" className="btn" title="Help (F1)" onClick={() => setHelpOpen(true)}>
           ? Help
         </button>
+        {!presenting.presenting && (
+          <button type="button" className="btn btn--primary" title="Show the selected verses on the display" onClick={presenting.start}>
+            Present ▶
+          </button>
+        )}
       </div>
+      {presenting.presenting && (
+        <PresentBar
+          presenting={presenting}
+          onScroll={cmd => api().scroll(cmd)}
+          onScale={dir => styles && updateStyles({ ...styles, scale: stepScale(styles.scale, dir) })}
+        />
+      )}
+      {presenting.presenting && !info.secondMonitor && info.chosenMonitorId === null && (
+        <div className="banner">No second monitor detected — the display is showing in a window on this screen.</div>
+      )}
 
       <div className={`columns${folded.find ? ' columns--find-folded' : ''}${folded.study ? ' columns--study-folded' : ''}`}>
         <SidePanel side="left" label="Find" className="panel--side" collapsed={folded.find} onToggle={() => fold('find', !folded.find)}>
@@ -548,13 +557,13 @@ export function ControlScreen() {
         />
 
         <SidePanel side="right" label="Study" className="panel--side" collapsed={folded.study} onToggle={() => fold('study', !folded.study)}>
-          {styles && (
+          {presenting.presenting && styles && (
             <Section title="Display" className="section--display" folded={folded.display} onFold={f => fold('display', f)}>
               <PreviewPanel
-                groups={selection.groups}
-                strongs={shownStrongs}
+                groups={presenting.shown.groups}
+                strongs={presenting.shown.strongs}
                 styles={styles}
-                blank={blank}
+                blank={presenting.blank}
                 info={info}
                 scrollTop={scrollTop}
                 onScroll={cmd => api().scroll(cmd)}
@@ -576,7 +585,7 @@ export function ControlScreen() {
       {styleOpen && styles && (
         <TextStyleDialog onClose={() => setStyleOpen(false)}>
           <MonitorSelect monitors={info.monitors} chosenId={info.chosenMonitorId} onChange={id => void api().setDisplayMonitor(id)} />
-          <StylePanel styles={styles} fonts={fonts} onChange={updateStyles} blank={blank} onToggleBlank={toggleBlank} />
+          <StylePanel styles={styles} fonts={fonts} onChange={updateStyles} />
         </TextStyleDialog>
       )}
       {exportOpen && index && (
````

Modify `src/renderer/src/control/control.css`:

````diff
--- a/src/renderer/src/control/control.css
+++ b/src/renderer/src/control/control.css
@@ -25,6 +25,32 @@
   min-width: 0;
 }
 
+.present-bar {
+  display: flex;
+  align-items: center;
+  flex-wrap: wrap;
+  gap: 8px;
+  margin: 8px 8px 0;
+  padding: 6px 10px;
+  background: var(--current);
+  border: 1px solid var(--accent);
+  border-radius: 6px;
+}
+
+.present-bar__shown {
+  flex: 1;
+  min-width: 160px;
+  overflow: hidden;
+  text-overflow: ellipsis;
+  white-space: nowrap;
+}
+
+.present-bar__follow {
+  display: flex;
+  align-items: center;
+  gap: 4px;
+}
+
 .columns {
   display: grid;
   grid-template-columns: 290px minmax(0, 1fr) 320px;
````

- [ ] **Step 6: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (536 tests), no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/main/index.ts src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/PresentBar.tsx src/renderer/src/control/ReferenceInput.tsx src/renderer/src/control/SearchPanel.tsx src/renderer/src/control/StylePanel.tsx src/renderer/src/control/control.css src/renderer/src/control/keys.ts src/renderer/src/control/usePresenting.ts src/shared/presenting.ts tests/helpers/studyWindow.tsx tests/renderer/Presenting.test.tsx tests/renderer/StylePanel.test.tsx tests/renderer/keys.test.ts tests/shared/presenting.test.ts
git commit -m "feat: present verses on the second monitor only when asked" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 8: Dark look and Text style window

The colors already come from variables, so the switch only changes the variables on the root element.

**Files:**
- Create: `src/renderer/src/control/ReadingTextPanel.tsx`, `src/renderer/src/control/SizeField.tsx`
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/StylePanel.tsx`, `src/renderer/src/control/TextStyleDialog.tsx`
- Test (create): `tests/renderer/themeCss.test.ts`
- Test (modify): `tests/renderer/StudyWindow.test.tsx`

**Interfaces:**
- Consumes: `themeVars` (Task 2); `ReadingText`, `READING_SIZE_MIN`/`MAX` (Task 1); `MonitorSelect`, `FontSelect` as they are today.
- Produces: `<SizeField value min max onChange />`; `<ReadingTextPanel text fonts onChange />`; `<TextStyleDialog fonts text onText styles onStyles monitors chosenMonitorId onMonitor onClose />`.

- [ ] **Step 1: Write the failing tests**

Modify `tests/renderer/StudyWindow.test.tsx`:

````diff
--- a/tests/renderer/StudyWindow.test.tsx
+++ b/tests/renderer/StudyWindow.test.tsx
@@ -1,6 +1,7 @@
 // @vitest-environment jsdom
 import { afterEach, describe, expect, it, vi } from 'vitest'
 import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
+import { THEMES } from '../../src/shared/theme'
 import { settle } from '../helpers/renderHook'
 import { all, button, click, closeStudyWindow, find, marked, openStudyWindow, passages, press, show, title, type, VERSE_BOX } from '../helpers/studyWindow'
 
@@ -120,6 +121,37 @@ describe('finding verses', () => {
   })
 })
 
+describe('appearance', () => {
+  it('switches the whole window, but not the display, between Light and Dark and remembers it', async () => {
+    const api = await openStudyWindow()
+    const root = find('.control')!
+    expect(root.style.getPropertyValue('--panel')).toBe(THEMES.light.panel)
+    await click(button('Dark'))
+    expect(root.style.getPropertyValue('--panel')).toBe(THEMES.dark.panel)
+    expect(root.style.colorScheme).toBe('dark')
+    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'dark' }))
+    expect(api.setStyles).not.toHaveBeenCalled()
+    expect(button('Light')).toBeDefined()
+  })
+
+  it('keeps reading text and display text separate', async () => {
+    const api = await openStudyWindow()
+    await click(button('Text style'))
+    await type('.text-style input[type="number"]', '24')
+    await click(find('.text-style input[type="checkbox"]'))
+    expect(find('.reading')!.style.fontSize).toBe('24px')
+    expect(find('.reading__number')).toBeNull()
+    expect(api.setStyles).not.toHaveBeenCalled()
+
+    api.setStudyPrefs.mockClear()
+    await click(button('Display'))
+    await click(button('Bigger'))
+    expect(api.setStyles).toHaveBeenCalled()
+    expect(api.setStudyPrefs).not.toHaveBeenCalled()
+    expect(find('.text-style')!.textContent).toContain('Display on')
+  })
+})
+
 describe('columns and sections', () => {
   it('folds and remembers each one', async () => {
     const api = await openStudyWindow()
````

Create `tests/renderer/themeCss.test.ts`:

````ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeVars } from '../../src/shared/theme'

const css = (name: string) => readFileSync(join(__dirname, '../../src/renderer/src/control', name), 'utf8')

describe.each(['control.css', 'reading.css'])('%s', name => {
  it('uses only colors that change with Light and Dark', () => {
    // Shadows are black in both looks, so lines that draw one are allowed.
    const lines = css(name).split('\n').filter(l => !l.includes('box-shadow'))
    expect(lines.filter(l => /#[0-9a-f]{3,8}\b/i.test(l))).toEqual([])
  })

  it('uses only variables that exist', () => {
    const known = new Set(Object.keys(themeVars('light')))
    const used = [...css(name).matchAll(/var\((--[\w-]+)/g)].map(m => m[1])
    expect(used.filter(v => !known.has(v))).toEqual([])
  })
})
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/StudyWindow.test.tsx tests/renderer/themeCss.test.ts`
Expected: FAIL. There is no Dark button or Reading tab. `themeCss.test.ts` passes already: it guards the styles from Task 5.

- [ ] **Step 3: Write the Text style window**

`SizeField` moves out of `StylePanel` unchanged, except that its limits are now props.

Create `src/renderer/src/control/ReadingTextPanel.tsx`:

````tsx
import { READING_SIZE_MAX, READING_SIZE_MIN, type ReadingText } from '../../../shared/studyPrefs'
import { FontSelect } from './FontSelect'
import { SizeField } from './SizeField'

interface Props {
  text: ReadingText
  fonts: string[]
  onChange(text: ReadingText): void
}

/** Text settings for the reading pane. Its colors come from Light or Dark. */
export function ReadingTextPanel({ text, fonts, onChange }: Props) {
  const set = (patch: Partial<ReadingText>) => onChange({ ...text, ...patch })
  return (
    <div className="style-panel">
      <FontSelect label="Font" fonts={fonts} value={text.font} onChange={font => set({ font })} />
      <SizeField value={text.size} min={READING_SIZE_MIN} max={READING_SIZE_MAX} onChange={size => set({ size })} />
      <label className="field">
        <span className="field-label">Layout</span>
        <select value={text.layout} onChange={e => set({ layout: e.target.value === 'paragraph' ? 'paragraph' : 'lines' })}>
          <option value="lines">Each verse on its own line</option>
          <option value="paragraph">Verses as a paragraph</option>
        </select>
      </label>
      <label className="field field--inline">
        <input type="checkbox" checked={text.numbers} onChange={e => set({ numbers: e.target.checked })} /> Show verse numbers
      </label>
    </div>
  )
}
````

Create `src/renderer/src/control/SizeField.tsx`:

````tsx
import { useEffect, useState } from 'react'

interface Props {
  value: number
  min: number
  max: number
  onChange(size: number): void
}

/** A text size box. Half-typed or out-of-range numbers are not applied, and are dropped on leaving it. */
export function SizeField({ value, min, max, onChange }: Props) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  return (
    <label className="field">
      <span className="field-label">Size</span>
      <input
        type="number"
        min={min}
        max={max}
        value={draft}
        onChange={e => {
          setDraft(e.target.value)
          const n = Number(e.target.value)
          if (Number.isInteger(n) && n >= min && n <= max) onChange(n)
        }}
        onBlur={() => setDraft(String(value))}
      />
    </label>
  )
}
````

Modify `src/renderer/src/control/StylePanel.tsx`:

````diff
--- a/src/renderer/src/control/StylePanel.tsx
+++ b/src/renderer/src/control/StylePanel.tsx
@@ -1,7 +1,11 @@
-import { useEffect, useState } from 'react'
 import { stepScale, type Styles, type TextStyle } from '../../../shared/styles'
 import { ColorField } from './ColorField'
 import { FontSelect } from './FontSelect'
+import { SizeField } from './SizeField'
+
+/** Sizes allowed on the display. */
+const SIZE_MIN = 8
+const SIZE_MAX = 200
 
 interface Props {
   styles: Styles
@@ -9,28 +13,6 @@ interface Props {
   onChange(styles: Styles): void
 }
 
-function SizeField({ value, onChange }: { value: number; onChange(size: number): void }) {
-  const [draft, setDraft] = useState(String(value))
-  useEffect(() => setDraft(String(value)), [value])
-  return (
-    <label className="field">
-      <span className="field-label">Size</span>
-      <input
-        type="number"
-        min={8}
-        max={200}
-        value={draft}
-        onChange={e => {
-          setDraft(e.target.value)
-          const n = Number(e.target.value)
-          if (Number.isInteger(n) && n >= 8 && n <= 200) onChange(n)
-        }}
-        onBlur={() => setDraft(String(value))}
-      />
-    </label>
-  )
-}
-
 export function StylePanel({ styles, fonts, onChange }: Props) {
   const set = (patch: Partial<Styles>) => onChange({ ...styles, ...patch })
   const setHeading = (patch: Partial<Styles['heading']>) => set({ heading: { ...styles.heading, ...patch } })
@@ -62,7 +44,7 @@ export function StylePanel({ styles, fonts, onChange }: Props) {
       <section>
         <h3 className="panel__title">All headings</h3>
         <FontSelect label="Font" fonts={fonts} value={styles.heading.font} onChange={font => setHeading({ font })} />
-        <SizeField value={styles.heading.size} onChange={size => setHeading({ size })} />
+        <SizeField value={styles.heading.size} min={SIZE_MIN} max={SIZE_MAX} onChange={size => setHeading({ size })} />
         <ColorField label="Color" value={styles.heading.color} onChange={color => setHeading({ color })} />
         <label className="field field--inline">
           <input type="checkbox" checked={styles.heading.bold} onChange={e => setHeading({ bold: e.target.checked })} /> Bold
@@ -72,7 +54,7 @@ export function StylePanel({ styles, fonts, onChange }: Props) {
       <section>
         <h3 className="panel__title">All verse text</h3>
         <FontSelect label="Font" fonts={fonts} value={styles.verse.font} onChange={font => setVerse({ font })} />
-        <SizeField value={styles.verse.size} onChange={size => setVerse({ size })} />
+        <SizeField value={styles.verse.size} min={SIZE_MIN} max={SIZE_MAX} onChange={size => setVerse({ size })} />
         <ColorField label="Color" value={styles.verse.color} onChange={color => setVerse({ color })} />
       </section>
 
````

Modify `src/renderer/src/control/TextStyleDialog.tsx`:

````diff
--- a/src/renderer/src/control/TextStyleDialog.tsx
+++ b/src/renderer/src/control/TextStyleDialog.tsx
@@ -1,11 +1,34 @@
-import { useEffect, type ReactNode } from 'react'
+import { useEffect, useState } from 'react'
+import type { ReadingText } from '../../../shared/studyPrefs'
+import type { Styles } from '../../../shared/styles'
+import type { MonitorInfo } from '../../../shared/types'
+import { MonitorSelect } from './MonitorSelect'
+import { ReadingTextPanel } from './ReadingTextPanel'
+import { StylePanel } from './StylePanel'
+
+type Tab = 'reading' | 'display'
+
+const TABS: { id: Tab; label: string }[] = [
+  { id: 'reading', label: 'Reading' },
+  { id: 'display', label: 'Display' },
+]
 
 interface Props {
+  fonts: string[]
+  text: ReadingText
+  onText(text: ReadingText): void
+  styles: Styles
+  onStyles(styles: Styles): void
+  monitors: MonitorInfo[]
+  chosenMonitorId: number | null
+  onMonitor(id: number | null): void
   onClose(): void
-  children: ReactNode
 }
 
-export function TextStyleDialog({ onClose, children }: Props) {
+export function TextStyleDialog(props: Props) {
+  const { fonts, onClose } = props
+  const [tab, setTab] = useState<Tab>('reading')
+
   // Runs before the study window's own key handler, so Esc only closes this dialog.
   useEffect(() => {
     const onKey = (e: KeyboardEvent) => {
@@ -25,7 +48,28 @@ export function TextStyleDialog({ onClose, children }: Props) {
         <button type="button" className="icon-btn help-close" aria-label="Close text style" autoFocus onClick={onClose}>
           ✕
         </button>
-        {children}
+        <div className="list-tabs" role="tablist">
+          {TABS.map(t => (
+            <button
+              key={t.id}
+              type="button"
+              role="tab"
+              aria-selected={t.id === tab}
+              className={t.id === tab ? 'list-tab is-active' : 'list-tab'}
+              onClick={() => setTab(t.id)}
+            >
+              {t.label}
+            </button>
+          ))}
+        </div>
+        {tab === 'reading' ? (
+          <ReadingTextPanel text={props.text} fonts={fonts} onChange={props.onText} />
+        ) : (
+          <>
+            <MonitorSelect monitors={props.monitors} chosenId={props.chosenMonitorId} onChange={props.onMonitor} />
+            <StylePanel styles={props.styles} fonts={fonts} onChange={props.onStyles} />
+          </>
+        )}
       </div>
     </div>
   )
````

- [ ] **Step 4: Connect it and add the switch**

Modify `src/renderer/src/control/ControlScreen.tsx`:

````diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -21,7 +21,6 @@ import { HelpPanel } from './HelpPanel'
 import { ImportedList } from './ImportedList'
 import { keyToAction } from './keys'
 import { ListTabs, type ListTab } from './ListTabs'
-import { MonitorSelect } from './MonitorSelect'
 import { PresentBar } from './PresentBar'
 import { PreviewPanel } from './PreviewPanel'
 import { ReadingPane } from './ReadingPane'
@@ -32,7 +31,6 @@ import { Section } from './Section'
 import { SidePanel } from './SidePanel'
 import { StrongsPanel } from './StrongsPanel'
 import { displayStrongs, followLink, goBack, INITIAL_STRONGS, showLookup, type StrongsState, type StrongsView } from './strongsState'
-import { StylePanel } from './StylePanel'
 import { TextStyleDialog } from './TextStyleDialog'
 import { useBibleIndex } from './useBibleIndex'
 import { usePresenting } from './usePresenting'
@@ -387,6 +385,7 @@ export function ControlScreen() {
 
   const stepText = (dir: 1 | -1) => updatePrefs({ text: { ...prefs.text, size: stepReadingSize(prefs.text.size, dir) } })
 
+  const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
   const dialogOpen = exportOpen || styleOpen
   const latest = useRef({ presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText })
   latest.current = { presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText }
@@ -447,6 +446,14 @@ export function ControlScreen() {
         <button type="button" className="btn" disabled={!styles} onClick={() => setStyleOpen(true)}>
           Text style
         </button>
+        <button
+          type="button"
+          className="btn"
+          title={`Use the ${otherTheme} look for this window`}
+          onClick={() => updatePrefs({ theme: otherTheme })}
+        >
+          {otherTheme === 'dark' ? 'Dark' : 'Light'}
+        </button>
         <button type="button" className="btn" disabled={!index} onClick={() => setExportOpen(true)}>
           Export…
         </button>
@@ -583,10 +590,17 @@ export function ControlScreen() {
       </div>
 
       {styleOpen && styles && (
-        <TextStyleDialog onClose={() => setStyleOpen(false)}>
-          <MonitorSelect monitors={info.monitors} chosenId={info.chosenMonitorId} onChange={id => void api().setDisplayMonitor(id)} />
-          <StylePanel styles={styles} fonts={fonts} onChange={updateStyles} />
-        </TextStyleDialog>
+        <TextStyleDialog
+          fonts={fonts}
+          text={prefs.text}
+          onText={text => updatePrefs({ text })}
+          styles={styles}
+          onStyles={updateStyles}
+          monitors={info.monitors}
+          chosenMonitorId={info.chosenMonitorId}
+          onMonitor={id => void api().setDisplayMonitor(id)}
+          onClose={() => setStyleOpen(false)}
+        />
       )}
       {exportOpen && index && (
         <ExportPanel
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (542 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/ReadingTextPanel.tsx src/renderer/src/control/SizeField.tsx src/renderer/src/control/StylePanel.tsx src/renderer/src/control/TextStyleDialog.tsx tests/renderer/StudyWindow.test.tsx tests/renderer/themeCss.test.ts
git commit -m "feat: Dark look and separate text styles for reading and display" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 9: Help and README

Both describe the old layout in many places, and PgUp/PgDn, Esc and Ctrl −/+ now mean something else.

**Files:**
- Modify: `README.md`, `src/renderer/src/control/HelpPanel.tsx`
- Test (modify): `tests/renderer/HelpPanel.test.tsx`

**Interfaces:**
- Consumes: the finished window.
- Produces: nothing used by other code.

- [ ] **Step 1: Write the failing tests**

Modify `tests/renderer/HelpPanel.test.tsx`:

````diff
--- a/tests/renderer/HelpPanel.test.tsx
+++ b/tests/renderer/HelpPanel.test.tsx
@@ -18,7 +18,7 @@ describe('HelpPanel', () => {
     }
   })
 
-  it('explains Clear in the preview right-click menu', () => {
+  it("explains Clear in the reading pane's right-click menu", () => {
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
     expect(out).toMatch(/Right-click[^<]*<strong>Clear<\/strong>/)
     expect(out).toContain('<strong>Add to Recent</strong>')
@@ -75,6 +75,25 @@ describe('HelpPanel', () => {
   it("explains Strong's lookups", () => {
     const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
     expect(out).toContain('Strong&#x27;s')
-    expect(out).toContain('Click a word in the live preview')
+    expect(out).toContain('Click a word in the reading pane')
+  })
+
+  it('explains the reading pane, the two looks and text style', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['<h3>Reading</h3>', 'Selected verses', 'Click a verse number', '<strong>Dark</strong>', '<h3>Text style</h3>', 'Display on']) {
+      expect(out).toContain(text)
+    }
+  })
+
+  it('explains presenting, and Blank for a short pause', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['<strong>Present</strong>', '<strong>Send to display</strong>', '<strong>Follow</strong>', 'For a short pause, use', 'private']) {
+      expect(out).toContain(text)
+    }
+  })
+
+  it('no longer mentions the old layout', () => {
+    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
+    for (const text of ['live preview', 'right panel', 'Search tab', 'Hide settings']) expect(out).not.toContain(text)
   })
 })
````

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL. Help does not mention the reading pane or presenting, and still mentions the live preview.

- [ ] **Step 3: Rewrite Help**

Modify `src/renderer/src/control/HelpPanel.tsx`:

````diff
--- a/src/renderer/src/control/HelpPanel.tsx
+++ b/src/renderer/src/control/HelpPanel.tsx
@@ -25,8 +25,26 @@ export function HelpPanel({ version, onClose }: Props) {
           ✕
         </button>
 
+        <h3>The window</h3>
+        <p>
+          <strong>Find</strong> on the left has Browse, Search and Lists. The middle is for reading.{' '}
+          <strong>Study</strong> on the right has Strong&apos;s. Click a section&apos;s name to open or close it, and « or »
+          to fold a whole column away. <strong>Dark</strong> and <strong>Light</strong> change the look of this window only.
+        </p>
+
+        <h3>Reading</h3>
+        <p>
+          <strong>Chapter</strong> shows the whole chapter with your selected verses marked in blue;{' '}
+          <strong>Selected verses</strong> shows only those verses. The ‹ and › buttons open the chapters before and after.
+          Moving around never changes what you have selected.
+        </p>
+        <p>
+          The selected passages are listed above the text: click one to go to it, or ✕ to remove it. Click a verse number to
+          select that verse; <kbd>Ctrl+click</kbd> adds or removes verses, and <kbd>Shift+click</kbd> selects a range.
+        </p>
+
         <h3>Typing verses</h3>
-        <p>Type a reference and press Enter or Show. Examples:</p>
+        <p>Type a reference and press Enter or Show. Its chapter opens with the verses selected. Examples:</p>
         <ul>
           <li>
             <code>jn 3:16</code>
@@ -85,13 +103,16 @@ export function HelpPanel({ version, onClose }: Props) {
             <kbd>Enter</kbd> = Show
           </li>
           <li>
-            <kbd>Esc</kbd> = Clear (empty the box and the display, cursor back in the box)
+            <kbd>Esc</kbd> = Clear (empty the box and the selected verses; the chapter stays open)
+          </li>
+          <li>
+            <kbd>Ctrl</kbd>+<kbd>Enter</kbd> = send the selected verses to the display
           </li>
           <li>
-            <kbd>B</kbd> = Blank / unblank
+            <kbd>B</kbd> = Blank / unblank the display
           </li>
           <li>
-            <kbd>PgUp</kbd>/<kbd>PgDn</kbd> = scroll a page
+            <kbd>PgUp</kbd>/<kbd>PgDn</kbd> = scroll the reading pane a page
           </li>
           <li>
             <kbd>↑</kbd>/<kbd>↓</kbd> = scroll a little
@@ -100,7 +121,7 @@ export function HelpPanel({ version, onClose }: Props) {
             <kbd>Home</kbd>/<kbd>End</kbd> = top/bottom
           </li>
           <li>
-            <kbd>Ctrl</kbd> + / <kbd>Ctrl</kbd> − = bigger/smaller text
+            <kbd>Ctrl</kbd> + / <kbd>Ctrl</kbd> − = bigger/smaller reading text
           </li>
           <li>
             <kbd>F1</kbd> = this help
@@ -109,12 +130,12 @@ export function HelpPanel({ version, onClose }: Props) {
             <kbd>Ctrl</kbd>+<kbd>F</kbd> = search
           </li>
         </ul>
-        <p>Note: B, arrows, Home/End work when the cursor is not in the verse box.</p>
+        <p>Note: B, arrows, Home/End work when the cursor is not in a text box. Ctrl+Enter and B work only while presenting.</p>
 
         <h3>Imported and Recent lists</h3>
         <p>
-          Click a line to show it; <kbd>Ctrl+click</kbd> adds or removes lines; <kbd>Shift+click</kbd> selects a
-          range; all selected lines show together. Right-click (or Delete) to delete selected lines.
+          Open Lists in the Find column. Click a line to open it; <kbd>Ctrl+click</kbd> adds or removes lines; <kbd>Shift+click</kbd> selects a
+          range; the verses of all selected lines are selected together. Right-click (or Delete) to delete selected lines.
         </p>
         <p>
           <strong>Clear list</strong> on the Recent tab empties the whole Recent list (it asks first, since it can't be
@@ -123,9 +144,9 @@ export function HelpPanel({ version, onClose }: Props) {
 
         <h3>Search</h3>
         <p>
-          Press <kbd>Ctrl</kbd>+<kbd>F</kbd> or open the Search tab and type. Results appear as you type, with the
-          matching words in bold. Click a result to show it; <kbd>Ctrl+click</kbd> and <kbd>Shift+click</kbd> show
-          several; <kbd>Enter</kbd> shows the selected results (or the first). <kbd>Esc</kbd> clears the search.
+          Press <kbd>Ctrl</kbd>+<kbd>F</kbd> or open Search in the Find column and type. Results appear as you type, with the
+          matching words in bold. Click a result to open it; <kbd>Ctrl+click</kbd> and <kbd>Shift+click</kbd> select
+          several; <kbd>Enter</kbd> opens the selected results (or the first). <kbd>Esc</kbd> clears the search.
         </p>
         <ul>
           <li>
@@ -149,11 +170,11 @@ export function HelpPanel({ version, onClose }: Props) {
 
         <h3>Browse</h3>
         <p>
-          The Browse column lists Books, Chapters, and Verses. Click a book, then a chapter, then a verse to show it.{' '}
-          <kbd>Ctrl+click</kbd> adds or removes verses (even in other chapters or books); <kbd>Shift+click</kbd> selects
-          the range from the last verse you clicked; <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+click adds that range. Double-click a
-          chapter to show the whole chapter. Verses you show any other way are highlighted here too, and a dot marks the
-          books and chapters that contain them. Click the arrow at the top to hide or show the column.
+          Browse lists Books, Chapters, and Verses. Click a book or a chapter to read it; this does not change the selected
+          verses. Click a verse to select it. <kbd>Ctrl+click</kbd> adds or removes verses (even in other chapters or books);{' '}
+          <kbd>Shift+click</kbd> selects the range from the last verse you clicked; <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+click
+          adds that range. Double-click a chapter to select all of it. Selected verses are highlighted here however you chose
+          them, and a dot marks the books and chapters that contain them.
         </p>
 
         <h3>Import list</h3>
@@ -164,23 +185,23 @@ export function HelpPanel({ version, onClose }: Props) {
 
         <h3>Highlight words</h3>
         <p>
-          Highlight: drag across words in the live preview, then pick a color in the toolbar that pops up under
-          them (white and black work on dark and light backgrounds). Remove highlight clears the selected part.
-          Highlights are saved. The All verse text and All headings colors on the right change all text.
+          Highlight: drag across words in the reading pane, then pick a color in the toolbar that pops up under them, or choose
+          your own and click Apply color. Remove highlight clears the selected part. Highlights are saved. In the reading pane
+          the color goes behind the words, like a marker; on the display the letters themselves are colored. Highlights on
+          verses that are on the display appear there at once.
         </p>
 
         <h3>Strong&apos;s concordance</h3>
         <p>
-          Click a word in the live preview to see its Strong&apos;s Hebrew or Greek entry in the panel under the preview
-          (the original word, pronunciation, derivation, definition, and KJV renderings). Click a number such as H430 in an
-          entry to open it; Back returns. Dragging across words still selects them for highlighting. The arrow on the
-          panel&apos;s bar hides or shows it. To show the entry on the display too, tick <strong>Show on display</strong> on the panel&apos;s bar: it appears
-          in a band under the verses, with the word tinted. Untick it to remove the band.
+          Click a word in the reading pane to see its Strong&apos;s Hebrew or Greek entry in the Study column (the original
+          word, pronunciation, derivation, definition, and KJV renderings). Click a number such as H430 in an entry to open it;
+          Back returns. To put the entry on the display too, tick <strong>Show on display</strong>: it is sent with the verses
+          and appears in a band under them, with the word tinted.
         </p>
 
         <h3>Saving and printing</h3>
         <p>
-          Right-click the live preview to <strong>Save verse list…</strong> (a <code>.txt</code> you can bring
+          These work on the selected verses. Right-click the reading pane to <strong>Save verse list…</strong> (a <code>.txt</code> you can bring
           back with Import list…) or <strong>Save verse text…</strong> (headings and full verse text to paste
           elsewhere).
         </p>
@@ -189,8 +210,8 @@ export function HelpPanel({ version, onClose }: Props) {
           "Microsoft Print to PDF" for a PDF.
         </p>
         <p>
-          Right-click → <strong>Add to Recent</strong> to save what is on screen to the Recent list.
-          Right-click → <strong>Clear</strong> to remove everything from the preview and the display (the same as
+          Right-click → <strong>Add to Recent</strong> to save the selected verses to the Recent list.
+          Right-click → <strong>Clear</strong> to deselect every verse (the same as
           the Clear button or Esc).
         </p>
 
@@ -202,15 +223,37 @@ export function HelpPanel({ version, onClose }: Props) {
           Nothing on the display changes while you export.
         </p>
 
-        <h3>Blank vs Clear</h3>
-        <p>Blank hides the verses but keeps them (press B again to bring them back); Clear removes them.</p>
+        <h3>Text style</h3>
+        <p>
+          <strong>Text style</strong> has two tabs. <strong>Reading</strong> sets the font, size and layout of the reading pane.{' '}
+          <strong>Display</strong> sets the fonts, sizes and colors of the display, and <strong>Display on</strong> chooses
+          which monitor it uses.
+        </p>
 
-        <h3>Display on</h3>
-        <p>Choose which monitor shows the verses (right panel).</p>
-        <h3>Hide settings</h3>
+        <h3>Presenting on a second monitor</h3>
+        <p>
+          Click <strong>Present</strong> to open the display and show the selected verses on it. With one monitor, it opens in a
+          window. After that your reading and searching are private: the display changes only when you click{' '}
+          <strong>Send to display</strong> or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd>.
+        </p>
+        <ul>
+          <li>
+            <strong>Follow</strong> sends every change to the selected verses at once, until you untick it.
+          </li>
+          <li>
+            <strong>Blank</strong> hides the verses for a moment; click it or press B again to bring them back.
+          </li>
+          <li>
+            ▲ and ▼ scroll the display, and A− and A+ change its text size. The small picture under Display in the Study column
+            shows what is on it; the mouse wheel over the picture scrolls the display too.
+          </li>
+          <li>
+            <strong>Stop</strong> closes the display, so that monitor shows the Windows desktop. For a short pause, use{' '}
+            <strong>Blank</strong> instead.
+          </li>
+        </ul>
         <p>
-          Click » at the top of the right panel to hide it and give the preview more room; click « to bring it back. Keyboard
-          shortcuts and the highlight toolbar still work while it is hidden.
+          With Follow off, Clear and Esc leave the display alone. To empty it, clear the selected verses and then send.
         </p>
       </div>
     </div>
````

- [ ] **Step 4: Rewrite the README**

Modify `README.md`:

````diff
--- a/README.md
+++ b/README.md
@@ -1,27 +1,44 @@
 # Bible Display
 
-Show KJV Bible verses on a second monitor. Type references on the control window; every verse appears on the second screen with Jesus' words in red, your fonts and colors, and your saved highlights.
+Read, search and study the KJV Bible in one window, and show verses on a second monitor when you choose to. Jesus' words are in red, and your highlights are saved.
 
 ## Using it
 
+### The window
+
+- **Find** (left) has **Browse**, **Search** and **Lists**. The middle is for reading. **Study** (right) has **Strong's**. Click a section's name to open or close it; **«** and **»** fold a whole column away.
+- **Chapter** shows the whole chapter with the selected verses marked; **Selected verses** shows only those. **‹** and **›** open the chapters before and after. Moving around never changes the selection.
+- The selected passages are listed above the text: click one to go to it, **✕** to remove it. Click a verse number to select it (**Ctrl+click** adds or removes, **Shift+click** selects a range).
+- **Dark** / **Light** changes the look of this window. **Text style** sets the reading text, and separately the fonts, colors and monitor of the display.
+- **Ctrl − / Ctrl +**: reading text size. **PgUp/PgDn**, **↑/↓**, **Home/End**: scroll the reading pane. **Esc**: clear the verse box and the selection; the chapter stays open (when the book suggestions are open, Esc just closes them).
+- **F1** or **? Help**: shows how to use everything.
+
+### Finding verses
+
 - Type references and press **Enter**: `jn 1:3-5, mk 3:1-3, luke 1:2`, `ps 23`, `jn 1:50-2:3`, `jn 3:16, 18`, `jude 5`.
-- Add `..` after a verse to show the rest of the chapter: `luke 1.18.., john 3.16` shows Luke 1:18-80 and John 3:16.
-- List verses with periods: `ps 23.1.3.4` shows Psalm 23 verses 1, 3 and 4. Between two numbers `..` is a range, and at the end it runs to the end of the chapter: `lk 1.1..5.7..` shows Luke 1:1-5 and 1:7-80.
+- Add `..` after a verse for the rest of the chapter: `luke 1.18.., john 3.16` is Luke 1:18-80 and John 3:16.
+- List verses with periods: `ps 23.1.3.4` is Psalm 23 verses 1, 3 and 4. Between two numbers `..` is a range, and at the end it runs to the end of the chapter: `lk 1.1..5.7..` is Luke 1:1-5 and 1:7-80.
 - A period works like a colon, so you don't need Shift: `gen 1.1`, `jn 1.3-5`, `jn 1.50-2.3`.
 - Books: full names, 3-letter codes (`gen`, `mar`, `joh`), common short forms (`jn`, `mk`, `ps`), or any unique start of a name. Numbered books: `1 john`, `1jn`, `1 joh`.
 - Type-ahead: start typing a book; ↑/↓ to choose, Tab or Enter to accept, Esc to close.
-- **A− / A+** or **Ctrl − / Ctrl +**: text size. **PgUp/PgDn**, **↑/↓**, **Home/End**, or the mouse wheel over the preview: scroll the display. **B**: blank the display (press again to bring the verses back). **Esc**: Clear — empty the input and remove everything from the display (when the book suggestions are open, Esc just closes them).
-- Highlight: select words in the preview, then pick a color in the toolbar that pops up under them. **Remove highlight** clears the selected part.
-- Import a list: click **Import list…** and choose a `.txt` file with one reference per line (e.g. your sermon's verses). Click a line to show it; the list stays until you import another file or click **Clear list**. Lines with problems are marked ⚠.
-- Imported and Recent lists: click a line to show it; **Ctrl+click** adds or removes lines, **Shift+click** selects a range — all selected lines show together. Right-click (or press **Delete**) to delete the selected lines from the list. **Clear list** on the Recent tab empties all of Recent (it asks first).
-- Search: press **Ctrl+F** (or open the **Search** tab) and type. Modes: **All words** (any order; `"quoted phrase"`; `faith*` for word starts), **Exact phrase** (`still wat`), **Any word**, and **Regex**. Limit it to the Old or New Testament, the Gospels, or one book. Click results to show them (Ctrl/Shift+click for several). In the verse box, `?still waters` or `/still\s+wat/` opens a search.
-- Browse: the **Books | Chapters | Verses** column lets you point and click. Click a verse to show it; **Ctrl+click** adds or removes verses (across chapters and books); **Shift+click** selects a range from the last verse clicked; **Ctrl+Shift+click** adds a range. Double-click a chapter to show all of it. Whatever is on screen is highlighted in the picker. The arrow at the top hides or shows the column.
-- Strong's: click a word in the live preview to see its Strong's Hebrew or Greek entry in the panel under the preview; click H/G numbers in an entry to follow them, and **Back** to return. Dragging still selects words for highlighting. Tick **Show on display** on the panel to also show the entry in a band under the verses on the display, with the word tinted.
-- Right-click the live preview to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent** (saves what's on screen to the Recent list), or **Clear** everything from the preview and the display (same as Esc).
-- **Export…** (top right): save the whole Bible, any books you tick, or passages you type (`ps 23, jn 3:16-18`) as a PDF or plain text. PDFs come in **Standard** (two columns) or **Large print** (18 point), with Jesus' words in red, the book and chapter at the top of every page, and bookmarks; tick **Include Strong's numbers** to print them after the words. The display is not affected while you export.
-- **Display on** (right panel): pick which monitor shows the verses; your choice is remembered.
-- **»** at the top of the right panel hides it to give the preview more room; **«** brings it back. Shortcuts and the highlight toolbar still work while it is hidden.
-- **F1** or **? Help**: shows how to use everything.
+- Browse: click a book or chapter to read it, or a verse to select it. **Ctrl+click** adds or removes verses (across chapters and books); **Shift+click** selects a range from the last verse clicked; **Ctrl+Shift+click** adds a range. Double-click a chapter to select all of it.
+- Search: press **Ctrl+F** and type. Modes: **All words** (any order; `"quoted phrase"`; `faith*` for word starts), **Exact phrase** (`still wat`), **Any word**, and **Regex**. Limit it to the Old or New Testament, the Gospels, or one book. Click results to open them (Ctrl/Shift+click for several). In the verse box, `?still waters` or `/still\s+wat/` opens a search.
+- Lists: click **Import list…** and choose a `.txt` file with one reference per line (e.g. your sermon's verses); it stays until you import another or click **Clear list**. Lines with problems are marked ⚠. **Recent** keeps what you have shown. In both, click a line to open it; **Ctrl+click** and **Shift+click** select several; right-click (or **Delete**) deletes the selected lines. **Clear list** on the Recent tab empties all of Recent (it asks first).
+
+### Studying
+
+- Strong's: click a word in the text to see its Strong's Hebrew or Greek entry; click H/G numbers in an entry to follow them, and **Back** to return.
+- Highlight: drag across words, then pick a color in the toolbar that pops up. **Remove highlight** clears the selected part.
+- Right-click the text to **Save verse list…** (re-importable), **Save verse text…** (full text), **Print…**, **Add to Recent**, or **Clear** the selected verses.
+- **Export…**: save the whole Bible, any books you tick, or passages you type (`ps 23, jn 3:16-18`) as a PDF or plain text. PDFs come in **Standard** (two columns) or **Large print** (18 point), with Jesus' words in red, the book and chapter at the top of every page, and bookmarks; tick **Include Strong's numbers** to print them after the words. The display is not affected while you export.
+
+### Presenting
+
+- **Present** opens the display on your second monitor (or in a window, with only one) and shows the selected verses. Choose the monitor under **Text style → Display**.
+- Reading and searching then stay private. **Send to display** or **Ctrl+Enter** replaces what is on the display; tick **Follow** to send every change at once.
+- **Blank** or **B** hides the verses for a moment. **▲ ▼** scroll the display, as does the mouse wheel over its small picture. **A− A+** change its text size.
+- Tick **Show on display** in Strong's to send the open entry too, in a band under the verses, with the word tinted.
+- **Stop** closes the display, so that monitor shows the Windows desktop. For a short pause use **Blank**.
 
 ## License
 
````

- [ ] **Step 5: Run every test and type check**

Run: `npm test && npm run typecheck`
Expected: all pass (545 tests), no type errors.

- [ ] **Step 6: Commit**

```bash
git add README.md src/renderer/src/control/HelpPanel.tsx tests/renderer/HelpPanel.test.tsx
git commit -m "docs: Help and README for the study window" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 10: Check the real app

**Files:** none, unless a check fails. Fix a failure test-first in the files of the task that owns it.

Ask the user before starting the app: only one copy can run at a time, and Present covers their second monitor. Work on a copy of their settings, so their lists, highlights and choices stay as they are.

- [ ] **Step 1: Build an unpacked app without changing the version**

Run: `npm run build && npx electron-builder --win --dir`
Expected: `release/win-unpacked/BibleDisplay.exe`. `release/` is git-ignored, and `git status` shows no change to `package.json`.

- [ ] **Step 2: Start with the user's existing settings**

Copy the app's settings folder to a temporary folder, then start `release/win-unpacked/BibleDisplay.exe --user-data-dir=<that folder>`.

- No display window opens. Genesis 1 is open, in the Light look, with Lists closed.
- Imported and Recent lists, search settings, highlights, display styles and the chosen monitor are all still there.
- Open another chapter, switch to Dark, and fold Search. Close and restart: all three are remembered, nothing is selected, and the app is not presenting.

- [ ] **Step 3: Present on the second monitor**

- **Present** fills the chosen monitor with the selected verses.
- Watch that monitor while opening chapters, searching, using Browse, looking up a word, pressing PgDn and pressing Esc: it does not change. **Send to display** changes it. With **Follow** on, each new selection appears at once.
- **B**, ▲ ▼, A− A+, and the wheel over the small picture all work.
- Highlight a word in a verse that is on the display: the letters change color there at once, while the reading pane shows a marker tint.
- **Stop** shows that monitor's desktop. Present again, then close the display with Alt+F4: the bar goes away.
- Ask the user to unplug the monitor while presenting: the display moves to a window and presenting continues. Plug it back in: it returns.

- [ ] **Step 4: Work on one monitor**

With the second monitor unplugged, or with this screen chosen under **Text style → Display**, Present opens a window on this screen. With only one monitor the "No second monitor" message shows while presenting, and goes away on Stop.

- [ ] **Step 5: Look at both looks**

In Light and in Dark, check highlights of every toolbar color, including white and black, on plain and red-letter text and on selected verses. Check Help, Export and Text style in Dark. Make the window about 1000 pixels wide: nothing overlaps, and each column scrolls.

- [ ] **Step 6: Report**

Close the app and delete the copied settings folder. Tell the user what passed and what did not. Then use superpowers:finishing-a-development-branch.
