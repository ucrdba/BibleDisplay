import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The Bible dictionary, driving the real app built by `npm run e2e`, with the real articles. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const section = () => page.locator('section[aria-label="Dictionary"]')
const go = async (reference: string) => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill(reference)
  await page.keyboard.press('Enter')
}
/** The middle of a word in the reading pane. */
const place = (key: string, word: string) =>
  page.locator(`.reading [data-verse-key="${key}"]`).evaluate((el, word) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.textContent!.indexOf(word)
      if (at < 0) continue
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + word.length)
      const b = r.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    throw new Error(`No "${word}"`)
  }, word)
const press = async (key: string, word: string, button: 'left' | 'right' = 'left') => {
  await expect(page.locator(`.reading [data-verse-key="${key}"]`)).toBeInViewport()
  const { x, y } = await place(key, word)
  await page.mouse.click(x, y, { button })
}

test.describe.configure({ mode: 'serial', timeout: 20_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('right-click opens the folded section on the article, in view', async () => {
  await go('jn 3:1')
  await press('43.3.1', 'Nicodemus', 'right')
  await page.getByRole('menuitem', { name: 'Look up “Nicodemus”' }).click()
  await expect(section().locator('h4')).toHaveText('Nicodemus')
  await expect(section()).toContainText('Meaning (Hitchcock): victory of the people')
  // All of it: room to read, and whose article it is.
  await expect(section().getByText("Easton's Bible Dictionary · public domain")).toBeInViewport({ ratio: 1 })
  const height = (selector: string) => page.locator(selector).evaluate(el => el.clientHeight)
  expect(await height('.dictionary__article')).toBeGreaterThan(140)
  // Opening it does not squeeze the commentary above it.
  expect(await height('.commentary__notes')).toBeGreaterThan(75)
  await page.screenshot({ path: test.info().outputPath('article.png') })
})

test('a click follows along, and a word without an article changes nothing', async () => {
  await press('43.3.1', 'Pharisees')
  await expect(section().locator('h4')).toHaveText('Pharisees')
  await press('43.3.1', 'named')
  await expect(page.locator('section[aria-label="Strong\'s"]')).toContainText('"named"')
  await expect(section().locator('h4')).toHaveText('Pharisees')
  await section().getByRole('button', { name: '‹ Back' }).click()
  await expect(section().locator('h4')).toHaveText('Nicodemus')
})

test('Smith’s, the box, and the city of On', async () => {
  await section().getByRole('button', { name: "Smith's" }).click()
  await expect(section()).toContainText('a teacher of Israel')
  await section().getByRole('combobox').fill('mary')
  await section().getByRole('option', { name: 'Mary', exact: true }).click()
  await expect(section()).toContainText('Mary Magdalene')
  await go('gen 41:45')
  await press('1.41.45', 'On.', 'right')
  await expect(page.getByRole('menuitem', { name: 'Look up “On”' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('its own window, a reference, copying, and no trace on the display', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Dictionary' }).click()
  const win = await opened
  await win.getByRole('combobox').fill('ephah')
  await win.keyboard.press('Enter')
  await expect(win.locator('h4')).toHaveText('Ephah')
  await win.getByRole('button', { name: "Easton's" }).click()
  await expect(win.getByText('a grain measure')).toBeVisible()
  await win.screenshot({ path: test.info().outputPath('own-window.png') })
  const copied = await win.locator('.dictionary').evaluate(el => {
    getSelection()!.selectAllChildren(el)
    return getSelection()!.toString()
  })
  expect(copied).toContain('a grain measure')
  expect(copied).not.toContain('Back')
  await win.locator('.dictionary__link', { hasText: 'Gen. 25:4' }).first().click()
  await expect(page.locator('h2.reading-pane__title')).toHaveText('Genesis 25')
  const shown = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await shown
  await expect(display.locator('body')).toContainText('Midian')
  await expect(display.locator('body')).not.toContainText('grain measure')
  await expect(display.locator('body')).not.toContainText('Hitchcock')
})
