import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* Memory verses, driving the real app built by `npm run e2e`, with the real Bible and the real display window. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await standIns.stubOpenPath(app)
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const lists = () => page.locator('section[aria-label="My Work"]')
const memory = () => page.locator('.memory')
const practice = () => page.getByRole('dialog', { name: 'Practice' })
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const JOHN = 'For God so loved the world'

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('verses are added by the button and by right-click', async () => {
  const head = lists().getByRole('button', { name: /^\W*My Work$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await lists().getByRole('tab', { name: 'Memory' }).click()
  await picture(page, 'empty')
  await show('jn 3:16; ps 23')
  await button('Add these verses').click()
  await expect(memory()).toContainText('Psalms 23:1-6')
  await page.locator('.reading [data-verse-key="43.3.17"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add to memory verses' }).click()
  await expect(memory().locator('.memory-verse')).toHaveCount(3)
  await picture(page, 'list')
  await expect(button('Practice due verses')).toBeInViewport({ ratio: 1 })
  await expect(memory().locator('.memory-verse').first()).toBeInViewport({ ratio: 1 })
})

test('practicing alone hides words without moving the text, and the answer is kept over a restart', async () => {
  await button('Practice John 3:16').click()
  const text = practice().locator('.practice__text')
  await expect(text).toContainText(JOHN)
  const places = () => text.locator('span').evaluateAll(all => all.map(e => JSON.stringify(e.getBoundingClientRect())))
  const before = await places()
  await picture(page, 'alone-0')
  for (let i = 0; i < 2; i++) await button('Hide more').click()
  await picture(page, 'alone-2')
  expect(await places()).toEqual(before)
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(practice().getByRole('status')).toHaveText('Step 5 of 5')
  await expect(text.locator('.is-hidden')).toHaveCount(before.length)
  await practice().getByRole('button', { name: 'I knew it' }).click()
  await expect(practice()).toHaveCount(0)
  await expect(memory().locator('.memory-verse', { hasText: 'John 3:16' })).toContainText('tomorrow')
  await app.close()
  await launch()
  await lists().getByRole('tab', { name: 'Memory' }).click()
  await expect(memory().locator('.memory-verse', { hasText: 'John 3:16' })).toContainText('tomorrow')
})

test('the class sees blanks, the lines stay still, and Finish puts back what was there', async () => {
  await show('jn 11:35')
  const opened = app.waitForEvent('window')
  await button('Present ▶').click()
  const display = await opened
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await button('Practice Psalms 23:1-6').click()
  await button('Practice with the class').click()
  const verses = display.locator('.verse-view')
  await expect(verses).toContainText('The LORD is my shepherd')
  await expect(verses).not.toContainText('Jesus wept.')
  await expect(display.locator('.verse-heading')).toHaveText('Psalms 23:1-6')
  const places = () => display.locator('.verse-text').evaluateAll(all => all.flatMap(e => [...e.querySelectorAll('span span')].map(w => JSON.stringify(w.getBoundingClientRect()))))
  const before = await places()
  expect(before.length).toBeGreaterThan(100)
  const blanks = display.locator('.verse-blank')
  for (const key of ['ArrowRight', 'PageDown']) await page.keyboard.press(key)
  await expect(practice().getByRole('status')).toHaveText('Step 2 of 5')
  await expect(blanks).toHaveCount(await practice().locator('.is-marked').count())
  expect(await blanks.first().evaluate(e => getComputedStyle(e).color)).toBe('rgba(0, 0, 0, 0)')
  expect(await places()).toEqual(before)
  await picture(page, 'class-mine')
  await picture(display, 'class-display')
  await page.keyboard.press('PageUp')
  await expect(practice().getByRole('status')).toHaveText('Step 1 of 5')
  await button('Finish').click()
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await expect(display.locator('.verse-blank')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(practice()).toHaveCount(0)
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await button('Stop').click()
})

test('cards are saved as Word and PDF', async () => {
  await button('Print cards…').click()
  const dialog = page.getByRole('dialog', { name: 'Print cards' })
  await picture(page, 'print')
  for (const [label, ext] of [['Word (.docx)', 'docx'], ['PDF', 'pdf']]) {
    const path = join(work, `cards.${ext}`)
    await standIns.stubDialogs(app, { save: path })
    await dialog.getByLabel(label).check()
    await dialog.getByRole('button', { name: 'Save…' }).click()
    await expect(dialog.getByRole('status')).toHaveText(`Saved: cards.${ext}`)
    expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe(`Memory verses.${ext}`)
  }
  const word = strFromU8(unzipSync(new Uint8Array(readFileSync(join(work, 'cards.docx'))))['word/document.xml'])
  for (const text of [JOHN, 'John 3:16', 'John 3:17', 'Psalms 23:1-6']) expect(word).toContain(text)
  expect(readFileSync(join(work, 'cards.pdf')).subarray(0, 5).toString()).toBe('%PDF-')
  await page.keyboard.press('Escape')
  await button('Dark').click()
  await button('Practice Psalms 23:1-6').click()
  await expect(practice()).toContainText('The LORD is my shepherd')
  await page.keyboard.press('ArrowRight')
  await expect(practice().getByRole('status')).toHaveText('Step 1 of 5')
  await picture(page, 'dark')
})
