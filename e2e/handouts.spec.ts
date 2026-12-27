import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* Student handouts, driving the real app built by `npm run e2e`, with real verses and real files. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const handout = () => page.getByRole('dialog', { name: 'Handout' })
const word = (verse: string, at: number) => handout().locator(`.handout-word[data-verse="${verse}"][data-at="${at}"]`)
const blanked = () => handout().locator('.handout-word.is-blank').allTextContents()
const lesson = () => join(work, 'Born again.txt')
const openLists = async () => {
  const head = page.locator('section[aria-label="My Work"]').getByRole('button', { name: /^\W*My Work$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
}
const openHandout = async () => {
  await button('Handout…').click()
  await expect(handout()).toBeVisible()
}
const wordText = (path: string) => strFromU8(unzipSync(new Uint8Array(readFileSync(path)))['word/document.xml']).replace(/<[^>]+>/g, '')

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  writeFileSync(lesson(), 'Lesson: Born again\r\n> SECRET opening\r\nJohn 3:14-18\r\n> SECRET note\r\nPsalms 23\r\n')
  await launch()
  await standIns.stubOpenPath(app)
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('words are blanked by hand and by suggestion, and questions are added', async () => {
  await openLists()
  await standIns.stubDialogs(app, { open: lesson() })
  await button('Open…').click()
  await openHandout()
  await word('43.3.16', 4).click()
  await expect.poll(blanked).toEqual(['loved'])
  await handout().getByRole('button', { name: 'Suggest blanks' }).click()
  await expect.poll(async () => (await blanked()).length).toBeGreaterThan(10)
  expect(await blanked()).toContain('loved')
  await handout().getByRole('button', { name: 'Add question: John 3:14-18' }).click()
  await page.keyboard.type('Who can have everlasting life?')
  await handout().getByLabel('Answer 1').fill('SECRETANSWER')
  await expect(handout()).not.toContainText('SECRET opening')
  await page.screenshot({ path: test.info().outputPath('window.png') })
})

test('the two files are saved apart, and only the answer sheet has the answers', async () => {
  const students = join(work, 'students.docx')
  const answers = join(work, 'answers.docx')
  await standIns.stubDialogs(app, { save: students })
  await button('Save handout…').click()
  await expect(handout().getByRole('status')).toHaveText('Saved: students.docx')
  expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe('Born again - handout.docx')
  await standIns.stubDialogs(app, { save: answers })
  await button('Save answer sheet…').click()
  await expect(handout().getByRole('status')).toHaveText('Saved: answers.docx')
  expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe('Born again - answers.docx')
  expect(await standIns.openedPaths(app)).toEqual([students, answers])
  expect(wordText(students)).toContain('For God so ______________ the world')
  expect(wordText(students)).toContain('1. Who can have everlasting life?')
  expect(wordText(students)).not.toContain('SECRET')
  expect(wordText(answers)).toContain('For God so loved the world')
  expect(wordText(answers)).toContain('SECRETANSWER')
  expect(wordText(answers)).not.toContain('SECRET note')
})

test('it is saved with the lesson and is there after a restart', async () => {
  const before = await blanked()
  await page.keyboard.press('Escape')
  await expect(handout()).toHaveCount(0)
  await button('Save').click()
  await expect.poll(() => readFileSync(lesson(), 'utf8')).toContain('#handout question 2 Who can have everlasting life?')
  expect(readFileSync(lesson(), 'utf8')).toContain('#handout blank 43.3.16 4 loved')
  await app.close()
  await launch()
  await openHandout()
  await expect.poll(blanked).toEqual(before)
  await expect(handout().getByLabel('Question 1', { exact: true })).toHaveValue('Who can have everlasting life?')
})
