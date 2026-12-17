import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { ControlApi } from '../src/shared/api'
import type { KeptLesson } from '../src/shared/lesson'
import type { MapView } from '../src/shared/maps'

/*
 * The lessons manual checklist (.superpowers/sdd/2026-12-16-lesson-playlists/manual-checklist.md), step by step,
 * driving the real app built by `npm run e2e`. Each run uses a fresh user-data folder holding an old-version
 * user.db (with an Imported list), so no real settings are touched.
 *
 * Stand-ins for what a person would do outside the app:
 * - Open/save dialogs are replaced in the main process; each stub records what the app asked for.
 * - The clipboard is a fake kept in the main process (the app's clipboard IPC reads and writes it), so the
 *   user's own clipboard is left alone.
 * - Notepad: the saved files are read and changed with fs.
 * - What reaches the display: every state the study window sends is recorded in main (an extra listener on the
 *   present channel), and the display window's own page is checked too.
 * G2 (pasting the prompt into a real chatbot) stays manual: a canned chatbot answer is pasted instead.
 */

const ROOT = resolve(__dirname, '..')
const PRESENT_CHANNEL = 'display:present'
const EXODUS = 'The Exodus and Conquest of Canaan'
const PALESTINE = 'Palestine in the time of Christ'
/** The whole map (shared/mapView WHOLE_VIEW). */
const WHOLE: MapView = { cx: 0.5, cy: 0.5, w: 1, h: 1 }

interface Shown {
  labels: string[]
  blank: boolean
  map: { id: string; title: string; view: MapView } | null
}
interface DialogCall {
  kind: 'save' | 'open'
  title: string
  defaultPath: string
}
interface E2eState {
  presented: Shown[]
  dialogs: DialogCall[]
  clip: string
}
type WithE2e = typeof globalThis & { e2e: E2eState }
type WithBible = Window & { bible: { control: ControlApi } }

let app: ElectronApplication
let page: Page
let work: string
let userData: string
let failed = false
/** The zoomed view of the map step added in C5. */
let c5View: MapView | null = null

// ---------- test data ----------

/** The user.db schema before lessons (git show 3c6a267:src/main/userDb.ts). */
const OLD_SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  start_pos INTEGER NOT NULL,
  end_pos INTEGER NOT NULL,
  color TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS highlights_verse ON highlights (book_id, chapter, verse);
CREATE TABLE IF NOT EXISTS recent (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  input TEXT NOT NULL,
  used_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS imported (
  position INTEGER PRIMARY KEY,
  input TEXT NOT NULL
);
`
const COPIED = 'Copied. Paste it into a chatbot, fill in the first line, and paste its answer back with Paste lesson.'
const IMPORTED = ['jn 3:16', 'ps 23', 'gen 1:1-3']
const RECENT = ['isa 40:31', 'rom 8:28', 'mt 5:3-12']

// node:sqlite, not better-sqlite3: the repo's better-sqlite3 is rebuilt for Electron and does not load under node.
function makeOldUserDb(path: string): void {
  const db = new DatabaseSync(path)
  db.exec(OLD_SCHEMA)
  const imported = db.prepare('INSERT INTO imported (position, input) VALUES (?, ?)')
  IMPORTED.forEach((input, i) => imported.run(i, input))
  const recent = db.prepare('INSERT INTO recent (input) VALUES (?)')
  for (const input of RECENT) recent.run(input)
  const hl = db.prepare('INSERT INTO highlights (book_id, chapter, verse, start_pos, end_pos, color) VALUES (?, ?, ?, ?, ?, ?)')
  hl.run(1, 1, 1, 0, 14, '#ffd84a') // Genesis 1:1 "In the beginning"
  hl.run(43, 3, 16, 4, 7, '#8fd18f') // John 3:16 "God"
  db.close()
}

const CHATBOT_ANSWER = [
  'Sure! Here is a lesson on the Good Samaritan for adults, using the King James Version.',
  '',
  '```text',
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
  '```',
  '',
  'I hope this helps your class! Let me know if you would like discussion questions.',
].join('\n')

// ---------- the app ----------

/**
 * Watching a run: with E2E_SLOW set to a number of milliseconds, every click, key press and typing pauses that long
 * first, so the steps can be followed in the app's windows. Electron launches have no slowMo option of their own.
 */
const SLOW = Number(process.env.E2E_SLOW ?? 0)
let slowed = false
function slowDown(p: Page): void {
  if (!SLOW || slowed) return
  slowed = true
  const pause = () => new Promise(r => setTimeout(r, SLOW))
  const wrap = (proto: Record<string, unknown>, names: string[]) => {
    for (const name of names) {
      const real = proto[name] as ((...args: unknown[]) => Promise<unknown>) | undefined
      if (typeof real !== 'function') continue
      proto[name] = async function (this: unknown, ...args: unknown[]) {
        await pause()
        return real.apply(this, args)
      }
    }
  }
  const actions = ['click', 'dblclick', 'fill', 'press', 'pressSequentially', 'type', 'check', 'uncheck', 'dragTo', 'selectText']
  wrap(Object.getPrototypeOf(p.locator('body')), actions)
  wrap(Object.getPrototypeOf(p.keyboard), ['press', 'type', 'insertText'])
  wrap(Object.getPrototypeOf(p.mouse), ['click', 'dblclick', 'down', 'up'])
}

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`], cwd: ROOT })
  await app.context().tracing.start({ screenshots: true, snapshots: true })
  page = await app.firstWindow()
  slowDown(page)
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Show', exact: true })).toBeVisible()
  // The Bible index has loaded once Browse lists the books.
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await app.evaluate(({ ipcMain, clipboard }, channel) => {
    const g = globalThis as WithE2e
    g.e2e = { presented: [], dialogs: [], clip: '' }
    type Sent = { groups: { label: string }[]; blank: boolean; map: { id: string; title: string; view: MapView } | null }
    ipcMain.on(channel, (_e, s: Sent) =>
      g.e2e.presented.push({
        labels: s.groups.map(x => x.label),
        blank: s.blank,
        map: s.map ? { id: s.map.id, title: s.map.title, view: s.map.view } : null,
      }),
    )
    // Async, as Electron's own clipboard methods are typed.
    clipboard.readText = async () => g.e2e.clip
    clipboard.writeText = async (text: string) => {
      g.e2e.clip = text
    }
  }, PRESENT_CHANNEL)
}

async function closeApp(name: string): Promise<void> {
  const trace = join(ROOT, 'test-results', `lessons-trace-${name}.zip`)
  await app.context().tracing.stop({ path: trace })
  await app.close()
  if (!failed && !process.env.E2E_TRACE) rmSync(trace, { force: true })
}

/** Replaces the open/save dialogs; null answers as if the dialog was cancelled. Clears the record of dialogs asked for. */
async function stubDialogs(o: { save?: string | null; open?: string | null }): Promise<void> {
  await app.evaluate(({ dialog }, o) => {
    const e2e = (globalThis as WithE2e).e2e
    e2e.dialogs = []
    const opts = (args: unknown[]) => (args[args.length - 1] ?? {}) as { title?: string; defaultPath?: string }
    dialog.showSaveDialog = (async (...args: unknown[]) => {
      e2e.dialogs.push({ kind: 'save', title: opts(args).title ?? '', defaultPath: opts(args).defaultPath ?? '' })
      return o.save ? { canceled: false, filePath: o.save } : { canceled: true, filePath: '' }
    }) as typeof dialog.showSaveDialog
    dialog.showOpenDialog = (async (...args: unknown[]) => {
      e2e.dialogs.push({ kind: 'open', title: opts(args).title ?? '', defaultPath: opts(args).defaultPath ?? '' })
      return o.open ? { canceled: false, filePaths: [o.open] } : { canceled: true, filePaths: [] }
    }) as typeof dialog.showOpenDialog
  }, { save: o.save ?? null, open: o.open ?? null })
}

const dialogs = () => app.evaluate(() => (globalThis as WithE2e).e2e.dialogs)
const presented = () => app.evaluate(() => (globalThis as WithE2e).e2e.presented)
const lastShown = async () => (await presented()).at(-1) ?? null
const setClipboard = (text: string) => app.evaluate((_e, t) => ((globalThis as WithE2e).e2e.clip = t), text)
const getClipboard = () => app.evaluate(() => (globalThis as WithE2e).e2e.clip)
const control = () => page.evaluate(() => (window as WithBible).bible.control.getLesson())
const recentNow = () => page.evaluate(() => (window as WithBible).bible.control.listRecent())
const studyPrefs = () => page.evaluate(() => (window as WithBible).bible.control.getStudyPrefs())

/** Keeps the display window on this screen as an ordinary window, so a run never covers another monitor. */
async function displayOnThisScreen(): Promise<void> {
  const home = await app.evaluate(({ BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return screen.getDisplayMatching(win.getBounds()).id
  })
  await page.evaluate(id => (window as WithBible).bible.control.setDisplayMonitor(id), home)
}

async function displayPage(): Promise<Page> {
  await expect.poll(() => app.windows().some(w => w.url().includes('#/display'))).toBe(true)
  const win = app.windows().find(w => w.url().includes('#/display'))!
  await win.waitForLoadState('domcontentloaded')
  return win
}

// ---------- the study window ----------

const verseBox = () => page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
const lists = () => page.getByRole('region', { name: 'Lists' })
const title = () => lists().locator('.lesson__title')
const dirtyMark = () => lists().locator('.lesson__dirty')
const steps = () => lists().locator('.lesson-step')
const step = (n: number) => steps().nth(n - 1)
const stepButton = (n: number) => step(n).locator('.lesson-step__open')
const stepLabels = () => lists().locator('.lesson-step__open')
const stepNamed = (label: string) =>
  steps().filter({ has: page.locator('.lesson-step__open', { hasText: new RegExp(`\\d+\\. (🗺 )?${escape(label)}$`) }) })
const strip = () => page.locator('.lesson-strip')
const button = (name: string) => lists().getByRole('button', { name, exact: true })
const asking = () => lists().getByText(/^Save changes to ".*"\?$/)
const paneAdd = () => page.locator('.reading-pane__bar').getByRole('button', { name: 'Add to lesson' })
const mapAdd = () => page.locator('.reading-tabs').getByRole('button', { name: 'Add to lesson' })
const menuItem = (name: string) => page.getByRole('menu').getByRole('menuitem', { name, exact: true })
const lessonKeysBox = () => page.getByRole('checkbox', { name: /Page Down \/ Page Up step through a lesson while presenting/ })

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function showRef(text: string): Promise<void> {
  await verseBox().fill(text)
  await verseBox().press('Enter')
}

async function openLists(): Promise<void> {
  const head = lists().getByRole('button', { name: /Lists/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await expect(lists().getByRole('tablist')).toBeVisible()
}

async function noteOn(n: number, text: string): Promise<void> {
  const hasNote = (await step(n).locator('.lesson-step__note').count()) > 0
  await stepButton(n).click({ button: 'right' })
  await menuItem(hasNote ? 'Edit note' : 'Add note').click()
  const box = lists().getByLabel('Step note')
  await box.fill(text)
  await box.press('Enter')
}

/** Opens a map from the Maps section at its whole view, then zooms in twice. Returns the zoomed view. */
async function openZoomedMap(name: string): Promise<MapView> {
  const maps = page.getByRole('region', { name: 'Maps' })
  const head = maps.getByRole('button', { name: /Maps/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await maps.getByLabel('Filter maps').fill(name)
  await maps.locator('.maps__all').getByRole('button', { name: new RegExp(`^${escape(name)}`) }).click()
  await maps.locator('.maps__preview').getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page.locator('.map-viewer')).toHaveAttribute('aria-label', `Map: ${name}`)
  await expect(page.locator('.map-viewer__img')).toBeVisible()
  await page.getByTitle('Whole map').click()
  await expect.poll(async () => (await studyPrefs()).map?.view).toEqual(WHOLE)
  // The view is saved after a short pause. The whole map may be letterboxed, so only the second step is exactly 1.5×.
  const savedW = async () => (await studyPrefs()).map?.view.w ?? WHOLE.w
  await page.getByTitle('Zoom in').click()
  await expect.poll(savedW).not.toBe(WHOLE.w)
  const first = await savedW()
  await page.getByTitle('Zoom in').click()
  await expect.poll(savedW).toBeCloseTo(first / 1.5, 4)
  return (await studyPrefs()).map!.view
}

/** Clicks somewhere that is not a text box, so the study window's keys (N, P, B, Page Down) act. */
async function focusOutside(): Promise<void> {
  await page.locator('.reading-pane').locator('.lesson-strip, .reading-pane__bar').first().click({ position: { x: 2, y: 2 } })
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? '')).not.toMatch(/INPUT|TEXTAREA|SELECT/)
}

const stripStep = (n: number, of: number) => expect(strip()).toContainText(`Step ${n} of ${of}`)

// ---------- the checklist ----------

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  userData = join(work, 'user-data')
  mkdirSync(userData)
  makeOldUserDb(join(userData, 'user.db'))
  await launch()
  await displayOnThisScreen()
})

test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) failed = true
})

test.afterAll(async () => {
  if (app) await closeApp('end').catch(() => {})
  if (!failed) rmSync(work, { recursive: true, force: true })
  else console.log(`Test folder kept for inspection: ${work}`)
})

test.describe('A. Old Imported list moved into a lesson', () => {
  test('A1-A6', async () => {
    await test.step('A1 open Lists in the Find column if folded', openLists)
    await test.step('A2 tabs are Lesson and Recent; no Imported tab', async () => {
      await expect(lists().getByRole('tab')).toHaveText(['Lesson', 'Recent'])
    })
    await test.step('A3 Lesson tab shows "Imported list" with the old lines, numbered', async () => {
      await expect(title()).toHaveText('Imported list')
      await expect(stepLabels()).toHaveText(['1. John 3:16', '2. Psalms 23', '3. Genesis 1:1-3'])
    })
    await test.step('A4 no • after the title', async () => {
      await expect(dirtyMark()).toHaveCount(0)
    })
    await test.step('A5 Recent entries still there', async () => {
      await lists().getByRole('tab', { name: 'Recent' }).click()
      await expect(lists().locator('ul.selectable li')).toHaveText([...RECENT].reverse())
      await lists().getByRole('tab', { name: 'Lesson' }).click()
    })
    await test.step('A6 highlights still there (Genesis 1:1 opened from the lesson)', async () => {
      await stepButton(3).click()
      await expect(page.locator('.reading__text[data-verse-key="1.1.1"] span[style*="background"]')).toContainText('In the')
    })
  })
})

test.describe('B. New lesson', () => {
  test('B1-B3', async () => {
    await test.step('B1 New gives an empty "Untitled lesson" with no question (nothing unsaved)', async () => {
      await button('New').click()
      await expect(asking()).toHaveCount(0)
      await expect(title()).toHaveText('Untitled lesson')
      await expect(steps()).toHaveCount(0)
      await expect(dirtyMark()).toHaveCount(0)
    })
    await test.step('B2 double-click the title, type "Test lesson", Enter: renamed and • appears', async () => {
      await title().dblclick()
      const box = lists().getByLabel('Lesson title')
      await box.fill('Test lesson')
      await box.press('Enter')
      await expect(title()).toHaveText('Test lesson •')
      await expect(dirtyMark()).toHaveCount(1)
    })
    await test.step('B3 double-click the title, Esc: unchanged', async () => {
      await title().dblclick()
      const box = lists().getByLabel('Lesson title')
      await box.fill('Something else')
      await box.press('Escape')
      await expect(box).toHaveCount(0)
      await expect(title()).toHaveText('Test lesson •')
    })
  })
})

test.describe('C. Adding steps', () => {
  test('C1-C6', async () => {
    await test.step('C1 type "jn 3:16-18" + Enter; select verses 16-17', async () => {
      await showRef('jn 3:16-18')
      await page.locator('[data-number="43.3.16"]').click()
      await page.locator('[data-number="43.3.17"]').click({ modifiers: ['Shift'] })
      await expect(verseBox()).toHaveValue(/3:16-17$/)
      await expect(page.locator('.reading__verse.is-selected')).toHaveCount(2)
    })
    await test.step('C2 Add to lesson (reading pane top) is enabled; click gives step 1', async () => {
      await expect(paneAdd()).toBeEnabled()
      await paneAdd().click()
      await expect(stepLabels()).toHaveText(['1. John 3:16-17'])
    })
    await test.step('C3 with no verses selected, Add to lesson is disabled', async () => {
      await page.getByRole('button', { name: 'Clear', exact: true }).click()
      await expect(paneAdd()).toBeDisabled()
    })
    await test.step('C4 right-click the reading text, Add to lesson gives step 2', async () => {
      await showRef('mt 5:3-5')
      await page.locator('.reading__text[data-verse-key="40.5.4"]').click({ button: 'right' })
      await menuItem('Add to lesson').click()
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. Matthew 5:3-5'])
    })
    await test.step('C5 open a map, zoom in, Add to lesson (map tab row) gives a 🗺 step with the map name', async () => {
      const zoomed = await openZoomedMap(EXODUS)
      c5View = zoomed
      await expect(mapAdd()).toBeEnabled()
      await mapAdd().click()
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. Matthew 5:3-5', `3. 🗺 ${EXODUS}`])
      expect((await control())!.lesson.steps[2]).toEqual({ kind: 'map', name: EXODUS, view: zoomed, note: '' })
    })
    await test.step('C6 with step 1 current, another passage goes right after it, selected not current', async () => {
      await stepButton(1).click()
      await expect(step(1)).toHaveClass(/is-current/)
      await stripStep(1, 3)
      await showRef('jn 1:1')
      await paneAdd().click()
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. John 1:1', '3. Matthew 5:3-5', `4. 🗺 ${EXODUS}`])
      await expect(step(2)).toHaveClass(/is-selected/)
      await expect(step(2)).not.toHaveClass(/is-current/)
      await expect(step(1)).toHaveClass(/is-current/)
    })
  })
})

test.describe('D. Editing', () => {
  test('D1-D11', async () => {
    const note1 = () => step(1).locator('.lesson-step__note')
    await test.step('D1 right-click a step, Add note, type, Enter: the note is under the step', async () => {
      await stepButton(1).click({ button: 'right' })
      await menuItem('Add note').click()
      const box = lists().getByLabel('Step note')
      await box.fill('Remember this')
      await box.press('Enter')
      await expect(note1()).toHaveText('Remember this')
    })
    await test.step('D2 click the note, Shift+Enter, a second line, Enter: both lines kept', async () => {
      await note1().click()
      const box = lists().getByLabel('Step note')
      await box.press('End')
      await box.press('Shift+Enter')
      await box.pressSequentially('second line')
      await box.press('Enter')
      await expect(box).toHaveCount(0)
      expect(await note1().textContent()).toBe('Remember this\nsecond line')
    })
    await test.step('D3 click the note, change nothing, click away: unchanged (no • part is checked after E1)', async () => {
      await note1().click()
      await expect(lists().getByLabel('Step note')).toBeVisible()
      await title().click()
      await expect(lists().getByLabel('Step note')).toHaveCount(0)
      expect(await note1().textContent()).toBe('Remember this\nsecond line')
    })
    await test.step('D4 click the note, type, Esc: the change is dropped', async () => {
      await note1().click()
      const box = lists().getByLabel('Step note')
      await box.press('End')
      await box.pressSequentially(' and more')
      await box.press('Escape')
      await expect(box).toHaveCount(0)
      expect(await note1().textContent()).toBe('Remember this\nsecond line')
    })
    await test.step('D5 right-click a step with a note: "Edit note"; clear + Enter removes the note', async () => {
      await noteOn(3, 'temporary note')
      await expect(step(3).locator('.lesson-step__note')).toHaveText('temporary note')
      await stepButton(3).click({ button: 'right' })
      await expect(menuItem('Edit note')).toBeVisible()
      await menuItem('Edit note').click()
      const box = lists().getByLabel('Step note')
      await box.fill('')
      await box.press('Enter')
      await expect(step(3).locator('.lesson-step__note')).toHaveCount(0)
    })
    await test.step('D6 drag a step: it moves and the steps are renumbered', async () => {
      await step(3).dragTo(step(2))
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. Matthew 5:3-5', '3. John 1:1', `4. 🗺 ${EXODUS}`])
    })
    await test.step('D7 selecting text in a note does not drag (checked: not draggable while editing; text selects)', async () => {
      await note1().click()
      const box = lists().getByLabel('Step note')
      await expect(step(1)).toHaveAttribute('draggable', 'false')
      await expect(step(2)).toHaveAttribute('draggable', 'true')
      const r = (await box.boundingBox())!
      await page.mouse.move(r.x + 4, r.y + 8)
      await page.mouse.down()
      await page.mouse.move(r.x + r.width / 2, r.y + 8, { steps: 5 })
      await page.mouse.move(r.x + r.width - 4, r.y + 8, { steps: 5 })
      await page.mouse.up()
      const sel = await box.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)
      expect(sel).toBeGreaterThan(0)
      await box.press('Escape')
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. Matthew 5:3-5', '3. John 1:1', `4. 🗺 ${EXODUS}`])
      expect(await note1().textContent()).toBe('Remember this\nsecond line')
    })
    await test.step('(setup for D8/D9: four spare steps to delete)', async () => {
      for (const ref of ['gen 2:1', 'gen 3:1', 'gen 4:1', 'gen 5:1']) {
        await showRef(ref)
        await paneAdd().click()
      }
      await expect(steps()).toHaveCount(8)
    })
    await test.step('D8 select a step + Delete removes it; Ctrl+click two + Delete removes both', async () => {
      await stepNamed('Genesis 2:1').locator('.lesson-step__open').click()
      await page.keyboard.press('Delete')
      await expect(stepNamed('Genesis 2:1')).toHaveCount(0)
      await expect(steps()).toHaveCount(7)
      await stepNamed('Genesis 3:1').locator('.lesson-step__open').click({ modifiers: ['Control'] })
      await stepNamed('Genesis 4:1').locator('.lesson-step__open').click({ modifiers: ['Control'] })
      await expect(lists().locator('.lesson-step.is-selected')).toHaveCount(2)
      await page.keyboard.press('Delete')
      await expect(stepNamed('Genesis 3:1')).toHaveCount(0)
      await expect(stepNamed('Genesis 4:1')).toHaveCount(0)
      await expect(steps()).toHaveCount(5)
    })
    await test.step('D9 right-click, Delete removes the step', async () => {
      await stepNamed('Genesis 5:1').locator('.lesson-step__open').click({ button: 'right' })
      await menuItem('Delete').click()
      await expect(stepNamed('Genesis 5:1')).toHaveCount(0)
      await expect(stepLabels()).toHaveText(['1. John 3:16-17', '2. Matthew 5:3-5', '3. John 1:1', `4. 🗺 ${EXODUS}`])
    })
    await test.step('D10 right-click, Esc: the menu closes and nothing else happens', async () => {
      await showRef('ps 1:1')
      await stepButton(2).click({ button: 'right' })
      await expect(page.getByRole('menu')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)
      await expect(verseBox()).toHaveValue('ps 1:1')
      await expect(page.locator('.reading__verse.is-selected')).toHaveCount(1)
      await expect(steps()).toHaveCount(4)
    })
    await test.step('D11 Ctrl+click / Shift+click only select; nothing opens', async () => {
      await stepButton(3).click({ modifiers: ['Control'] })
      await stepButton(4).click({ modifiers: ['Shift'] })
      await expect(step(3)).toHaveClass(/is-selected/)
      await expect(step(4)).toHaveClass(/is-selected/)
      await expect(lists().locator('.lesson-step.is-current')).toHaveCount(0)
      await expect(strip()).toHaveCount(0)
      await expect(verseBox()).toHaveValue('ps 1:1')
      await expect(page.locator('.reading-tabs [role="tab"][aria-selected="true"]')).not.toContainText('Map:')
    })
  })
})

test.describe('E. Files', () => {
  test('E1-E8', async () => {
    const file = () => join(work, 'Test lesson.txt')
    const copy = () => join(work, 'Test lesson copy.txt')
    const lines = (path: string) => readFileSync(path, 'utf8').split('\r\n')
    await test.step('E1 Save (no file yet): the save dialog suggests "Test lesson.txt"; • disappears', async () => {
      await stubDialogs({ save: file() })
      await button('Save').click()
      await expect(dirtyMark()).toHaveCount(0)
      expect(await dialogs()).toEqual([{ kind: 'save', title: 'Save lesson', defaultPath: 'Test lesson.txt' }])
      expect(existsSync(file())).toBe(true)
    })
    await test.step('D3 (saved lesson) click a note, change nothing, click away: no •', async () => {
      await step(1).locator('.lesson-step__note').click()
      await expect(lists().getByLabel('Step note')).toBeVisible()
      await title().click()
      await expect(lists().getByLabel('Step note')).toHaveCount(0)
      await expect(dirtyMark()).toHaveCount(0)
    })
    await test.step('E2 change, Save: saved to the same file with no dialog', async () => {
      await stubDialogs({ save: join(work, 'WRONG.txt') })
      await noteOn(4, 'Point to the Red Sea')
      await expect(dirtyMark()).toHaveCount(1)
      await button('Save').click()
      await expect(dirtyMark()).toHaveCount(0)
      expect(await dialogs()).toEqual([])
      expect(readFileSync(file(), 'utf8')).toContain('> Point to the Red Sea')
    })
    await test.step('E3 Save As… opens the dialog even with a file', async () => {
      await stubDialogs({ save: copy() })
      await button('Save As…').click()
      await expect.poll(() => existsSync(copy())).toBe(true)
      expect((await dialogs()).map(d => d.kind)).toEqual(['save'])
      expect((await control())!.path).toBe(copy())
    })
    await test.step('E4 the file: "Lesson: Test lesson" first, one step per line, "map: … @ …", notes "> "', async () => {
      const l = lines(copy())
      const v = c5View!
      const view = [v.cx, v.cy, v.w, v.h].map(n => String(Math.round(n * 10000) / 10000)).join(' ')
      // Passages are written as the verse box writes them (three-letter book names).
      expect(l).toEqual([
        'Lesson: Test lesson',
        'Joh 3:16-17',
        '> Remember this',
        '> second line',
        'Mat 5:3-5',
        'Joh 1:1',
        `map: ${EXODUS} @ ${view}`,
        '> Point to the Red Sea',
        '',
      ])
    })
    await test.step('E5 "# my comment" and "ps 23" added in Notepad, Open…: the step only; Save drops the comment', async () => {
      appendFileSync(copy(), '# my comment\r\nps 23\r\n')
      await stubDialogs({ open: copy() })
      await button('Open…').click()
      await expect(steps()).toHaveCount(5)
      await expect(stepLabels().nth(4)).toHaveText('5. Psalms 23')
      await expect(stepLabels().filter({ hasText: 'comment' })).toHaveCount(0)
      await button('Save').click()
      await expect.poll(() => readFileSync(copy(), 'utf8')).not.toContain('# my comment')
      expect(lines(copy())).toContain('ps 23')
    })
    await test.step('E6 with •, New asks to save: Cancel keeps; Don\'t save replaces; Save saves then starts new', async () => {
      await noteOn(2, 'E6 change')
      await expect(dirtyMark()).toHaveCount(1)
      await button('New').click()
      await expect(asking()).toHaveText('Save changes to "Test lesson"?')
      await button('Cancel').click()
      await expect(asking()).toHaveCount(0)
      await expect(title()).toHaveText('Test lesson •')
      await expect(steps()).toHaveCount(5)

      await button('New').click()
      await button("Don't save").click()
      await expect(title()).toHaveText('Untitled lesson')
      await expect(steps()).toHaveCount(0)
      expect(readFileSync(copy(), 'utf8')).not.toContain('E6 change')

      await stubDialogs({ open: copy(), save: join(work, 'WRONG.txt') })
      await button('Open…').click()
      await expect(title()).toHaveText('Test lesson')
      await noteOn(2, 'E6 saved change')
      await button('New').click()
      await expect(asking()).toBeVisible()
      await button('Save').click()
      await expect(title()).toHaveText('Untitled lesson')
      expect(readFileSync(copy(), 'utf8')).toContain('> E6 saved change')
      expect(await dialogs()).toEqual([{ kind: 'open', title: 'Open lesson', defaultPath: '' }])
    })
    await test.step('E7 never-saved lesson: New, Save, cancel the dialog: not replaced', async () => {
      await title().dblclick()
      await lists().getByLabel('Lesson title').fill('Never saved')
      await lists().getByLabel('Lesson title').press('Enter')
      await expect(title()).toHaveText('Never saved •')
      await stubDialogs({ save: null })
      await button('New').click()
      await expect(asking()).toHaveText('Save changes to "Never saved"?')
      await button('Save').click()
      await expect.poll(async () => (await dialogs()).length).toBe(1)
      await expect(asking()).toHaveCount(0)
      await expect(title()).toHaveText('Never saved •')
    })
    await test.step('E8 open an old verse list .txt: one step per line, title = file name', async () => {
      const old = join(work, 'Old verse list.txt')
      writeFileSync(old, 'jn 3:16\r\nrom 8:28\r\nps 23:1\r\n')
      await stubDialogs({ open: old })
      await button('Open…').click()
      await button("Don't save").click()
      await expect(title()).toHaveText('Old verse list')
      await expect(stepLabels()).toHaveText(['1. John 3:16', '2. Romans 8:28', '3. Psalms 23:1'])
      await expect(dirtyMark()).toHaveCount(0)
    })
  })
})

test.describe('F. Kept across restart', () => {
  test('F1-F4', async () => {
    await test.step('F1 make an unsaved change (•)', async () => {
      await noteOn(1, 'Kept across restart')
      await expect(dirtyMark()).toHaveCount(1)
      // Kept at once in user.db; wait for it before closing.
      await expect.poll(async () => (await control())?.lesson.steps[0].note).toBe('Kept across restart')
    })
    await test.step('F2 close and restart (same user-data folder)', async () => {
      await closeApp('before-restart')
      await launch()
    })
    await test.step('F3 the same lesson with •, steps and notes', async () => {
      await openLists()
      await expect(title()).toHaveText('Old verse list •')
      await expect(stepLabels()).toHaveText(['1. John 3:16', '2. Romans 8:28', '3. Psalms 23:1'])
      await expect(step(1).locator('.lesson-step__note')).toHaveText('Kept across restart')
    })
    await test.step('F4 Save goes straight to its file with no dialog', async () => {
      await stubDialogs({ save: join(work, 'WRONG.txt') })
      await button('Save').click()
      await expect(dirtyMark()).toHaveCount(0)
      expect(await dialogs()).toEqual([])
      expect(readFileSync(join(work, 'Old verse list.txt'), 'utf8')).toContain('> Kept across restart')
    })
  })
})

test.describe('G. Chatbot', () => {
  test('G1-G6', async () => {
    const samaritan = join(work, 'The Good Samaritan.txt')
    await test.step('G1 Copy AI prompt: the notice, and the prompt is on the clipboard', async () => {
      await button('Copy AI prompt').click()
      await expect(lists().getByText(COPIED)).toBeVisible()
      const prompt = await getClipboard()
      expect(prompt).toContain('Write a Bible lesson on ___')
      expect(prompt).toContain(`- ${PALESTINE}`)
    })
    // G2 stays manual: paste the prompt into a real chatbot and copy its answer. A canned answer stands in for it.
    await test.step('G3 a whole chatbot answer, Paste lesson: only the code block; title from its Lesson: line; •', async () => {
      await setClipboard(CHATBOT_ANSWER)
      await button('Paste lesson').click()
      await expect(title()).toHaveText('The Good Samaritan •')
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
    await test.step('G4 ⚠ marks with a reason on hover (bad reference; Map not found: "…")', async () => {
      await expect(lists().locator('.lesson-step .warn')).toHaveCount(2)
      await step(5).locator('.warn').hover()
      await expect(step(5).locator('.warn')).toHaveAttribute('title', /\S/)
      await expect(step(6).locator('.warn')).toHaveAttribute('title', 'Map not found: "The Road to Jericho"')
      await stubDialogs({ save: samaritan })
      await button('Save').click()
      await expect(dirtyMark()).toHaveCount(0)
      expect((await dialogs())[0].defaultPath).toBe('The Good Samaritan.txt')
    })
    await test.step('G5 plain text with no references: every step ⚠', async () => {
      await setClipboard('Remember what we talked about last week\nBring your Bibles and a friend')
      await button('Paste lesson').click()
      await expect(title()).toHaveText('Untitled lesson •')
      await expect(steps()).toHaveCount(2)
      await expect(lists().locator('.lesson-step .warn')).toHaveCount(2)
    })
    await test.step('G6 clipboard with only spaces: "The clipboard has no text to paste."', async () => {
      await setClipboard('   \n  ')
      await button('Paste lesson').click()
      await button("Don't save").click()
      await expect(lists().getByText('The clipboard has no text to paste.')).toBeVisible()
      await expect(steps()).toHaveCount(2)
    })
  })
})

test.describe('H. Teaching, not presenting', () => {
  test('H1-H8', async () => {
    let recentBefore: string[] = []
    let exodusView: MapView | null = null
    await test.step('(setup: open the Good Samaritan lesson again and add a zoomed map as step 8)', async () => {
      await stubDialogs({ open: join(work, 'The Good Samaritan.txt') })
      await button('Open…').click()
      await button("Don't save").click()
      await expect(title()).toHaveText('The Good Samaritan')
      exodusView = await openZoomedMap(EXODUS)
      await mapAdd().click()
      await expect(stepLabels().nth(7)).toHaveText(`8. 🗺 ${EXODUS}`)
      expect((await control())!.lesson.steps[7]).toEqual({ kind: 'map', name: EXODUS, view: exodusView, note: '' })
      // Close the map, so H3 must open it.
      await page.getByRole('button', { name: 'Close map' }).click()
      recentBefore = await recentNow()
      expect(await presented()).toEqual([])
    })
    await test.step('H1 click a passage step: it opens in the reading pane and is not sent', async () => {
      await stepButton(1).click()
      await expect(verseBox()).toHaveValue('luke 10:25-29')
      await expect(page.locator('.reading__verse.is-selected')).toHaveCount(5)
      await expect(page.locator('.reading__text[data-verse-key="42.10.25"]')).toBeVisible()
      expect(await presented()).toEqual([])
      expect(app.windows()).toHaveLength(1)
    })
    await test.step('H2 the strip shows "Step N of M" and the note', async () => {
      await expect(strip()).toHaveText('Step 1 of 8 Ask the class: who is my neighbour today?')
    })
    await test.step('H3 a map step opens the map at its zoom', async () => {
      await stepButton(8).click()
      await expect(page.locator('.map-viewer')).toHaveAttribute('aria-label', `Map: ${EXODUS}`)
      await expect.poll(async () => (await studyPrefs()).map?.view).toEqual(exodusView)
      await expect(strip()).toContainText('Step 8 of 8 · End of lesson')
    })
    await test.step('H4 a ⚠ step: nothing opens; the strip shows the problem', async () => {
      await stepButton(6).click()
      await expect(strip()).toContainText('Step 6 of 8')
      await expect(strip()).toContainText('⚠ Map not found: "The Road to Jericho"')
      await expect(page.locator('.map-viewer')).toHaveAttribute('aria-label', `Map: ${EXODUS}`)
      await stepButton(5).click()
      await expect(strip()).toContainText('Step 5 of 8')
      await expect(strip().locator('.warn')).toBeVisible()
      await expect(verseBox()).toHaveValue('luke 10:25-29')
      expect(await presented()).toEqual([])
    })
    await test.step('H5 (focus outside the verse box) N/P move; the last step says "End of lesson"; N there stays', async () => {
      await focusOutside()
      await page.keyboard.press('n')
      await stripStep(6, 8)
      await page.keyboard.press('n')
      await stripStep(7, 8)
      await expect(verseBox()).toHaveValue('jn 15:13')
      await page.keyboard.press('n')
      await expect(strip()).toContainText('Step 8 of 8 · End of lesson')
      await page.keyboard.press('n')
      await expect(strip()).toContainText('Step 8 of 8 · End of lesson')
      await page.keyboard.press('p')
      await stripStep(7, 8)
    })
    await test.step('H6 Page Down scrolls and does not step', async () => {
      const pane = page.locator('.reading-pane__scroll')
      await page.keyboard.press('Home')
      await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(0)
      await page.keyboard.press('PageDown')
      await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await stripStep(7, 8)
    })
    await test.step('H7 typing "n" in the verse box types it', async () => {
      await verseBox().fill('')
      await verseBox().press('n')
      await expect(verseBox()).toHaveValue('n')
      await stripStep(7, 8)
      await verseBox().fill('')
    })
    await test.step('H8 the steps were not added to Recent', async () => {
      expect(await recentNow()).toEqual(recentBefore)
    })
  })
})

test.describe('I. Teaching, presenting', () => {
  test('I1-I11', async () => {
    let display: Page
    const shownLabels = async () => (await lastShown())?.labels ?? []
    const displayText = () => display.locator('body').innerText()
    await test.step('I1 Present ▶, Follow unticked', async () => {
      await stepButton(1).click()
      await stripStep(1, 8)
      await page.getByRole('button', { name: 'Present ▶' }).click()
      display = await displayPage()
      const follow = page.getByRole('toolbar', { name: 'Display' }).getByRole('checkbox', { name: 'Follow' })
      await follow.uncheck()
      await expect(follow).not.toBeChecked()
      await expect.poll(shownLabels).toEqual(['Luke 10:25-29'])
      await expect(display.locator('.verse-heading')).toHaveText(['Luke 10:25-29'])
    })
    await test.step('I2 N: the step reaches the display even with Follow off', async () => {
      await focusOutside()
      await page.keyboard.press('n')
      await stripStep(2, 8)
      await expect.poll(shownLabels).toEqual(['Luke 10:30-37'])
      await expect(display.locator('.verse-heading')).toHaveText(['Luke 10:30-37'])
    })
    await test.step('I3 the strip is only in the study window, never on the display', async () => {
      await expect(strip()).toContainText('The priest and the Levite passed by on the other side.')
      await expect(display.locator('.lesson-strip')).toHaveCount(0)
      expect(await displayText()).not.toContain('The priest and the Levite passed by')
      expect(await displayText()).not.toContain('Step 2 of 8')
    })
    await test.step('I4 a map step: the display shows the map (step 3, whole map)', async () => {
      await page.keyboard.press('n')
      await stripStep(3, 8)
      await expect.poll(async () => (await lastShown())?.map?.title).toBe(PALESTINE)
      await expect(display.locator('.map-display__img')).toBeVisible()
      expect(await displayText()).not.toContain('Trace the road down')
    })
    await test.step('I5 a ⚠ step: the display keeps what it had', async () => {
      await page.keyboard.press('n')
      await stripStep(4, 8)
      await expect.poll(shownLabels).toEqual(['Leviticus 19:18'])
      const count = (await presented()).length
      await page.keyboard.press('n')
      await stripStep(5, 8)
      await page.keyboard.press('n')
      await stripStep(6, 8)
      await page.waitForTimeout(500)
      expect((await presented()).length).toBe(count)
      await expect(display.locator('.verse-heading')).toHaveText(['Leviticus 19:18'])
    })
    await test.step('I4 (zoom) a map step: the display shows the map at the saved zoom (checked: the view sent)', async () => {
      await page.keyboard.press('n')
      await stripStep(7, 8)
      await page.keyboard.press('n')
      await stripStep(8, 8)
      const step8 = (await control())!.lesson.steps[7]
      await expect.poll(async () => (await lastShown())?.map?.title).toBe(EXODUS)
      expect((await lastShown())!.map!.view).toEqual(step8.kind === 'map' ? step8.view : null)
      await expect(display.locator('.map-display__img')).toBeVisible()
    })
    await test.step('I6 Page Up / Page Down step', async () => {
      await page.keyboard.press('PageUp')
      await stripStep(7, 8)
      await expect.poll(shownLabels).toEqual(['John 15:13'])
      await page.keyboard.press('PageDown')
      await stripStep(8, 8)
      await expect.poll(async () => (await lastShown())?.map?.title).toBe(EXODUS)
      await page.keyboard.press('PageUp')
      await page.keyboard.press('PageUp')
      await stripStep(6, 8)
    })
    await test.step('I7 Esc then N: still steps', async () => {
      await page.keyboard.press('Escape')
      await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? '')).not.toBe('INPUT')
      await page.keyboard.press('n')
      await stripStep(7, 8)
      await expect.poll(shownLabels).toEqual(['John 15:13'])
    })
    await test.step('I8 Follow on, Page Down quickly across a passage then a map: the display ends on the strip\'s step', async () => {
      await stepButton(1).click()
      await expect.poll(shownLabels).toEqual(['Luke 10:25-29'])
      const follow = page.getByRole('toolbar', { name: 'Display' }).getByRole('checkbox', { name: 'Follow' })
      await follow.check()
      await focusOutside()
      await page.keyboard.press('PageDown')
      await page.keyboard.press('PageDown')
      await stripStep(3, 8)
      await page.waitForTimeout(1500)
      expect((await lastShown())?.map?.title).toBe(PALESTINE)
      await expect(display.locator('.map-display__img')).toBeVisible()
    })
    await test.step('I9 B blanks; N is not shown until unblanked', async () => {
      await page.keyboard.press('b')
      await expect.poll(async () => (await lastShown())?.blank).toBe(true)
      await expect(display.locator('.display-logo')).toBeVisible()
      await page.keyboard.press('n')
      await stripStep(4, 8)
      await expect.poll(shownLabels).toEqual(['Leviticus 19:18'])
      expect((await lastShown())?.blank).toBe(true)
      await expect(display.locator('.display-logo')).toBeVisible()
      await expect(display.locator('.verse-heading')).toHaveCount(0)
      await page.keyboard.press('b')
      await expect.poll(async () => (await lastShown())?.blank).toBe(false)
      await expect(display.locator('.verse-heading')).toHaveText(['Leviticus 19:18'])
    })
    await test.step('I10 a typed reference + Enter is shown; Page Down in the box scrolls; click outside: Page Down steps', async () => {
      await showRef('ps 23')
      await expect.poll(shownLabels).toEqual(['Psalms 23'])
      await expect(display.locator('.verse-heading')).toHaveText(['Psalms 23'])
      await verseBox().press('PageDown')
      await page.waitForTimeout(300)
      await stripStep(4, 8)
      await focusOutside()
      await page.keyboard.press('PageDown')
      await stripStep(5, 8)
    })
    await test.step('I11 stop presenting', async () => {
      await page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }).click()
      await expect(page.getByRole('toolbar', { name: 'Display' })).toHaveCount(0)
      await expect.poll(() => app.windows().length).toBe(1)
      await expect(page.getByRole('button', { name: 'Present ▶' })).toBeVisible()
    })
  })
})

test.describe('J. Settings', () => {
  test('J1-J3', async () => {
    await test.step('J1 Settings → Lessons: "Page Down / Page Up step through a lesson…", ticked by default', async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Lessons' })).toBeVisible()
      await expect(lessonKeysBox()).toBeChecked()
    })
    await test.step('J2 untick, present: Page Down scrolls, N still steps', async () => {
      await lessonKeysBox().uncheck()
      await page.getByRole('button', { name: 'Close settings' }).click()
      await stepButton(1).click()
      await page.getByRole('button', { name: 'Present ▶' }).click()
      await displayPage()
      await focusOutside()
      const pane = page.locator('.reading-pane__scroll')
      await page.keyboard.press('Home')
      await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(0)
      await page.keyboard.press('PageDown')
      await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
      await stripStep(1, 8)
      await page.keyboard.press('n')
      await stripStep(2, 8)
      await page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' }).click()
      await expect.poll(() => app.windows().length).toBe(1)
    })
    await test.step('J3 tick again', async () => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click()
      await lessonKeysBox().check()
      await expect(lessonKeysBox()).toBeChecked()
      await page.getByRole('button', { name: 'Close settings' }).click()
      await expect.poll(async () => (await studyPrefs()).lessonKeys).toBe(true)
    })
  })
})

test.describe('K. Help', () => {
  test('K1-K2', async () => {
    const help = page.getByRole('dialog', { name: 'Help' })
    await test.step('K1 Help has "Lessons and the Recent list" and N / P in the keyboard list', async () => {
      await page.getByRole('button', { name: '? Help' }).click()
      await expect(help.getByRole('heading', { name: 'Lessons and the Recent list' })).toBeVisible()
      await expect(help.locator('li', { hasText: '= next / previous lesson step' })).toContainText('N / P')
    })
    await test.step('K2 no "Import list" or Imported tab in Help', async () => {
      const text = await help.innerText()
      expect(text).not.toContain('Import list')
      expect(text).not.toContain('Imported')
      await page.getByRole('button', { name: 'Close help' }).click()
    })
  })
})
