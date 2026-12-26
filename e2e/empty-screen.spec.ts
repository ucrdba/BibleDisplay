import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* What the display shows with no verses: the logo or a blank screen. Drives the real app built by `npm run e2e`, with a fresh user-data folder. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string

async function launch() {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

async function present(): Promise<Page> {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  return opened
}

async function choose(label: string) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('radio', { name: label }).check()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
}

async function expectBlank(p: Page) {
  await expect(p.locator('.display-empty')).toBeVisible()
  await expect(p.locator('.display-logo')).toHaveCount(0)
}

test.describe.configure({ timeout: 60_000 })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the logo or a blank screen, switched while presenting, used by Blank, and remembered', async () => {
  let display = await present()
  await expect(display.locator('.display-logo')).toBeVisible()

  await choose('Show a blank screen')
  await expectBlank(display)
  await expectBlank(page) // the small preview
  await display.screenshot({ path: test.info().outputPath('blank.png') })

  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 11:35')
  await page.keyboard.press('Enter')
  await expect(display.getByText('Jesus wept.')).toBeVisible()
  await page.getByRole('button', { name: 'Blank', exact: true }).click()
  await expectBlank(display)
  await expect(display.getByText('Jesus wept.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Unblank', exact: true }).click()
  await expect(display.getByText('Jesus wept.')).toBeVisible()

  await app.close()
  await launch()
  display = await present()
  await expectBlank(display)

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.screenshot({ path: test.info().outputPath('settings.png') })
  await page.getByRole('radio', { name: 'Show the logo and “Bible Display”' }).check()
  await expect(display.locator('.display-logo')).toBeVisible()
})
