import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { workButtons } from './support/standIns'

/* The size of each section's text, driving the real app built by `npm run e2e`. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const body = (name: string, win = page) => win.locator(`section[aria-label="${name}"] .section__body`)
const zoom = (name: string, win = page) => body(name, win).evaluate(el => Math.round(el.currentCSSZoom * 100) / 100)
const head = (name: string) => page.locator(`section[aria-label="${name}"] .section__head button`).first()
const turn = async (name: string, notches: number, win = page) => {
  await body(name, win).hover({ position: { x: 40, y: 40 } })
  await win.keyboard.down('Control')
  for (let i = 0; i < Math.abs(notches); i++) await win.mouse.wheel(0, notches > 0 ? -100 : 100)
  await win.keyboard.up('Control')
}
const verses = async (text: string) => {
  const box = page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
  await box.fill(text)
  await box.press('Enter')
}

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('Ctrl + wheel enlarges one section, keeps its place, and nothing spills out of it', async () => {
  await verses('jn 3:16')
  const notes = page.locator('.commentary__notes')
  await expect(notes).toContainText('God')
  await head('Commentary').scrollIntoViewIfNeeded()
  const part = () => notes.evaluate(el => el.scrollTop / el.scrollHeight)
  await notes.evaluate(el => (el.scrollTop = el.scrollHeight / 2))
  const before = await part()
  const letters = () => notes.evaluate(el => {
    const r = document.createRange()
    r.selectNodeContents(el.querySelector('p') ?? el)
    return r.getClientRects()[0].height
  })
  const height = await letters()
  await turn('Commentary', 5)
  await expect.poll(() => zoom('Commentary')).toBe(1.5)
  expect((await letters()) / height).toBeGreaterThan(1.4)
  expect(Math.abs((await part()) - before)).toBeLessThan(0.03)
  expect(await zoom("Strong's")).toBe(1)
  const [inner, outer] = await Promise.all([body('Commentary').boundingBox(), page.locator('section[aria-label="Commentary"]').boundingBox()])
  expect(inner!.width).toBeLessThanOrEqual(outer!.width + 1)
  expect(inner!.y + inner!.height).toBeLessThanOrEqual(outer!.y + outer!.height + 1)
  // The window itself is not zoomed.
  expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1)
  // The buttons above it leave room to read.
  expect((await notes.boundingBox())!.height).toBeGreaterThan(100)
  await page.screenshot({ path: test.info().outputPath('commentary.png') })
})

test('every section fits its column at the largest size', async () => {
  for (const name of ['Browse', 'Search', 'My Work', 'Maps', 'Harmony', "Strong's", 'Cross-references', 'Notes', 'Dictionary', 'Topics']) {
    if ((await body(name).count()) === 0) await head(name).click()
    await head(name).click({ button: 'right' })
    const larger = page.getByRole('menuitem', { name: 'Larger text' })
    while (await larger.isEnabled()) await larger.click()
    await page.keyboard.press('Escape')
    expect(await zoom(name)).toBe(2)
    expect.soft(await body(name).evaluate(el => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(1)
    await body(name).scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath(`${name.replace(/\W/g, '')}.png`) })
  }
})

test('a menu inside an enlarged section opens at the mouse', async () => {
  await verses('rom 8:28')
  // Recent, in My Work.
  await page.getByRole('tab', { name: 'Recent' }).click()
  const row = page.locator('section[aria-label="My Work"] .selectable button').first()
  await row.scrollIntoViewIfNeeded()
  const at = (await row.boundingBox())!
  await row.click({ button: 'right', position: { x: 30, y: 10 } })
  const menu = (await page.locator('.context-menu').boundingBox())!
  expect(Math.abs(menu.x - at.x - 30)).toBeLessThanOrEqual(2)
  // Up from the mouse only as far as it takes to show all of the menu.
  const lowest = (await page.evaluate(() => window.innerHeight)) - menu.height
  expect(menu.y).toBeLessThanOrEqual(lowest + 1)
  expect(Math.abs(menu.y - Math.min(at.y + 10, lowest))).toBeLessThanOrEqual(16)
  await page.keyboard.press('Escape')
})

test('the Lesson menu shows all of itself and leaves its button in view, enlarged or not', async () => {
  await workButtons(page, 'One button with a drop-down menu')
  await page.getByRole('tab', { name: 'Lesson', exact: true }).click()
  const arrow = page.locator('.lesson').getByRole('button', { name: 'Open, save, print, or add slides' })
  const look = async (name: string) => {
    await arrow.scrollIntoViewIfNeeded()
    await arrow.click()
    const [button, menu] = [(await arrow.boundingBox())!, (await page.getByRole('menu').boundingBox())!]
    const height = await page.evaluate(() => window.innerHeight)
    await page.screenshot({ path: test.info().outputPath(name) })
    expect(menu.y, name).toBeGreaterThanOrEqual(0)
    expect(menu.y + menu.height, name).toBeLessThanOrEqual(height)
    const apart = menu.y >= button.y + button.height - 2 || menu.y + menu.height <= button.y + 2
    expect(apart, name).toBe(true)
    await arrow.click()
    await expect(page.getByRole('menu')).toHaveCount(0)
  }
  await look('large.png')
  await body('My Work').evaluate(el => ((el as HTMLElement).style.zoom = ''))
  await look('usual.png')
  await body('My Work').evaluate(el => ((el as HTMLElement).style.zoom = '2'))
  await page.getByRole('tab', { name: 'Recent' }).click()
  await workButtons(page, 'All their buttons')
})

test('Browse still brings the open verse into view when enlarged', async () => {
  await verses('ps 119:150')
  const item = page.locator('section[aria-label="Browse"] .browse__list').last().locator('button', { hasText: /^150$/ })
  // The list moves, not the column: that is still down at My Work.
  await expect(item).toHaveClass(/is-selected/)
  await body('Browse').evaluate(el => el.scrollIntoView())
  await expect(item).toBeInViewport({ ratio: 0.9 })
})

test('Ctrl + wheel over the text changes the text', async () => {
  const size = () => page.locator('.reading').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  const before = await size()
  await page.locator('.reading-pane__scroll').hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -100)
  await page.mouse.wheel(0, -100)
  await page.keyboard.up('Control')
  await expect.poll(size).toBe(before + 4)
})

test('its own window has the same size, which can be changed there, and all is there after a restart', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Commentary' }).click()
  const win = await opened
  await expect.poll(() => zoom('Commentary', win)).toBe(1.5)
  await turn('Commentary', -2, win)
  await expect.poll(() => zoom('Commentary', win)).toBe(1.3)
  await win.screenshot({ path: test.info().outputPath('popout.png') })
  await page.getByRole('button', { name: 'Bring back' }).click()
  await expect.poll(() => zoom('Commentary')).toBe(1.3)
  await app.close()
  await launch()
  await expect.poll(() => zoom('Commentary')).toBe(1.3)
  await expect.poll(() => zoom('Maps')).toBe(2)
  await head('Maps').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Usual size' }).click()
  await expect.poll(() => zoom('Maps')).toBe(1)
})
