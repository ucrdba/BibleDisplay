import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { stubDialogs, workButtons } from './support/standIns'

/* Saving, opening and clearing Recent from its right-click menu, in the real app with a fresh user-data folder. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string

const recent = () => page.locator('.list--recent')
const rows = () => recent().getByRole('option')
const item = (name: string) => page.getByRole('menuitem', { name, exact: true })
/** The empty space below the lines. */
const rightClickSpace = async () => {
  await recent().scrollIntoViewIfNeeded()
  const box = (await recent().boundingBox())!
  await recent().click({ button: 'right', position: { x: box.width / 2, y: box.height - 6 } })
}
async function show(text: string) {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill(text)
  await page.keyboard.press('Enter')
  await expect(rows().first()).toHaveText(text)
}

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await page.locator('section[aria-label="My Work"]').getByRole('button', { name: /^\W*My Work$/ }).click()
  await page.getByRole('tab', { name: 'Recent' }).click()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('saves the list, clears it, and opens it again in the same order', async () => {
  const path = join(work, 'Love.txt')
  await show('jn 3:16')
  await show('rom 5:8')
  await stubDialogs(app, { save: path, open: path })
  await rightClickSpace()
  await expect(item('Clear list')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('menu.png') })
  await item('Save list…').click()
  await expect(recent()).toContainText('Saved: Love.txt')
  expect(readFileSync(path, 'utf8')).toBe('rom 5:8\r\njn 3:16\r\n')

  await rightClickSpace()
  await item('Clear list').click()
  await recent().getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(rows()).toHaveCount(0)

  await rightClickSpace()
  await expect(item('Save list…')).toBeDisabled()
  await item('Open list…').click()
  await expect(rows()).toHaveText(['rom 5:8', 'jn 3:16'])
})

test('the arrow beside Clear list opens and closes the same menu', async () => {
  await workButtons(page, 'One button with a drop-down menu')
  const arrow = recent().getByRole('button', { name: 'Save, open or clear the list' })
  await arrow.click()
  await expect(item('Clear list')).toBeFocused()
  await expect(item('Clear list')).toBeInViewport({ ratio: 1 })
  // Under the button, not over it.
  const [button, menu] = [(await arrow.boundingBox())!, (await page.getByRole('menu').boundingBox())!]
  expect(Math.abs(menu.y - button.y - button.height)).toBeLessThanOrEqual(2)
  await page.screenshot({ path: test.info().outputPath('arrow.png') })
  await arrow.click()
  await expect(item('Clear list')).toHaveCount(0)
})

test('asks before another list takes its place', async () => {
  const path = join(work, 'Psalms.txt')
  writeFileSync(path, 'ps 1\nps 23\nps 100\n')
  await stubDialogs(app, { open: path })
  await rightClickSpace()
  await item('Open list…').click()
  await expect(recent()).toContainText('Replace the 2 recent entries with the 3 in Psalms.txt?')
  await page.screenshot({ path: test.info().outputPath('ask.png') })
  await expect(rows()).toHaveCount(2)
  await recent().getByRole('button', { name: 'Replace', exact: true }).click()
  await expect(rows()).toHaveText(['ps 1', 'ps 23', 'ps 100'])
  await rows().nth(1).getByRole('button').click({ button: 'right' })
  await item('Delete').click()
  await expect(rows()).toHaveText(['ps 1', 'ps 100'])
})
