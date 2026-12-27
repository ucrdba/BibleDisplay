import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The harmony of the Gospels, driving the real app built by `npm run e2e`, with the real Bible and the real display window. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let display: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const section = () => page.locator('section[aria-label="Harmony"]')
const view = () => page.locator('.harmony-view')
const accounts = () => view().locator('.harmony-view__account')
const columns = () => display.locator('.columns-view')
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const openEvent = async (search: string, title: string) => {
  await section().getByLabel('Search events').fill(search)
  await section().locator('.maps__all').getByRole('button', { name: title }).dblclick()
  await expect(view().locator('.harmony-view__title')).toHaveText(title)
}

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('an event is found by a reference, and its accounts open side by side', async () => {
  await section().getByRole('button', { name: /^\W*Harmony$/ }).click()
  await show('mk 6:41')
  await expect(section()).toContainText('For Mark 6')
  await section().scrollIntoViewIfNeeded()
  await picture(page, 'section')
  await openEvent('mk 6:41', 'Feeding the five thousand')
  await expect(accounts()).toHaveCount(4)
  await expect(accounts().nth(3)).toContainText('There is a lad here')
  for (const name of ['Next event ›', '‹ Previous event']) await expect(button(name)).toBeInViewport({ ratio: 1 })
  // The fourth account is in view, or a scroll away.
  await accounts().nth(3).scrollIntoViewIfNeeded()
  await expect(accounts().nth(3).getByRole('button', { name: 'John 6:1-13' })).toBeInViewport({ ratio: 1 })
  await expect(section().getByRole('button', { name: 'Open', exact: true })).toBeInViewport({ ratio: 1 })
  await picture(page, 'four')
  for (const name of ['Matthew', 'Luke']) await view().getByLabel(name, { exact: true }).uncheck()
  await expect(accounts()).toHaveCount(2)
  await picture(page, 'two')
})

test('the event is still open after a restart, and a verse opens its own', async () => {
  await app.close()
  await launch()
  await expect(accounts()).toHaveCount(4)
  await page.getByRole('tab', { name: 'Mark 6' }).click()
  await page.locator('.reading [data-verse-key="41.6.48"]').click({ button: 'right' })
  await picture(page, 'menu')
  await page.getByRole('menuitem', { name: 'Show in harmony' }).click()
  await expect(view().locator('.harmony-view__title')).toHaveText('Jesus walks on the sea')
  // The long list goes to it.
  await expect(section().locator('.maps__all').getByRole('button', { name: 'Jesus walks on the sea' })).toBeInViewport({ ratio: 1 })
})

test('the class sees the ticked accounts, which scroll to the end together', async () => {
  await show('jn 11:35')
  const opened = app.waitForEvent('window')
  await button('Present ▶').click()
  display = await opened
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await openEvent('five thousand', 'Feeding the five thousand')
  await expect(columns()).toContainText('There is a lad here')
  await expect(columns().locator('.columns-view__label')).toHaveText(['Matthew 14:13-21', 'Mark 6:30-44', 'Luke 9:10-17', 'John 6:1-13'])
  await picture(display, 'display-four')
  for (const name of ['Luke', 'John']) await view().getByLabel(name, { exact: true }).uncheck()
  await expect(columns().locator('.columns-view__label')).toHaveCount(2)
  await picture(display, 'display-two')
  await picture(page, 'presenting')
  // Titles and references stay in view while the end is reached.
  await display.locator('.display-layout__verses').evaluate(e => e.scrollTo(0, e.scrollHeight))
  await expect(columns().locator('.columns-view__label').first()).toBeInViewport()
  await expect(columns().locator('[data-verse-key="41.6.44"]')).toBeInViewport()
  await picture(display, 'display-end')
})

test('with Follow off the class keeps what it has until it is sent', async () => {
  await page.getByLabel('Follow', { exact: true }).uncheck()
  await openEvent('nicodemus', 'Nicodemus')
  await expect(columns()).toContainText('Feeding the five thousand')
  await button('Send to display').click()
  await expect(columns()).toContainText('Nicodemus')
  await expect(columns()).toContainText('Ye must be born again')
  await picture(display, 'display-one')
  await button('Stop').click()
})

test('the section works in its own window, and in the dark', async () => {
  const opened = app.waitForEvent('window')
  await button('Pop out Harmony').click()
  const own = await opened
  await own.getByLabel('Search events').fill('sermon')
  await own.getByRole('button', { name: /^The Sermon on the Mount/ }).dblclick()
  await expect(view().locator('.harmony-view__title')).toHaveText('The Sermon on the Mount')
  await own.getByLabel('Search events').fill('')
  await picture(own, 'own-window')
  await button('Dark').click()
  await expect(accounts()).toHaveCount(2)
  await picture(page, 'dark')
})
