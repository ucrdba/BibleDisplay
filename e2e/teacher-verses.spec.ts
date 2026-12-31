import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fingerprintSync } from '../src/main/audio/fingerprint'
import type { ControlApi } from '../src/shared/api'
import type { KeptLesson } from '../src/shared/lesson'
import { OWN_VERSE_FILE } from '../src/shared/verseStarts'
import { stubDialogs } from './support/standIns'

/*
 * Working with the verses the class sees from the teacher view, driving the real app built by `npm run e2e`, with the real
 * display window and one silent "John 03.mp3" in which verse n starts at n - 0.5 s.
 */

const ROOT = resolve(__dirname, '..')
const LESSON: KeptLesson = {
  lesson: {
    title: 'Born again',
    opening: '',
    steps: [
      { kind: 'passage', text: 'jn 3:14-18', note: 'Ask what the serpent was.' },
      { kind: 'passage', text: 'rom 8:28', note: 'Close with prayer.' },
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
const teacher = () => page.getByRole('region', { name: 'Teacher view' })
const part = (name: string) => teacher().getByRole('region', { name, exact: true })
const verse = (key: string) => teacher().locator(`.teacher__picture [data-verse-key="${key}"]`)
const bar = () => teacher().getByRole('group', { name: 'Audio' })
const item = (name: string) => page.getByRole('menuitem', { name })
const picture = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) })
/** Where some characters of a verse are on the screen. */
const place = (key: string, word: string) =>
  verse(key).evaluate((el, word) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent!.indexOf(word)
      if (at < 0) continue
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + word.length)
      const b = r.getBoundingClientRect()
      return { left: b.left, right: b.right, y: b.top + b.height / 2 }
    }
    throw new Error(`No ${word}`)
  }, word)
const drag = async (key: string, word: string) => {
  const at = await place(key, word)
  await page.mouse.move(at.left + 0.5, at.y)
  await page.mouse.down()
  await page.mouse.move((at.left + at.right) / 2, at.y)
  await page.mouse.move(at.right - 0.5, at.y)
  await page.mouse.up()
}

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  const own = join(work, 'recordings')
  mkdirSync(own)
  const file = join(own, 'John 03.mp3')
  copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), file)
  writeFileSync(
    join(own, OWN_VERSE_FILE),
    JSON.stringify({ version: 2, files: { 'John 03.mp3': { size: statSync(file).size, fingerprint: fingerprintSync(file), verses: Array.from({ length: 36 }, (_, i) => i + 0.5) } } }),
  )
  await launch()
  await page.evaluate(kept => (window as unknown as { bible: { control: ControlApi } }).bible.control.setLesson(kept), LESSON)
  await stubDialogs(app, { open: own })
  await page.getByRole('group', { name: 'Audio' }).getByRole('button', { name: 'Set up audio…' }).click()
  await page.getByRole('region', { name: 'My recordings' }).getByRole('button', { name: 'Choose…' }).click()
  await page.getByRole('button', { name: 'Close audio settings' }).click()
  await page.waitForTimeout(300)
  await app.close()
  await launch()
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.unmaximize()
    win.setContentSize(1366, 700)
  })
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  display = await opened
  await page.bringToFront()
  await page.getByRole('button', { name: 'Teacher view' }).click()
  await page.keyboard.press('n')
  await expect(display.locator('body')).toContainText('For God so loved')
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('words dragged over are underlined and colored on the display at once', async () => {
  await expect(bar()).toBeInViewport({ ratio: 1 })
  await expect(teacher().getByRole('button', { name: 'Back to study window' })).toBeInViewport({ ratio: 1 })
  await drag('43.3.16', 'loved')
  const toolbar = page.getByRole('toolbar', { name: 'Highlight selected words' })
  await expect(toolbar).toBeInViewport({ ratio: 1 })
  await picture('toolbar')
  await toolbar.getByRole('button', { name: 'Underline' }).click()
  await expect(display.locator('[data-verse-key="43.3.16"] .word-underline')).toHaveText('loved')
  // Still chosen, so a color can follow.
  await expect(toolbar.getByRole('button', { name: 'Underline' })).toHaveAttribute('aria-pressed', 'true')
  await toolbar.getByRole('button', { name: /^Highlight #/ }).first().click()
  await expect(toolbar).toHaveCount(0)
  await expect(display.locator('[data-verse-key="43.3.16"] .word-underline')).toHaveAttribute('style', /color/)
  await drag('43.3.16', 'world')
  await expect(toolbar).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(toolbar).toHaveCount(0)
  await expect(teacher()).toBeVisible()
})

test('a clicked word shows its entry to the teacher only', async () => {
  const at = await place('43.3.16', 'loved')
  await page.mouse.click((at.left + at.right) / 2, at.y)
  await expect(part("Strong's")).toContainText('G25')
  await expect(part("Strong's").getByRole('button', { name: 'Show my note' })).toBeInViewport({ ratio: 1 })
  await expect(part('My note')).toHaveCount(0)
  await expect(display.locator('.strongs-band')).toHaveCount(0)
  await picture('strongs')
  await part("Strong's").getByRole('button', { name: 'Show my note' }).click()
  await expect(part('My note')).toContainText('serpent')
})

test('plays from a verse, also when another chapter is open, and the class sees no change', async () => {
  await verse('43.3.15').click({ button: 'right' })
  await expect(item('Play from verse 15')).toBeInViewport({ ratio: 1 })
  await picture('menu')
  await item('Play from verse 15').click()
  await expect(bar()).toContainText(/John 3:1[5-7]/)
  await bar().getByRole('button', { name: 'Pause' }).click()
  await bar().getByRole('button', { name: /^Volume/ }).click()
  await expect(page.getByRole('slider', { name: 'Volume' })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(teacher()).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.reading-pane').getByTitle('Next chapter').click()
  await expect(page.getByRole('group', { name: 'Audio' })).toContainText('John 4')
  await page.keyboard.press('t')
  await verse('43.3.17').click({ button: 'right' })
  await item('Play from verse 17').click()
  await expect(bar()).toContainText(/John 3:1[7-9]/)
  await bar().getByRole('button', { name: 'Pause' }).click()
  await expect(display.locator('.verse-heading')).toHaveText('John 3:14-18')
  // The slider lets go of the keys.
  await bar().getByRole('slider', { name: 'Position in the chapter' }).click()
  await page.keyboard.press('n')
  await expect(display.locator('body')).toContainText('all things work together')
  await page.keyboard.press('p')
  await expect(display.locator('body')).toContainText('For God so loved')
})

test('copies and remembers verses here, and opens notes in the study window', async () => {
  await verse('43.3.16').click({ button: 'right' })
  await item('Copy verses').click()
  await expect(teacher().getByRole('status')).toHaveText('Copied')
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain('For God so loved')
  await verse('43.3.16').click({ button: 'right' })
  await item('Add note…').click()
  await expect(teacher()).toHaveCount(0)
  await expect(page.locator('section[aria-label="Notes"] textarea')).toBeFocused()
  await expect(display.locator('.verse-heading')).toHaveText('John 3:14-18')
})
