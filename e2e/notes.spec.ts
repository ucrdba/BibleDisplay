import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Notes on verses, driving the real app built by `npm run e2e`, with a fresh user-data folder. */

const ROOT = resolve(__dirname, '..')
const SECRET = 'My private thought, see Romans 5:8'
let app: ElectronApplication
let page: Page
let work: string

async function start() {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3:16')
  await page.keyboard.press('Enter')
  await expect(page.locator('.reading [data-number="43.3.16"]')).toBeVisible()
}
const notes = (p: Page = page) => p.locator(p === page ? 'section[aria-label="Notes"]' : '.popout')
const verse16 = () => page.locator('.reading [data-verse-key="43.3.16"]')
const mark = () => page.locator('.reading__note')
/** Answers the next save and open dialogs with this file. */
const answer = (path: string) =>
  app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath })) as typeof dialog.showSaveDialog
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [filePath] })) as typeof dialog.showOpenDialog
  }, path)

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await start()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a note typed just before the app closes is there next time', async () => {
  await verse16().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add note…' }).click()
  await expect(notes().locator('textarea')).toBeFocused()
  await page.keyboard.type(SECRET)
  const closed = app.waitForEvent('close')
  await app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) w.close()
  })
  await closed
  await start()
  await mark().click()
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
  // Seen at once: the section is at the bottom of a full column.
  await expect(notes().locator('.notes__text')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('note.png') })
})

test('the app made a copy when it started', () => {
  const dir = join(work, 'user-data', 'Notes copies')
  const files = readdirSync(dir)
  expect(files).toHaveLength(1)
  expect(readFileSync(join(dir, files[0]), 'utf8')).toContain(`John 3:16\n> ${SECRET}`)
})

test('n, p, b and the page keys stay in the note', async () => {
  await notes().locator('.notes__text').click()
  await page.keyboard.type(' npb')
  await page.keyboard.press('PageUp')
  await expect(notes().locator('textarea')).toHaveValue(`${SECRET} npb`)
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace')
  await notes().locator('textarea').fill(SECRET)
  await page.keyboard.press('Escape')
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
})

test('no trace on the display, in the preview, in copied verses or in saved text', async () => {
  await expect(mark()).toHaveCount(1)
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await opened
  await expect(display.getByText('For God so loved the world').first()).toBeVisible()
  const preview = page.locator('section[aria-label="Display"]')
  for (const shown of [display.locator('body'), preview]) {
    await expect(shown).not.toContainText('private thought')
    await expect(shown.locator('.reading__note')).toHaveCount(0)
  }
  const file = join(work, 'verses.txt')
  await answer(file)
  await verse16().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Save verse text…' }).click()
  await expect.poll(() => { try { return readFileSync(file, 'utf8') } catch { return '' } }).toContain('For God so loved')
  expect(readFileSync(file, 'utf8')).not.toMatch(/private thought|✎/)
  const chosen = await page.locator('.reading').evaluate(el => {
    getSelection()!.selectAllChildren(el)
    return getSelection()!.toString()
  })
  expect(chosen).toContain('For God so loved')
  expect(chosen).not.toContain('✎')
  await page.evaluate(() => getSelection()!.removeAllRanges())
})

test('save, delete, and bring back from the file', async () => {
  const file = join(work, 'backup.txt')
  await answer(file)
  await notes().getByRole('button', { name: 'All notes' }).click()
  await notes().getByRole('button', { name: 'Save all notes…' }).click()
  await expect(notes()).toContainText('Saved backup.txt.')
  await notes().getByRole('button', { name: 'Delete' }).click()
  await expect(notes()).toContainText('No notes yet.')
  await expect(mark()).toHaveCount(0)
  await notes().getByRole('button', { name: 'Bring in notes…' }).click()
  await expect(notes()).toContainText('Added 1 note.')
  await expect(notes().getByRole('button', { name: 'Undo' })).toHaveCount(0)
  await expect(notes().locator('.notes__text')).toHaveText(SECRET)
  await notes().getByRole('button', { name: 'Bring in notes…' }).click()
  await expect(notes()).toContainText('Added 0 notes. 1 was already here.')
})

test('works in its own window, and a reference opens', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Pop out Notes' }).click()
  const win = await opened
  await notes(win).locator('.notes__ref').click()
  await expect(page.locator('h2.reading-pane__title')).toHaveText('Romans 5')
  await notes(win).locator('.notes__text').click({ position: { x: 6, y: 6 } })
  await win.locator('textarea').fill('Changed in its own window')
  await win.screenshot({ path: test.info().outputPath('own-window.png') })
  await win.close()
  await expect(notes()).toContainText('Changed in its own window')
})
