import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createWriteStream, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import PDFDocument from 'pdfkit'
import { stubDialogs } from './support/standIns'

/* Slides in a lesson, driving the real app built by `npm run e2e`, with a real PDF and real pictures. */

const ROOT = resolve(__dirname, '..')
const MAPS = join(ROOT, 'resources', 'maps')
let app: ElectronApplication
let page: Page
let display: Page
let work: string
const file = (name: string) => join(work, name)
const steps = () => page.locator('.lesson-step')
const slideWindow = () => page.locator('.slide-window')
const press = async (...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key)
}
const shoot = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })

/** Three pages: two wide, one 4:3, with a photo and a font the file does not carry. */
async function makePdf(path: string) {
  const pdf = new PDFDocument({ autoFirstPage: false })
  const out = createWriteStream(path)
  pdf.pipe(out)
  for (const [n, size] of ([[1, [960, 540]], [2, [960, 540]], [3, [720, 540]]] as [number, [number, number]][])) {
    pdf.addPage({ size, margin: 0 })
    pdf.rect(0, 0, ...size).fill('#203060').fillColor('white').font('Helvetica').fontSize(60).text(`Page ${n}`, 60, 60)
    if (n === 2) pdf.image(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!), 60, 180, { height: 300 })
  }
  pdf.end()
  await once(out, 'finish')
}

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await makePdf(file('Mercy.pdf'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${file('user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  const lists = page.locator('section[aria-label="My Work"]')
  if (!(await page.getByRole('button', { name: 'New slide…' }).isVisible())) await lists.locator('.section__head button').first().click()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a slide is written, with its picture, and long words shrink to fit', async () => {
  await page.getByRole('button', { name: 'New slide…' }).click()
  await slideWindow().getByLabel('Heading').fill('What does mercy mean?')
  await slideWindow().getByLabel('Text, one point to a line').fill('Not getting what we deserve\nGod gives it freely\nWe give it to others')
  await slideWindow().getByLabel('Show one point at a time').check()
  await slideWindow().getByLabel('Picture file').setInputFiles(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!))
  await expect(slideWindow().locator('.slide__picture img')).toBeVisible()
  await expect.poll(() => slideWindow().locator('.slide__picture img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  // The preview is beside the form, not under it.
  const [form, preview] = [(await slideWindow().locator('.slide-window__form').boundingBox())!, (await slideWindow().locator('.slide-window__preview').boundingBox())!]
  expect(preview.x).toBeGreaterThan(form.x + form.width - 1)
  await expect(slideWindow().getByRole('button', { name: 'Add', exact: true })).toBeInViewport()
  await shoot(page, 'window')
  await slideWindow().getByRole('button', { name: 'Add', exact: true }).click()
  await expect(steps()).toHaveCount(1)

  await page.getByRole('button', { name: 'New slide…' }).click()
  await slideWindow().getByLabel('Text, one point to a line').fill(Array.from({ length: 24 }, (_, i) => `${i + 1}. A long point that goes on and on about the green grass of Galilee`).join('\n'))
  const words = slideWindow().locator('.slide__words')
  expect(await words.evaluate(e => e.scrollHeight <= e.clientHeight + 1)).toBe(true)
  await expect(slideWindow().getByRole('status')).toContainText('too small to read')
  await shoot(page, 'long')
  await press('Escape')
  await slideWindow().getByRole('button', { name: 'Close', exact: true }).click()
  await expect(slideWindow()).toHaveCount(0)
  await expect(steps()).toHaveCount(1)
})

test('a PDF becomes steps in order, with its own font and photo', async () => {
  await page.getByLabel('Slide files').setInputFiles(file('Mercy.pdf'))
  await expect(steps()).toHaveCount(4)
  await expect(steps().nth(1)).toContainText('Mercy – 1')
  await expect(steps().nth(3)).toContainText('Mercy – 3')
  expect(readdirSync(join(file('user-data'), 'Lesson pictures')).length).toBe(4)
  writeFileSync(file('bad.pdf'), 'not a pdf')
  await page.getByLabel('Slide files').setInputFiles(file('bad.pdf'))
  await expect(page.locator('.lesson')).toContainText('This file could not be read as a PDF.')
  await expect(steps()).toHaveCount(4)
})

test('N and P go through the points and the pages on the display', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  display = await opened
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  const seen = () => display.locator('.slide__points li').evaluateAll(all => all.filter(e => getComputedStyle(e).visibility === 'visible').length)
  await press('n')
  await expect(display.locator('.slide__heading')).toHaveText('What does mercy mean?')
  expect(await seen()).toBe(0)
  const place = await display.locator('.slide__heading').boundingBox()
  await press('n', 'n')
  await expect.poll(seen).toBe(2)
  expect(await display.locator('.slide__heading').boundingBox()).toEqual(place)
  await shoot(display, 'display-words')
  await press('t')
  await expect(page.locator('.teacher__points .is-waiting')).toHaveCount(1)
  await shoot(page, 'teacher')
  await press('n')
  await expect.poll(seen).toBe(3)
  await shoot(page, 'teacher-next')
  await press('Escape', 'n')
  const image = display.locator('.slide--picture img')
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => `${i.naturalWidth}x${i.naturalHeight}`)).toBe('2560x1440')
  await press('n')
  await expect(page.locator('.lesson-step.is-current')).toContainText('Mercy – 2')
  await page.waitForTimeout(200)
  await shoot(display, 'display-pdf')
  const tab = (await page.locator('.slide-tab__stage').boundingBox())!
  expect(tab.width).toBeGreaterThan(400)
  await shoot(page, 'study')
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await shoot(page, 'dark')
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await press('b')
  await expect(display.locator('.slide')).toHaveCount(0)
  await press('b')
  await press('p', 'p')
  await expect.poll(seen).toBe(3)
})

test('it saves as one file, which opens with its pictures on another computer', async () => {
  await stubDialogs(app, { save: file('Mercy.lesson') })
  await page.locator('.lesson').getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => existsSync(file('Mercy.lesson'))).toBe(true)
  expect(readFileSync(file('Mercy.lesson')).subarray(0, 2).toString()).toBe('PK')
  await page.locator('.lesson').getByRole('button', { name: 'New', exact: true }).click()
  await expect(steps()).toHaveCount(0)
  rmSync(join(file('user-data'), 'Lesson pictures'), { recursive: true })
  await stubDialogs(app, { open: file('Mercy.lesson') })
  await page.locator('.lesson').getByRole('button', { name: 'Open…' }).click()
  await expect(steps()).toHaveCount(4)
  await steps().nth(3).locator('button').first().click()
  await expect.poll(() => display.locator('.slide--picture img').evaluate((i: HTMLImageElement) => `${i.naturalWidth}x${i.naturalHeight}`)).toBe('2560x1920')
})

test('a .txt lesson that gains a picture is saved as a new file, and the .txt stays', async () => {
  writeFileSync(file('Plain.txt'), 'Lesson: Plain\r\njn 3:16\r\n')
  await stubDialogs(app, { open: file('Plain.txt'), save: file('Plain.lesson') })
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await page.locator('.lesson').getByRole('button', { name: 'Open…' }).click()
  await expect(steps()).toHaveCount(1)
  await page.getByLabel('Slide files').setInputFiles(join(MAPS, readdirSync(MAPS).find(f => f.endsWith('.jpg'))!))
  await expect(steps()).toHaveCount(2)
  await page.locator('.lesson').getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => existsSync(file('Plain.lesson'))).toBe(true)
  expect(readFileSync(file('Plain.txt'), 'utf8')).toBe('Lesson: Plain\r\njn 3:16\r\n')
})
