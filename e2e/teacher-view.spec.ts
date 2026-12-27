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
