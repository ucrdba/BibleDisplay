import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Shift+Esc, back to the verse box to add to it, driving the real app built by `npm run e2e`. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const box = () => page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
const passages = () => page.getByRole('list', { name: 'Selected passages' }).getByRole('listitem')
const display = async () => {
  await expect.poll(() => app.windows().some(w => w.url().includes('#/display'))).toBe(true)
  return app.windows().find(w => w.url().includes('#/display'))!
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

test('Shift+Esc goes back to the verse box to add a verse, while the class goes on seeing the first', async () => {
  await box().fill('jn 3:16')
  await box().press('Enter')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const shown = await display()
  await expect(shown.locator('body')).toContainText('For God so loved')
  await page.locator('.reading-pane__scroll').click({ position: { x: 5, y: 5 } })
  await expect(box()).not.toBeFocused()
  await page.keyboard.press('Shift+Escape')
  await expect(box()).toBeFocused()
  await expect(box()).toHaveValue('jn 3:16')
  await expect(shown.locator('body')).toContainText('For God so loved')
  await page.keyboard.type(', ps 23:1')
  await expect(box()).toHaveValue('jn 3:16, ps 23:1')
  await page.keyboard.press('Enter')
  await expect(passages()).toHaveCount(2)
  await expect(shown.locator('body')).toContainText('The LORD is my shepherd')
  await expect(shown.locator('body')).toContainText('For God so loved')
})

test('it works from the Topics and Dictionary boxes, a note and a lesson title, and keeps what was typed', async () => {
  const section = (name: string) => page.locator(`section[aria-label="${name}"]`)
  const open = async (name: string) => {
    const head = section(name).locator('.section__head button').first()
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  }
  const back = async () => {
    await page.keyboard.press('Shift+Escape')
    await expect(box()).toBeFocused()
    await expect(passages()).toHaveCount(2)
  }
  for (const [name, label] of [['Topics', 'Look up a subject'], ['Dictionary', 'Look up a name or word']]) {
    await open(name)
    const lookUp = section(name).getByRole('combobox', { name: label })
    await lookUp.fill('faith')
    await back()
    await expect(lookUp).toHaveValue('faith')
    // Esc alone still only empties it.
    await lookUp.press('Escape')
    await expect(lookUp).toHaveValue('')
    await expect(passages()).toHaveCount(2)
  }
  await open('Notes')
  await section('Notes').getByRole('button', { name: 'Add note', exact: true }).click()
  await page.keyboard.type('Kept as typed')
  await back()
  await expect(section('Notes').getByText('Kept as typed')).toBeVisible()
  await open('My Work')
  await section('My Work').getByRole('tab', { name: 'Lesson' }).click()
  await page.getByRole('button', { name: 'Add to lesson', exact: true }).click()
  await section('My Work').getByText('Untitled lesson').dblclick()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('Grace')
  await back()
  await expect(section('My Work').getByText('Grace')).toBeVisible()
})

test('it works from a section in its own window too', async () => {
  await page.locator('.reading-pane__scroll').click({ position: { x: 5, y: 5 } })
  const opened = app.waitForEvent('window')
  await page.locator('section[aria-label="Search"] .section__popout').click()
  const own = await opened
  await own.getByLabel('Search text').fill('still waters')
  await own.getByLabel('Search text').press('Shift+Escape')
  await expect.poll(() => page.evaluate(() => document.activeElement?.className)).toContain('ref-input__input')
  await expect(own.getByLabel('Search text')).toHaveValue('still waters')
  await expect(passages()).toHaveCount(2)
})
