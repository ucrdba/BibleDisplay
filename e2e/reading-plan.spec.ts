import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* The yearly reading plan, driving the real app built by `npm run e2e`, with the real Bible. */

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
const lists = () => page.locator('section[aria-label="My Work"]')
const plan = () => page.locator('.plan')
/** Today as the app writes it, some days from now. */
const day = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

/** Only this month's days are open, and on its last day tomorrow is in the next. */
const expectTomorrow = async (reading: string) => {
  const month = new Date(`${day(1)}T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const head = plan().getByRole('button', { name: new RegExp(month) })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await expect(page.locator(`.plan-day[data-date="${day(1)}"]`)).toContainText(reading)
}

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
  await standIns.stubOpenPath(app)
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('a plan is chosen, started two days ago, and today is ticked', async () => {
  const head = lists().getByRole('button', { name: /^\W*My Work$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await lists().getByRole('tab', { name: 'Plan' }).click()
  await expect(plan().getByRole('status')).toContainText('365 readings, January 1')
  await expect(plan().getByRole('status')).toContainText('About 11 minutes a day.')
  await page.screenshot({ path: test.info().outputPath('choose.png') })
  // My Work is short: what matters must be seen without scrolling.
  await expect(button('Start plan')).toBeInViewport({ ratio: 1 })
  // From where someone already is.
  await plan().getByLabel('Order').selectOption('straight')
  await plan().getByLabel('Begin at').fill('ex 99')
  await expect(plan().getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(button('Start plan')).toBeDisabled()
  await plan().getByLabel('Begin at').fill('ex 12:14')
  await expect(plan().getByRole('status')).toContainText('readings from Exodus 12:14, January 1')
  await expect(button('Start plan')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('begin.png') })
  await button('Start plan').click()
  await expect(page.locator('.plan-year')).toContainText('Exodus 12:14-51')
  await button('New plan…').click()
  await button('New plan').click()
  await plan().getByLabel('Start on').fill(day(-2))
  await expect(button('Start plan')).toBeEnabled()
  await button('Start plan').click()
  await expect(plan()).toContainText('2 days behind')
  await expect(page.locator('.plan-today')).toContainText('Genesis 5-7')
  await page.locator('.plan-today').getByLabel('Read').check()
  await expect(plan()).toContainText('1 of 365 read')
  await expect(page.locator('.plan-today')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('follow.png') })
  await button('Go to the first one').click()
  await expect(page.locator(`.plan-day[data-date="${day(-2)}"]`)).toBeInViewport({ ratio: 1 })
  await button('Dark').click()
  await page.screenshot({ path: test.info().outputPath('dark.png') })
  await button('Light').click()
})

test('a reading opens in the reading window', async () => {
  await page.locator('.plan-today').getByRole('button', { name: 'Matthew 3', exact: true }).click()
  await expect(page.locator('.reading-pane__title')).toHaveText('Matthew 3')
  await expect(plan()).toContainText('1 of 365 read')
})

test('the unread days move on, and it is all there after a restart', async () => {
  await button('Move the unread days to start today').click()
  await expect(plan()).not.toContainText('behind')
  await expectTomorrow('Genesis 1-2')
  await app.close()
  await launch()
  await standIns.stubOpenPath(app)
  await lists().getByRole('tab', { name: 'Plan' }).click()
  await expect(plan()).toContainText('1 of 365 read')
  await expectTomorrow('Genesis 1-2')
})

test('the free day is changed, the tick stays, and it is there after a restart', async () => {
  const weekday = new Date().getDay()
  await button('Edit plan…').click()
  await plan().getByLabel('Go on from').fill(day(3))
  // The day after: the second reading left goes on past it.
  await plan().getByLabel('Free day').selectOption(String((weekday + 4) % 7))
  await expect(plan().getByRole('status')).toContainText('Your ticks are kept. 364 readings left')
  await expect(button('Save changes')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('edit.png') })
  await button('Save changes').click()
  await expect(plan()).toContainText('1 of 365 read')
  await app.close()
  await launch()
  await standIns.stubOpenPath(app)
  await lists().getByRole('tab', { name: 'Plan' }).click()
  await expect(plan()).toContainText('1 of 365 read')
  const kept = await page.evaluate(() => (window as unknown as { bible: { control: { getPlan(): Promise<{ freeDay: number; days: { date: string; read: boolean }[] }> } } }).bible.control.getPlan())
  expect(kept.freeDay).toBe((weekday + 4) % 7)
  expect(kept.days.filter(d => !d.read).slice(0, 2).map(d => d.date)).toEqual([day(3), day(5)])
})

test('it is printed under a title, as Word and PDF', async () => {
  await button('Print plan…').click()
  const dialog = page.getByRole('dialog', { name: 'Print plan' })
  await dialog.getByLabel('Title').fill('Our church')
  await page.screenshot({ path: test.info().outputPath('print.png') })
  for (const [label, ext] of [['Word (.docx)', 'docx'], ['PDF', 'pdf']]) {
    const path = join(work, `plan.${ext}`)
    await standIns.stubDialogs(app, { save: path })
    await dialog.getByLabel(label).check()
    await dialog.getByRole('button', { name: 'Save…' }).click()
    await expect(dialog.getByRole('status')).toHaveText(`Saved: plan.${ext}`)
    expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe(`Our church.${ext}`)
  }
  expect(await standIns.openedPaths(app)).toEqual([join(work, 'plan.docx'), join(work, 'plan.pdf')])
  const word = strFromU8(unzipSync(new Uint8Array(readFileSync(join(work, 'plan.docx'))))['word/document.xml'])
  expect(word.match(/☐/g)).toHaveLength(365)
  expect(word).toContain('Our church')
  expect(readFileSync(join(work, 'plan.pdf')).subarray(0, 5).toString()).toBe('%PDF-')
})
