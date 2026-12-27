import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/*
 * Pop-out windows, driving the real app built by `npm run e2e`, with a fresh user-data folder.
 * Needs resources/bible.db with the commentary (npm run import-commentaries).
 */

const ROOT = resolve(__dirname, '..')

let app: ElectronApplication
let page: Page
let work: string

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

async function popOut(title: string): Promise<Page> {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: `Pop out ${title}` }).click()
  const win = await opened
  await expect(win).toHaveTitle(`${title} — Bible Display`)
  return win
}

const verseBox = () => page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')

/** A section's own window, found by its title (the hidden display window, if any, is never matched). */
async function windowTitled(title: string): Promise<Page | undefined> {
  for (const w of app.windows()) if ((await w.title()) === `${title} — Bible Display`) return w
  return undefined
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('Commentary in its own window follows the verse clicked in the study window', async () => {
  const win = await popOut('Commentary')
  await expect(page.locator('section[aria-label="Commentary"]')).toContainText('In its own window')
  await verseBox().fill('jn 3')
  await verseBox().press('Enter')
  await page.locator('.reading [data-number="43.3.16"]').click()
  await expect(win.getByRole('heading', { name: 'Commentary · John 3:16' })).toBeVisible()
  await expect(win.locator('section[aria-label="Commentary"]')).toContainText('Moses')
})

test('the study window’s stylesheets apply in a pop-out', async () => {
  const win = (await windowTitled('Commentary'))!
  const background = (p: Page, selector: string) =>
    p.locator(selector).first().evaluate(el => getComputedStyle(el).backgroundColor)
  const popout = await background(win, '.popout')
  expect(popout).not.toBe('rgba(0, 0, 0, 0)')
  expect(popout).not.toBe('transparent')
  expect(popout).toBe(await background(page, '.control'))
  expect(await win.locator('.popout').evaluate(el => getComputedStyle(el).paddingLeft)).toBe('10px')
})

test('the My Work menu opens and closes in its own window', async () => {
  await verseBox().fill('jn 3:16')
  await verseBox().press('Enter')
  await page.locator('.reading-pane__bar').getByRole('button', { name: 'Add to lesson' }).click()
  const win = await popOut('My Work')
  // The step's own button takes the right-click, as in the study window.
  const first = win.locator('section[aria-label="My Work"] li[role="option"] button').first()
  await expect(first).toBeVisible()
  await first.click({ button: 'right' })
  await expect(win.getByRole('menu')).toBeVisible()
  await win.locator('section[aria-label="My Work"]').click({ position: { x: 5, y: 5 } })
  await expect(win.getByRole('menu')).toHaveCount(0)
})

test('Page Down in a pop-out scrolls the reading pane', async () => {
  const win = (await windowTitled('Commentary'))!
  const top = () => page.locator('.reading-pane__scroll').evaluate(el => el.scrollTop)
  const before = await top()
  await win.locator('body').press('PageDown')
  await expect.poll(top).toBeGreaterThan(before)
})

test('a navigation the study window cancels leaves its pop-outs open', async () => {
  const win = (await windowTitled('Commentary'))!
  const home = page.url()
  await page.evaluate(() => {
    location.href = 'file:///C:/'
  })
  await page.waitForTimeout(500)
  expect(win.isClosed()).toBe(false)
  expect(await windowTitled('Commentary')).toBe(win)
  expect(page.url()).toBe(home)
  // (Playwright's locators would wait for the cancelled navigation to finish, so the page is read directly.)
  expect(await page.evaluate(() => document.querySelector('section[aria-label="Commentary"]')?.textContent)).toContain(
    'In its own window',
  )
})

test('reloading the study window closes its pop-outs and opens them again', async () => {
  const old = (await windowTitled('Commentary'))!
  await page.reload()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await expect.poll(() => old.isClosed()).toBe(true)
  await expect.poll(async () => (await windowTitled('Commentary')) !== undefined).toBe(true)
  await expect(page.locator('section[aria-label="Commentary"]')).toContainText('In its own window')
})

test('pop-outs come back where they were after a restart, and Bring back returns them', async () => {
  const commentary = (await windowTitled('Commentary'))!
  await commentary.evaluate(() => window.moveTo(140, 160))
  await page.waitForTimeout(800)
  await app.close()
  await launch()
  await expect.poll(async () => (await windowTitled('Commentary')) !== undefined).toBe(true)
  await expect.poll(async () => (await windowTitled('My Work')) !== undefined).toBe(true)
  const again = (await windowTitled('Commentary'))!
  expect(await again.evaluate(() => [window.screenX, window.screenY])).toEqual([140, 160])
  await expect(page.locator('section[aria-label="Commentary"]')).toContainText('In its own window')
  await page.locator('section[aria-label="Commentary"]').getByRole('button', { name: 'Bring back' }).click()
  await expect.poll(async () => (await windowTitled('Commentary')) === undefined).toBe(true)
  await expect(page.locator('section[aria-label="Commentary"] .section__body')).toBeVisible()
})
