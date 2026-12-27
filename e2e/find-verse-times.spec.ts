import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { OWN_VERSE_FILE } from '../src/shared/verseStarts'
import { stubDialogs } from './support/standIns'

/*
 * Find verse times, driving the real app built by `npm run e2e`, with a fresh user-data folder holding a fake speech
 * pack (a Node script that hears no words), and a recordings folder with two silent chapters.
 */

const ROOT = resolve(__dirname, '..')

let app: ElectronApplication
let page: Page
let work: string
let own: string

async function launch(): Promise<void> {
  app = await _electron.launch({
    args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`],
    cwd: ROOT,
    env: { ...process.env, FAKE_FIND_WORDS_MS: '2500' },
  })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

const audioBar = () => page.getByRole('group', { name: 'Audio' })
const recordings = () => page.getByRole('region', { name: 'My recordings' })
const openSettings = () => audioBar().getByRole('button', { name: /^(Set up audio…|Audio settings)$/ }).click()

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  own = join(work, 'recordings')
  mkdirSync(own)
  for (const n of ['John 03.mp3', 'John 04.mp3']) copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), join(own, n))
  const pack = join(work, 'user-data', 'speech', '1')
  mkdirSync(pack, { recursive: true })
  writeFileSync(join(pack, 'pack.json'), JSON.stringify({ version: 1, command: [process.execPath, join(ROOT, 'e2e', 'fixtures', 'fake-find-words.cjs')] }))
  await launch()
  await stubDialogs(app, { open: own })
  await openSettings()
  await recordings().getByRole('button', { name: 'Choose…' }).click()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('finds verse times for each recording, and the chapters then play from a verse', async () => {
  await recordings().getByRole('button', { name: 'Find verse times…' }).click()
  await expect(recordings()).toContainText('several hours for a whole Bible')
  await recordings().getByRole('button', { name: 'Start' }).click()
  await expect(recordings()).toContainText('chapter 1 of 2 (John 03)')
  // The long line of text beside it must not squeeze the bar away.
  expect((await recordings().getByRole('progressbar').boundingBox())!.width).toBeGreaterThanOrEqual(80)
  await expect(recordings()).toContainText('Verse times found for 2 chapters.', { timeout: 20_000 })
  expect(Object.keys(JSON.parse(readFileSync(join(own, OWN_VERSE_FILE), 'utf8')).files).sort()).toEqual(['John 03.mp3', 'John 04.mp3'])
  await expect(recordings().getByRole('button', { name: 'Find verse times for new recordings' })).toBeDisabled()
  await page.getByRole('button', { name: 'Close audio settings' }).click()

  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.keyboard.press('Enter')
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(audioBar()).toContainText('/ 0:40')
  await page.locator('[data-verse-key="43.3.3"]').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Play from verse 3' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('stopping keeps what is done, and the settings offer to carry on, also after a restart', async () => {
  rmSync(join(own, OWN_VERSE_FILE))
  await openSettings()
  await recordings().getByRole('button', { name: 'Find verse times…' }).click()
  await recordings().getByRole('button', { name: 'Start' }).click()
  await expect(recordings()).toContainText('chapter 2 of 2 (John 04)', { timeout: 20_000 })
  await recordings().getByRole('button', { name: 'Stop' }).click()
  await expect(recordings().getByRole('button', { name: 'Carry on finding verse times (1 chapter left)' })).toBeVisible()
  expect(existsSync(join(own, OWN_VERSE_FILE))).toBe(true)

  await app.close()
  await launch()
  await expect(audioBar()).toContainText('My recordings')
  await openSettings()
  await expect(recordings().getByRole('button', { name: 'Carry on finding verse times (1 chapter left)' })).toBeVisible()
  await page.getByRole('button', { name: 'Close audio settings' }).click()
})
