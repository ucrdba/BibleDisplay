# Settings Window Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Settings pop-up panel where the user chooses what a click on a cross-reference, a search result and a Browse verse does (show it instead / add it to the selection), plus the existing audio auto-continue choice.

**Architecture:** The three choices are a new `clicks` field in the saved study-window settings (`StudyPrefs`). `SettingsDialog` only shows and reports them. ControlScreen reads `prefs.clicks` at each click: a cross-reference click goes through `show()` (so Follow decides the display) or `selection.add`; search clicks either replace (as now) or add; Browse passes an "adds" flag to `pickerClick`.

**Tech Stack:** Electron 44 + electron-vite, React 19, TypeScript, Vitest (jsdom for renderer tests).

**Spec:** `docs/superpowers/specs/2026-12-15-settings-window-design.md`

## Global Constraints

- A **Settings** button in the top row, between **Text style** and **Help**, opens a pop-up panel (`help-overlay`, `role="dialog"`, `aria-modal="true"`, `aria-label="Settings"`), titled **Settings**. Changes apply and save at once; **Close** and Esc shut it.
- Choices, exact wording: heading **When I click…**: **A cross-reference:** Show it instead / Add it to the selection; **A search result:** Show it instead / Add it to the selection; **A verse in Browse:** Select only that verse / Add it to the selection. Heading **Audio**: **Go on to the next chapter when one ends.**
- Saved as `clicks: { crossRef: 'show' | 'add'; search: 'show' | 'add'; browse: 'only' | 'add' }` in `StudyPrefs`, defaults `'show'`, `'show'`, `'only'`; a missing or bad value falls back to its default.
- The audio choice is the existing `AudioPrefs.autoContinue`, saved through `setAudioPrefs`; Settings and Audio settings show the same value.
- In Add mode, clicking something already selected never removes it. Ctrl and Shift in Browse and in the search list work as today.
- A cross-reference click (either mode) never changes which verse the Cross-references section lists. In Show mode it replaces the selection like a search hit (not added to Recent), so Follow decides the display. In Add mode the **+** buttons are hidden.
- Code style: no semicolons, single quotes, 2-space indent, about 130 columns; keep each file's line endings.
- Tests: `npm test -- <files>`; full suite `npm test`; `npm run typecheck`.
- Never add `.idea/`, `commands.txt` or `docs/superpowers/plans/additional features.txt`. Commits end with a `Co-Authored-By:` trailer naming the model that wrote them.

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/studyPrefs.ts` | `ClickPrefs` type, default, normalising |
| `src/shared/pickerSelection.ts` | `pickerClick` gains an `adds` option |
| `src/renderer/src/control/useSelection.ts` | `pick(verse, mods, adds?)` |
| `src/renderer/src/control/SettingsDialog.tsx` (new) | The panel |
| `src/renderer/src/control/CrossRefsPanel.tsx` | `showAdd` prop hides **+** |
| `src/renderer/src/control/ControlScreen.tsx` | Settings button, panel, and the three click behaviours |
| `src/renderer/src/control/control.css` | Panel layout |
| `src/renderer/src/control/HelpPanel.tsx`, `README.md` | Help text |

---

### Task 1: Saved click choices and the "adds" click rule

**Files:**
- Modify: `src/shared/studyPrefs.ts`, `src/shared/pickerSelection.ts`, `src/renderer/src/control/useSelection.ts`
- Test: `tests/shared/studyPrefs.test.ts`, `tests/shared/pickerSelection.test.ts`, `tests/renderer/useSelection.test.tsx`

**Interfaces:**
- Produces:
  - `export interface ClickPrefs { crossRef: 'show' | 'add'; search: 'show' | 'add'; browse: 'only' | 'add' }`
  - `StudyPrefs.clicks: ClickPrefs`; `DEFAULT_STUDY_PREFS.clicks = { crossRef: 'show', search: 'show', browse: 'only' }`
  - `pickerClick(passages, v, mods, anchor, index, adds = false)`: with `adds` and no Ctrl/Shift, the verse is added (`addRange`), anchor = the verse.
  - `Selection.pick(verse: VerseRef, mods: ClickMods, adds?: boolean): string`

- [ ] **Step 1: Write the failing tests**

In `tests/shared/studyPrefs.test.ts`, change the `prefs` object in 'keeps good values' to include clicks (it must round-trip):

```ts
    const prefs = {
      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 }, map: null, front: 'text', follow: false,
      clicks: { crossRef: 'add', search: 'add', browse: 'add' },
    }
```

and add inside `describe('normalizeStudyPrefs')`:

```ts
  it('fills in missing or bad click choices one by one', () => {
    expect(normalizeStudyPrefs({}).clicks).toEqual({ crossRef: 'show', search: 'show', browse: 'only' })
    expect(normalizeStudyPrefs({ clicks: 'add' }).clicks).toEqual({ crossRef: 'show', search: 'show', browse: 'only' })
    expect(normalizeStudyPrefs({ clicks: { crossRef: 'add', search: 'nope', browse: 'show' } }).clicks).toEqual({
      crossRef: 'add',
      search: 'show',
      browse: 'only',
    })
  })
```

In `tests/shared/pickerSelection.test.ts`, inside `describe('pickerClick')` (it already defines `none`, `ctrl`, `P`, `J`; check the file for a `shift` constant and add `const shift = { ctrl: false, shift: true }` at the top of the describe if missing):

```ts
  it('with adds, a plain click adds the verse and keeps what was there', () => {
    expect(pickerClick([P(3, 16, 3, 16)], J(4, 2), none, null, fakeIndex, true)).toEqual({
      passages: [P(3, 16, 3, 16), P(4, 2, 4, 2)],
      anchor: J(4, 2),
    })
  })

  it('with adds, clicking a verse already selected leaves it selected', () => {
    expect(pickerClick([P(3, 16, 3, 18)], J(3, 17), none, null, fakeIndex, true)).toEqual({ passages: [P(3, 16, 3, 18)], anchor: J(3, 17) })
  })

  it('with adds, Ctrl and Shift work as without it', () => {
    const start = [P(3, 16, 3, 16), P(3, 20, 3, 20)]
    expect(pickerClick(start, J(3, 16), ctrl, J(3, 20), fakeIndex, true)).toEqual(pickerClick(start, J(3, 16), ctrl, J(3, 20), fakeIndex))
    expect(pickerClick(start, J(3, 25), shift, J(3, 20), fakeIndex, true)).toEqual(pickerClick(start, J(3, 25), shift, J(3, 20), fakeIndex))
  })
```

In `tests/renderer/useSelection.test.tsx`, inside `describe('useSelection')`:

```tsx
  it('a pick that adds keeps the earlier verses', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    let text = ''
    await settle(() => {
      h.current.pick(john(16), plain)
      text = h.current.pick(john(5, 1), plain, true)
    })
    expect(text).toBe('Joh 3:16, Joh 1:5')
    expect(labels(h)).toEqual(['John 3:16', 'John 1:5'])
  })
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/studyPrefs.test.ts tests/shared/pickerSelection.test.ts tests/renderer/useSelection.test.tsx`
Expected: FAIL (no `clicks`; `pickerClick` ignores the sixth argument; `pick` ignores the third).

- [ ] **Step 3: Add the choices to `src/shared/studyPrefs.ts`**

After `ReadingText`:

```ts
/** What a click does: replace the selection (show / only) or add to it. */
export interface ClickPrefs {
  crossRef: 'show' | 'add'
  search: 'show' | 'add'
  browse: 'only' | 'add'
}
```

In `StudyPrefs`, after `follow`:

```ts
  /** What clicks on cross-references, search results and Browse verses do. */
  clicks: ClickPrefs
```

In `DEFAULT_STUDY_PREFS`, after `follow: true,`:

```ts
  clicks: { crossRef: 'show', search: 'show', browse: 'only' },
```

In `normalizeStudyPrefs`, add `const c = obj(r.clicks)` beside `const m = obj(r.map)`, and after the `follow` line:

```ts
    clicks: {
      crossRef: c.crossRef === 'add' ? 'add' : 'show',
      search: c.search === 'add' ? 'add' : 'show',
      browse: c.browse === 'add' ? 'add' : 'only',
    },
```

- [ ] **Step 4: Add the option to `pickerClick` in `src/shared/pickerSelection.ts`**

Change the signature and the plain-click line (keep the doc comment above it, adding one line about `adds`):

```ts
export function pickerClick(
  passages: Passage[],
  v: VerseRef,
  mods: ClickMods,
  anchor: VerseRef | null,
  index: BibleIndex,
  /** A plain click adds the verse instead of replacing the selection. */
  adds = false,
): { passages: Passage[]; anchor: VerseRef | null } {
  const usable = anchor && anchor.bookId === v.bookId ? anchor : null
  if (mods.shift && usable) {
    const range = rangeOf(usable, v)
    return { passages: mods.ctrl ? addRange(passages, range, index) : [range], anchor: usable }
  }
  if (mods.ctrl) return { passages: toggleVerse(passages, v, index), anchor: v }
  if (adds) return { passages: addRange(passages, span(v.bookId, v, v), index), anchor: v }
  return { passages: [span(v.bookId, v, v)], anchor: v }
}
```

- [ ] **Step 5: Pass it through `useSelection.pick`**

In the `Selection` interface:

```ts
  /** A click on a verse in Browse or on a verse number; `adds` makes a plain click add the verse. Returns the new selection as verse box text. */
  pick(verse: VerseRef, mods: ClickMods, adds?: boolean): string
```

and in the returned object:

```ts
    pick: (verse, mods, adds = false) => {
      if (!index) return ''
      const result = pickerClick(wanted.current, verse, mods, anchor.current, index, adds)
      anchor.current = result.anchor
      return choose(result.passages)
    },
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npm test -- tests/shared/studyPrefs.test.ts tests/shared/pickerSelection.test.ts tests/renderer/useSelection.test.tsx`
Expected: PASS. Then `npm run typecheck` (other files that build a full `StudyPrefs` literal, e.g. in tests, may need `clicks`; prefer spreading `DEFAULT_STUDY_PREFS`) and `npm test`.

- [ ] **Step 7: Commit**

```bash
git add src/shared/studyPrefs.ts src/shared/pickerSelection.ts src/renderer/src/control/useSelection.ts tests/shared/studyPrefs.test.ts tests/shared/pickerSelection.test.ts tests/renderer/useSelection.test.tsx
git commit -m "feat: saved click choices, and a click rule that adds"
```

(Add any other file typecheck made you touch.)

---

### Task 2: The Settings panel

**Files:**
- Create: `src/renderer/src/control/SettingsDialog.tsx`
- Modify: `src/renderer/src/control/control.css`
- Test: `tests/renderer/SettingsDialog.test.tsx`

**Interfaces:**
- Consumes: `ClickPrefs` (Task 1).
- Produces: `SettingsDialog` with props `{ clicks: ClickPrefs; autoContinue: boolean; onClicks(clicks: ClickPrefs): void; onAutoContinue(on: boolean): void; onClose(): void }`.

- [ ] **Step 1: Write the failing test** — `tests/renderer/SettingsDialog.test.tsx`

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../../src/renderer/src/control/SettingsDialog'
import type { ClickPrefs } from '../../src/shared/studyPrefs'

let root: Root
let host: HTMLDivElement
const onClicks = vi.fn()
const onAutoContinue = vi.fn()
const onClose = vi.fn()
const DEFAULTS: ClickPrefs = { crossRef: 'show', search: 'show', browse: 'only' }

function render(clicks = DEFAULTS, autoContinue = false) {
  act(() =>
    root.render(<SettingsDialog clicks={clicks} autoContinue={autoContinue} onClicks={onClicks} onAutoContinue={onAutoContinue} onClose={onClose} />),
  )
}
const radio = (group: string, label: string) =>
  [...host.querySelectorAll<HTMLLabelElement>(`fieldset[aria-label="${group}"] label`)].find(l => l.textContent?.trim() === label)!
    .querySelector('input')!
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  for (const f of [onClicks, onAutoContinue, onClose]) f.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('SettingsDialog', () => {
  it('is a dialog titled Settings with both headings', () => {
    render()
    expect(host.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Settings')
    expect(host.querySelector('h2')!.textContent).toBe('Settings')
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['When I click…', 'Audio'])
  })

  it('shows the choices it is given', () => {
    render({ crossRef: 'add', search: 'show', browse: 'add' }, true)
    expect(radio('A cross-reference', 'Add it to the selection').checked).toBe(true)
    expect(radio('A search result', 'Show it instead').checked).toBe(true)
    expect(radio('A verse in Browse', 'Add it to the selection').checked).toBe(true)
    expect(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true)
  })

  it('reports each change', () => {
    render()
    click(radio('A cross-reference', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, crossRef: 'add' })
    click(radio('A search result', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, search: 'add' })
    click(radio('A verse in Browse', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, browse: 'add' })
    render({ ...DEFAULTS, browse: 'add' })
    click(radio('A verse in Browse', 'Select only that verse'))
    expect(onClicks).toHaveBeenLastCalledWith(DEFAULTS)
    click(host.querySelector('input[type="checkbox"]')!)
    expect(onAutoContinue).toHaveBeenCalledWith(true)
  })

  it('closes with Close or Esc', () => {
    render()
    click([...host.querySelectorAll('button')].find(b => b.textContent === 'Close')!)
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test -- tests/renderer/SettingsDialog.test.tsx`
Expected: FAIL — the module does not exist.

- [ ] **Step 3: Write `src/renderer/src/control/SettingsDialog.tsx`**

```tsx
import { useEffect } from 'react'
import type { ClickPrefs } from '../../../shared/studyPrefs'

interface Props {
  clicks: ClickPrefs
  autoContinue: boolean
  onClicks(clicks: ClickPrefs): void
  onAutoContinue(on: boolean): void
  onClose(): void
}

type Choice<K extends keyof ClickPrefs> = { value: ClickPrefs[K]; label: string }

const GROUPS: { [K in keyof ClickPrefs]: { label: string; choices: Choice<K>[] } } = {
  crossRef: {
    label: 'A cross-reference',
    choices: [
      { value: 'show', label: 'Show it instead' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
  search: {
    label: 'A search result',
    choices: [
      { value: 'show', label: 'Show it instead' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
  browse: {
    label: 'A verse in Browse',
    choices: [
      { value: 'only', label: 'Select only that verse' },
      { value: 'add', label: 'Add it to the selection' },
    ],
  },
}

const KEYS = Object.keys(GROUPS) as (keyof ClickPrefs)[]

/** Choices about how the study window behaves. Every change is saved at once. */
export function SettingsDialog({ clicks, autoContinue, onClicks, onAutoContinue, onClose }: Props) {
  // Runs before the study window's own key handler, so Esc only closes this window.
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
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="help-panel settings">
        <h2>Settings</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close settings" onClick={onClose}>
          ✕
        </button>

        <h3>When I click…</h3>
        {KEYS.map(key => (
          <fieldset key={key} className="settings__group" aria-label={GROUPS[key].label}>
            <legend>{GROUPS[key].label}:</legend>
            {(GROUPS[key].choices as Choice<typeof key>[]).map(c => (
              <label key={c.value}>
                <input
                  type="radio"
                  name={`settings-${key}`}
                  value={c.value}
                  checked={clicks[key] === c.value}
                  onChange={() => onClicks({ ...clicks, [key]: c.value })}
                />{' '}
                {c.label}
              </label>
            ))}
          </fieldset>
        ))}

        <h3>Audio</h3>
        <label className="settings__check">
          <input type="checkbox" checked={autoContinue} onChange={e => onAutoContinue(e.target.checked)} /> Go on to the next chapter
          when one ends
        </label>

        <div className="settings__actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
```

(The legend ends with a colon on screen; the fieldset's `aria-label` carries the name without it. Check the label text in the test: `label.textContent.trim()` must equal the choice text, so keep the `{' '}` before the label text and nothing after it.)

- [ ] **Step 4: Style it** — append to `src/renderer/src/control/control.css`

```css
.settings h3 {
  margin: 16px 0 6px;
}

.settings__group {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 0 0 8px;
  padding: 0;
  border: none;
}

.settings__group legend {
  width: 100%;
  padding: 0;
  font-weight: 600;
}

.settings__check {
  display: block;
}

.settings__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npm test -- tests/renderer/SettingsDialog.test.tsx`
Expected: PASS (4 tests). Then `npm run typecheck`.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/SettingsDialog.tsx src/renderer/src/control/control.css tests/renderer/SettingsDialog.test.tsx
git commit -m "feat: Settings panel"
```

---

### Task 3: Settings in the study window, and what clicks do

**Files:**
- Modify: `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/CrossRefsPanel.tsx`
- Test: `tests/renderer/SettingsStudy.test.tsx` (new), `tests/renderer/CrossRefsStudy.test.tsx`, `tests/renderer/CrossRefsPanel.test.tsx`

**Interfaces:**
- Consumes: `ClickPrefs`, `StudyPrefs.clicks` (Task 1); `Selection.pick(verse, mods, adds)` (Task 1); `SettingsDialog` (Task 2); existing `show(text, recordRecent)`, `openAt`, `picked`, `byHand`, `toText`, `updatePrefs`, `audioPrefs`, `setAudioState`, `api().setAudioPrefs`, `toReferenceText` (`src/shared/pickerSelection.ts`), `parseReferences`.
- Produces: `CrossRefsPanel` prop `showAdd: boolean`; `show(text, recordRecent = true, followVerse = true)`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/CrossRefsPanel.test.tsx`: the `render` helper passes `showAdd` (default `true`) — change its signature to `function render(verse, view, showAdd = true)` and pass `showAdd={showAdd}`. Add:

```tsx
  it('hides + when a click already adds', () => {
    render(J316, { refs: [ref(5, 8)] }, false)
    expect(host.querySelector('.crossrefs__add')).toBeNull()
  })
```

`tests/renderer/CrossRefsStudy.test.tsx`: replace the test 'opens a reference without changing the selection or the display' with:

```tsx
  it('a click shows the reference instead, keeps the list, and Follow sends it', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('.crossrefs__open'))
    expect(title()).toBe('Romans 5')
    expect(passages()).toEqual(['Romans 5:8'])
    expect(api.present.mock.calls.length).toBeGreaterThan(sent)
    expect(panel().querySelector('.crossrefs__title')!.textContent).toBe('Cross-references: John 3:16')
    expect(api.addRecent).not.toHaveBeenCalledWith('Rom 5:8')
  })
```

(Check how `addRecent` is named on the fake api; `show()` in ControlScreen calls `api().addRecent(text)`.)

`tests/renderer/SettingsStudy.test.tsx` (new):

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { SearchHit } from '../../src/shared/search'
import { DEFAULT_STUDY_PREFS, type ClickPrefs } from '../../src/shared/studyPrefs'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, show, title } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

// vi.mock is hoisted above the imports, so the results it uses must be hoisted too.
const { HITS } = vi.hoisted(() => ({
  HITS: [
    { bookId: 19, chapter: 23, verse: 1, text: 'The LORD is my shepherd', marks: [] },
    { bookId: 19, chapter: 23, verse: 2, text: 'He maketh me to lie down', marks: [] },
  ] as SearchHit[],
}))

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 2, hits: HITS, note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const ROM_5_8: CrossRef = { target: { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 }, text: 'But God commendeth his love' }
const refsFor = vi.fn(async () => [ROM_5_8])
const open = (clicks: Partial<ClickPrefs>) =>
  openStudyWindow({
    getCrossRefs: refsFor,
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, ...clicks } })),
  })
const crossRef = () => find('section[aria-label="Cross-references"] .crossrefs__open')
const hit = (i: number, mods: MouseEventInit = {}) => click(all('.search-hit')[i], mods)

describe('the Settings window', () => {
  it('opens from the top row, saves a choice, and closes', async () => {
    const api = await open({})
    await click(button('Settings'))
    expect(find('[role="dialog"][aria-label="Settings"]')).not.toBeNull()
    const addCrossRef = all('fieldset[aria-label="A cross-reference"] input')[1]
    await click(addCrossRef)
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ clicks: { crossRef: 'add', search: 'show', browse: 'only' } }))
    await click(button('Close'))
    expect(find('[role="dialog"][aria-label="Settings"]')).toBeNull()
  })

  it('its audio box is the Audio settings one', async () => {
    const api = await open({})
    await click(button('Settings'))
    await click(find('[aria-label="Settings"] input[type="checkbox"]'))
    expect(api.setAudioPrefs).toHaveBeenCalledWith({ autoContinue: true })
  })
})

describe('clicks that add', () => {
  it('a cross-reference click adds the reference once, with no + buttons', async () => {
    await open({ crossRef: 'add' })
    await show('John 3:16')
    expect(find('.crossrefs__add')).toBeNull()
    await click(crossRef())
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
    expect(title()).toBe('Romans 5')
    await click(crossRef())
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
  })

  it('a search result click adds; Ctrl adds more', async () => {
    await open({ search: 'add' })
    await show('John 3:16')
    await hit(0)
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Psalms 23:1'])
    await hit(1, { ctrlKey: true })
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Psalms 23:1-2'])
  })

  it('a search result click replaces by default', async () => {
    await open({})
    await show('John 3:16')
    await hit(0)
    await settle()
    expect(passages()).toEqual(['Psalms 23:1'])
  })

  it('a plain click in Browse adds the verse', async () => {
    await open({ browse: 'add' })
    await show('John 3:16')
    await click(find('.browse [data-verse="18"]'))
    await settle()
    expect(passages()).toEqual(['John 3:16', 'John 3:18'])
  })

  it('a plain click in Browse selects only that verse by default', async () => {
    await open({})
    await show('John 3:16')
    await click(find('.browse [data-verse="18"]'))
    await settle()
    expect(passages()).toEqual(['John 3:18'])
  })
})
```

Before relying on them, confirm against the code and adapt minimally, keeping what each test proves: the Settings button's text is exactly `Settings`; `addRecent`, `setStudyPrefs` and `setAudioPrefs` are the fake api's names; the Search section is open by default (if `FOLDED_AT_FIRST` folds it, open it with its section button first); Browse shows the open chapter's verses as `[data-verse]` buttons; the label for Psalm 23:1-2 joined by `addRange` reads `Psalms 23:1-2`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/renderer/CrossRefsPanel.test.tsx tests/renderer/CrossRefsStudy.test.tsx tests/renderer/SettingsStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: `CrossRefsPanel` hides + on request**

Add to `Props`:

```ts
  /** False when a click on a reference already adds it, so + is not needed. */
  showAdd: boolean
```

take `showAdd` in the function's parameters, and wrap the **+** button: `{showAdd && (<button … crossrefs__add …>+</button>)}`.

- [ ] **Step 4: Wire it into `ControlScreen.tsx`**

Imports: `SettingsDialog` from `./SettingsDialog`; `toReferenceText` from `../../../shared/pickerSelection` (add to the existing import); `type ClickPrefs` from `../../../shared/studyPrefs` if needed.

State, beside `styleOpen`:

```ts
  const [settingsOpen, setSettingsOpen] = useState(false)
```

and add `|| settingsOpen` to `const dialogOpen = exportOpen || styleOpen || audioOpen`.

`show` gains a third parameter so a cross-reference click leaves the Cross-references list alone:

```ts
  const show = async (text: string, recordRecent = true, followVerse = true) => {
    if (!index) return
    const result = parseReferences(text, index)
    setErrors(result.errors)
    if (result.groups.length === 0) return
    const firstGroup = result.groups[0]
    if (followVerse) setCrossRefVerse({ bookId: firstGroup.bookId, chapter: firstGroup.startChapter, verse: firstGroup.startVerse })
```

(rest unchanged).

Replace `openCrossRef` and `addCrossRef` with:

```ts
  // A cross-reference click shows it instead (Follow decides the display) or adds it, by the user's choice.
  // Either way the Cross-references list stays on the verse it was listing.
  const clickCrossRef = (t: VerseSpan) => {
    if (prefs.clicks.crossRef === 'show') {
      const text = toReferenceText([{ ...t, whole: false }])
      resetListSel()
      setInput(text)
      void show(text, false, false)
    } else addCrossRef(t)
  }
  const addCrossRef = (t: VerseSpan) => {
    picked(selection.add({ ...t, whole: false }))
    openAt(t)
  }
```

and change `openAt`'s parameter type from `RefGroup` to `VerseSpan` (it only reads `bookId`, `startChapter`, `startVerse`).

In `pickInBrowse`, pass the choice:

```ts
    picked(selection.pick(verse, mods, prefs.clicks.browse === 'add'))
```

In `showHits`, add before `void show(text, false)`:

```ts
    if (prefs.clicks.search === 'add') {
      addHits(text)
      return
    }
```

and add next to `showHits`:

```ts
  // Search results that add: each highlighted result joins the selection; nothing is removed.
  const addHits = (text: string) => {
    if (!index) return
    const groups = parseReferences(text, index).groups
    if (groups.length === 0) return
    let boxText = ''
    for (const g of groups) boxText = selection.add(g)
    setCrossRefVerse({ bookId: groups[0].bookId, chapter: groups[0].startChapter, verse: groups[0].startVerse })
    byHand()
    toText()
    setInput(boxText)
    openAt(groups[0])
  }
```

(`showHits` already calls `resetListSel()`, `setInput` and `setErrors([])` before this point; `picked` is not used here because it clears the search list's highlight.)

The top row, between the **Text style** button and the **? Help** button:

```tsx
        <button type="button" className="btn" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
```

The panel, beside the Text style dialog's JSX:

```tsx
      {settingsOpen && (
        <SettingsDialog
          clicks={prefs.clicks}
          autoContinue={audioPrefs.autoContinue}
          onClicks={clicks => updatePrefs({ clicks })}
          onAutoContinue={on => void api().setAudioPrefs({ autoContinue: on }).then(setAudioState)}
          onClose={() => setSettingsOpen(false)}
        />
      )}
```

The Cross-references section:

```tsx
            <CrossRefsPanel
              key={crossRefVerse ? `${crossRefVerse.bookId}.${crossRefVerse.chapter}.${crossRefVerse.verse}` : 'none'}
              verse={crossRefVerse}
              view={crossRefs}
              showAdd={prefs.clicks.crossRef === 'show'}
              onOpen={clickCrossRef}
              onAdd={addCrossRef}
            />
```

If `audioState` is null until the audio settings load, `audioPrefs` falls back to `DEFAULT_AUDIO_PREFS` (already so at the line `const audioPrefs = audioState?.prefs ?? DEFAULT_AUDIO_PREFS`); `setAudioState` with the reply keeps both panels in step.

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test -- tests/renderer/CrossRefsPanel.test.tsx tests/renderer/CrossRefsStudy.test.tsx tests/renderer/SettingsStudy.test.tsx`
Expected: PASS. Then `npm run typecheck` and `npm test` (the PresentingMaps "at most every 100 ms" Follow test is a known flake while the machine is busy; if it is the only failure and passes alone, say so).

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/CrossRefsPanel.tsx tests/renderer/CrossRefsPanel.test.tsx tests/renderer/CrossRefsStudy.test.tsx tests/renderer/SettingsStudy.test.tsx
git commit -m "feat: Settings in the study window; clicks show or add as chosen"
```

---

### Task 4: Help and README

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`
- Test: `tests/renderer/HelpPanel.test.tsx`

- [ ] **Step 1: Write the failing test** (add to `tests/renderer/HelpPanel.test.tsx`)

```tsx
  it('explains Settings and what a cross-reference click does', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Settings</h3>', 'Show it instead', 'Add it to the selection', 'Select only that verse', 'Go on to the next chapter']) {
      expect(out).toContain(text)
    }
    expect(out).not.toContain('That never changes the selection or the display')
  })
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Change the Cross-references list in `HelpPanel.tsx`** — replace its `<ul>…</ul>` with:

```tsx
        <ul>
          <li>
            Click a reference to show it instead of the selected verses, the way a search result is shown. With Follow on it goes
            to the display at once; the list stays on the verse you started from.
          </li>
          <li>
            <strong>+</strong> adds it to the selection, so you can present it next to the verse you started from. In{' '}
            <strong>Settings</strong> you can make a click add it instead; the <strong>+</strong> buttons are then hidden.
          </li>
        </ul>
```

- [ ] **Step 4: Add a Settings section** just before `<h3>Text style</h3>`:

```tsx
        <h3>Settings</h3>
        <p>
          <strong>Settings</strong> (top row) chooses what a click does. Every change is saved at once.
        </p>
        <ul>
          <li>
            <strong>A cross-reference</strong> and <strong>a search result</strong>: <strong>Show it instead</strong> (the
            selection becomes what you clicked) or <strong>Add it to the selection</strong>.
          </li>
          <li>
            <strong>A verse in Browse</strong>: <strong>Select only that verse</strong> or <strong>Add it to the selection</strong>.
            Ctrl+click and Shift+click work as before.
          </li>
          <li>Clicking something already selected never removes it; use the × in the verse list.</li>
          <li>
            <strong>Go on to the next chapter when one ends</strong> is the same choice as in Audio settings.
          </li>
        </ul>
```

- [ ] **Step 5: README** — after the Cross-references bullet (it starts "- **Cross-references**"), change its sentence "Click one to read it; **+** adds it to the selection." to "Click one to show it (with Follow on it goes to the display); **+** adds it to the selection." and add a new bullet after it:

```markdown
- **Settings** (top row): choose whether clicking a cross-reference, a search result or a verse in Browse replaces the selection or adds to it, and whether the audio goes on to the next chapter.
```

- [ ] **Step 6: Run the test, typecheck, full tests, commit**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`, then `npm run typecheck` and `npm test`.

```bash
git add src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/HelpPanel.test.tsx
git commit -m "docs: explain Settings and the new cross-reference click"
```

---

### Task 5: The real-app check (with the user watching)

**Files:** none (fixes found here are their own commits, with tests).

Only with the user present and agreeing. Use a copy of the user's settings (`user.db` from `%APPDATA%\BibleDisplay` copied to a scratch folder), started with `npx electron-vite dev -- --user-data-dir="<scratch folder>"`.

- [ ] **Step 1:** Ask the user to try, and note what happens:
1. **Settings** opens from the top row; Esc and Close shut it; the audio box matches Audio settings both ways.
2. Defaults: present John 3:16 with Follow ticked; one click on a cross-reference puts it on the display; the list stays on John 3:16. With Follow off, the display does not change.
3. Cross-reference **Add**: a click adds it, a second click does nothing, no **+** buttons.
4. Search **Add**: a result click adds; Ctrl+click adds more.
5. Browse **Add**: a plain click adds; Ctrl+click still toggles.
6. Close and reopen the app: the choices are kept.

- [ ] **Step 2:** Close the app (only the one you started) and report.
