import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/*
 * Copy and paste, driving the real app built by `npm run e2e`, with a fresh user-data folder.
 * Needs resources/bible.db with Strong's, cross-references and the commentary. Puts back the clipboard's text afterwards.
 */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
let before: string

const clip = () => app.evaluate(({ clipboard }) => clipboard.readText())
const emptyClip = () => app.evaluate(({ clipboard }) => clipboard.writeText(''))
const section = (p: Page, name: string) => p.locator(`section[aria-label="${name}"]`)

/** Right-clicks and picks an item of the native menu, which is kept from opening (it would wait for a person). */
async function pick(p: Page, target: ReturnType<Page['locator']>, label: string): Promise<string[]> {
  await app.evaluate(({ Menu }) => {
    const g = globalThis as unknown as { menu: unknown }
    g.menu = null
    Menu.prototype.popup = function () {
      g.menu = this
    }
  })
  await target.click({ button: 'right' })
  const labels = () =>
    app.evaluate(() => ((globalThis as unknown as { menu: Electron.Menu | null }).menu?.items ?? []).map(i => i.label).filter(Boolean))
  await expect.poll(async () => (await labels()).length).toBeGreaterThan(0)
  await app.evaluate(({ BrowserWindow }, { label, title }) => {
    const win = BrowserWindow.getAllWindows().find(w => w.getTitle() === title)!
    const item = (globalThis as unknown as { menu: Electron.Menu }).menu.items.find(i => i.label === label)!
    item.click(undefined, win, win.webContents)
  }, { label, title: await p.title() })
  return labels()
}

test.describe.configure({ mode: 'serial', timeout: 12_000 })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  before = await clip()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.keyboard.press('Enter')
  await page.locator('.reading [data-number="43.3.16"]').click()
})

test.afterAll(async () => {
  await app?.evaluate(({ clipboard }, text) => clipboard.writeText(text), before ?? '')
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('Ctrl+C copies the selected verse with its reference', async () => {
  await emptyClip()
  await page.keyboard.press('Control+c')
  await expect.poll(clip).toMatch(/^John 3:16\r?\n16 For God so loved the world/)
})

test('the reading pane menu copies dragged words and whole verses', async () => {
  await emptyClip()
  const verse = page.locator('[data-verse-key="43.3.17"]')
  await verse.evaluate(el => getSelection()!.selectAllChildren(el))
  await verse.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy', exact: true }).click()
  await expect.poll(clip).toMatch(/^For God sent not his Son/)
  await verse.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy verses' }).click()
  await expect.poll(clip).toMatch(/^John 3:16/)
})

test('cross-references: drag to select, Ctrl+C, and Copy all', async () => {
  const s = section(page, 'Cross-references')
  const row = s.locator('.crossrefs__open').first()
  await expect(row).toBeVisible()
  await emptyClip()
  const box = (await row.boundingBox())!
  await page.mouse.move(box.x + 6, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('h2.reading-pane__title')).toHaveText('John 3')
  await page.keyboard.press('Control+c')
  await expect.poll(clip).not.toBe('')
  await pick(page, row, 'Copy all')
  await expect.poll(clip).toContain('Cross-references: John 3:16')
  const text = await clip()
  const first = (await row.innerText()).trim()
  expect(text).toContain(first)
  expect(text).not.toContain('Show all')
})

test("Strong's: Copy all takes the whole entry, with its linked numbers", async () => {
  await page.locator('[data-verse-key="43.3.16"]').click({ position: { x: 60, y: 10 } })
  const entry = section(page, "Strong's").locator('.strongs-entry')
  await expect(entry).toBeVisible()
  const field = entry.locator('.strongs-entry__field').first()
  await pick(page, field, 'Copy all')
  const flat = (t: string) => t.replace(/\s+/g, ' ').trim()
  const whole = flat(await field.innerText())
  await expect.poll(async () => flat(await clip())).toContain(whole)
  expect(await clip()).not.toContain('Show on display')
})

test('Word study: lists the verses with the word, by translation, opens one and copies the list', async () => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('1 cor 13:4')
  await page.keyboard.press('Enter')
  const verse = page.locator('.reading [data-verse-key="46.13.4"]')
  // On "Charity", the first word.
  await verse.click({ position: { x: 40, y: 10 } })
  const strongs = section(page, "Strong's")
  await expect(strongs).toContainText('G26')
  // Seen without scrolling the section, which is short in the column.
  const used = strongs.getByRole('button', { name: 'Used in 106 verses' })
  await expect(used).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('word-closed.png') })
  await used.click()
  await expect(strongs.locator('.word-study__item')).toHaveCount(106)
  // The section is short in the column: opening the list brings it into view.
  await expect(strongs.locator('.word-study__item').first()).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('word-study.png') })
  await strongs.getByRole('button', { name: 'charity 28' }).click()
  await expect(strongs.locator('.word-study__item b').first()).toHaveText(/charity/i)
  await emptyClip()
  await pick(page, strongs.locator('.strongs-entry__field').first(), 'Copy all')
  await expect.poll(clip).toMatch(/charity 28[\s\S]*1 Corinthians 13:4\s+Charity suffereth long/)
  expect(await clip()).not.toMatch(/Whole Bible|\+/)
  await strongs.locator('.word-study__open', { hasText: 'Jude 1:12' }).click()
  await expect(page.locator('.reading-pane__title')).toHaveText('Jude 1')
  // The study is still there for the next verse.
  await expect(strongs.locator('.word-study__open', { hasText: 'Jude 1:12' })).toBeVisible()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3:16')
  await page.keyboard.press('Enter')
})

test('Commentary in its own window copies too, keeping bold', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Commentary' }).click()
  const win = await opened
  const note = win.locator('.commentary__note').first()
  await expect(note).toBeVisible()
  await emptyClip()
  await pick(win, note, 'Copy all')
  await expect.poll(clip).toContain('Commentary · John 3:16')
  // Word takes the formatted copy.
  const html = await win.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return (await item.getType('text/html')).text()
  })
  expect(html).toContain('<h4')
  await win.close()
})

test('a text box has Cut, Copy and Paste, and Ctrl+V pastes', async () => {
  const box = page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
  await app.evaluate(({ clipboard }) => clipboard.writeText('ps 23'))
  await box.fill('')
  expect(await pick(page, box, 'Paste')).toEqual(['Cut', 'Copy', 'Paste', 'Select all'])
  await expect(box).toHaveValue('ps 23')
  await box.fill('')
  await box.press('Control+v')
  await expect(box).toHaveValue('ps 23')
})
