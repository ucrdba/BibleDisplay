import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The subject index, driving the real app built by `npm run e2e`, with the real books. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const section = () => page.locator('section[aria-label="Topics"]')
const go = async (reference: string) => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill(reference)
  await page.keyboard.press('Enter')
}
const lookUp = async (typed: string, name: string) => {
  await section().getByRole('combobox').fill(typed)
  await section().getByRole('option', { name, exact: true }).click()
  await expect(section().locator('h4')).toHaveText(name)
}

test.describe.configure({ mode: 'serial', timeout: 20_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await section().locator('.section__head button').first().click()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the subjects of a verse, and one opened at its marked point', async () => {
  await go('jn 3:16')
  await expect(section()).toContainText('Subjects for John 3:16')
  await expect(section().locator('.topics__cited li')).toHaveCount(8)
  await section().getByRole('button', { name: /^Show all \(\d+\)$/ }).click()
  await section().locator('.topics__cited li', { hasText: 'Salvation' }).filter({ hasText: "Nave's" }).getByRole('button').click()
  await expect(section().locator('h4')).toHaveText('Salvation')
  await expect(section().locator('.is-marked')).toBeInViewport()
  await expect(section().locator('.is-marked')).toContainText('3:14-17')
  await page.screenshot({ path: test.info().outputPath('verse.png') })
})

test('a subject typed in, its headings, and a point opened', async () => {
  await section().getByRole('button', { name: "Torrey's" }).click()
  await lookUp('prayer', 'Prayer')
  await expect(section()).toContainText('God hears')
  await expect(section()).not.toContainText('Bowing the knees')
  await section().locator('.topics__group', { hasText: 'IS DESCRIBED AS' }).getByRole('button', { name: /^Show \d+ points$/ }).click()
  await expect(section()).toContainText('Bowing the knees')
  const hears = section().locator('.topics__point', { hasText: 'God hears' }).first()
  await hears.getByRole('button', { name: 'Verses written out' }).click()
  await expect(hears).toContainText('O thou that hearest prayer')
  // Room to read, with the credit still in view.
  await expect(section().getByText("Torrey's New Topical Textbook · public domain")).toBeInViewport({ ratio: 1 })
  expect(await section().locator('.dictionary__article').evaluate(el => el.clientHeight)).toBeGreaterThan(120)
  await page.screenshot({ path: test.info().outputPath('subject.png') })
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await page.screenshot({ path: test.info().outputPath('dark.png') })
  await page.getByRole('button', { name: 'Light', exact: true }).click()
})

test('a whole point is added and presented, with nothing of the topic on the display', async () => {
  await go('jn 3:16')
  await section().locator('.topics__point', { hasText: 'God hears' }).first().getByRole('button', { name: 'Add all these verses to the selection' }).click()
  await expect(page.locator('.passages')).toContainText('Psalms 65:2')
  const shown = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await shown
  await expect(display.locator('body')).toContainText('O thou that hearest prayer')
  await expect(display.locator('body')).not.toContainText('God hears')
  await expect(display.locator('body')).not.toContainText('Torrey')
  await page.keyboard.press('Escape')
})

test('the largest subject opens quickly', async () => {
  await section().getByRole('button', { name: "Nave's" }).click()
  const start = Date.now()
  await lookUp('jesus, the christ', 'Jesus, the Christ')
  await expect(section().locator('.topics__point').first()).toBeVisible()
  expect(Date.now() - start).toBeLessThan(2_000)
})

test('its own window, larger text, and copying', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Topics' }).click()
  const win = await opened
  await win.getByRole('combobox').fill('forgiveness')
  await win.keyboard.press('Enter')
  await expect(win.locator('h4')).toContainText('Forgiveness')
  const copied = await win.locator('.topics').evaluate(el => {
    getSelection()!.selectAllChildren(el)
    return getSelection()!.toString()
  })
  expect(copied).toContain('Forgiveness')
  expect(copied).not.toContain('▸')
  await win.screenshot({ path: test.info().outputPath('own-window.png') })
})
