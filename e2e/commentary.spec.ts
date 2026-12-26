import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { ControlApi } from '../src/shared/api'
import * as standIns from './support/standIns'

/*
 * The commentary, online resources and resizable columns, driving the real app built by `npm run e2e`.
 * Needs resources/bible.db with the commentary (npm run import-commentaries). Each run uses a fresh user-data folder,
 * and shell.openExternal is replaced, so no browser starts.
 */

const ROOT = resolve(__dirname, '..')
type WithBible = Window & { bible: { control: ControlApi } }

let app: ElectronApplication
let page: Page
let work: string

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await standIns.stubOpenExternal(app)
}

const verseBox = () => page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
const commentary = () => page.locator('section[aria-label="Commentary"]')
const edge = (name: 'Find' | 'Study') => page.getByRole('separator', { name: `${name} column width` })
const studyPrefs = () => page.evaluate(() => (window as WithBible).bible.control.getStudyPrefs())

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the commentary follows the verse number clicked', async () => {
  await verseBox().fill('jn 3')
  await verseBox().press('Enter')
  await page.locator('.reading [data-number="43.3.16"]').click()
  await expect(commentary().getByRole('heading', { name: 'Commentary · John 3:16' })).toBeVisible()
  await expect(commentary().getByRole('heading', { name: 'John 3:14-16' })).toBeVisible()
  await expect(commentary()).toContainText('Moses')
  await commentary().getByRole('button', { name: 'Matthew Henry' }).click()
  await expect(commentary().getByRole('heading', { name: 'John 3:1-21' })).toBeVisible()
  await expect(commentary()).toContainText('Nicodemus')
  expect((await studyPrefs()).commentary).toBe('mhc')
})

test('a ready-made link opens the chapter in the web browser', async () => {
  await commentary().getByRole('button', { name: 'Guzik (Enduring Word) ↗' }).click()
  await expect.poll(() => standIns.openedUrls(app)).toEqual(['https://enduringword.com/bible-commentary/john-3/'])
  await commentary().getByRole('button', { name: 'Chuck Smith (Blue Letter Bible) ↗' }).click()
  await expect
    .poll(() => standIns.openedUrls(app))
    .toContain('https://www.blueletterbible.org/Comm/smith_chuck/c2000_Jhn/Jhn_003.cfm')
})

test('a link added in Settings opens the passage', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('button', { name: 'Add link' }).click()
  const form = settings.getByRole('form', { name: 'New link' })
  await form.getByLabel('Name').fill('Bible Hub')
  await form.getByLabel('Web address').fill('https://biblehub.com/{book}/{chapter}.htm')
  await form.getByLabel('Follows the passage').check()
  await expect(form).toContainText('John 3 opens: https://biblehub.com/john/3.htm')
  await form.getByRole('button', { name: 'Save' }).click()
  await settings.getByRole('button', { name: 'Close', exact: true }).click()
  await commentary().getByRole('button', { name: 'Bible Hub ↗' }).click()
  await expect.poll(() => standIns.openedUrls(app)).toContain('https://biblehub.com/john/3.htm')
})

test('the side columns can be widened and keep their widths', async () => {
  const study = edge('Study')
  await study.focus()
  await study.press('ArrowLeft')
  await study.press('ArrowLeft')
  await expect(study).toHaveAttribute('aria-valuenow', '352')

  const find = edge('Find')
  const box = (await find.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 60, y, { steps: 6 })
  await page.mouse.up()
  await expect(find).toHaveAttribute('aria-valuenow', '350')
  expect((await studyPrefs()).columns).toEqual({ find: 350, study: 352 })

  await app.close()
  await launch()
  await expect(edge('Find')).toHaveAttribute('aria-valuenow', '350')
  await expect(edge('Study')).toHaveAttribute('aria-valuenow', '352')
  await edge('Find').dblclick()
  await expect(edge('Find')).toHaveAttribute('aria-valuenow', '290')
})
