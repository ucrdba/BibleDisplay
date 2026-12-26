import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fingerprintSync } from '../src/main/audio/fingerprint'
import { OWN_VERSE_FILE } from '../src/shared/verseStarts'
import { stubDialogs } from './support/standIns'

/*
 * Playing from a verse and correcting its start, driving the real app built by `npm run e2e`, with a fresh user-data
 * folder and a folder holding one silent "John 03.mp3" with made-up verse times: verse n starts at n - 0.5 s.
 */

const ROOT = resolve(__dirname, '..')

let app: ElectronApplication
let page: Page
let work: string

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

const audioBar = () => page.getByRole('group', { name: 'Audio' })
const rightClickVerse = (verse: number) => page.locator(`[data-verse-key="43.3.${verse}"]`).click({ button: 'right' })
const openJohn3 = async () => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.keyboard.press('Enter')
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(audioBar()).toContainText('/ 0:40')
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  const own = join(work, 'recordings')
  mkdirSync(own)
  copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), join(own, 'John 03.mp3'))
  const s = statSync(join(own, 'John 03.mp3'))
  const verses = Array.from({ length: 36 }, (_, i) => i + 0.5)
  writeFileSync(
    join(own, OWN_VERSE_FILE),
    JSON.stringify({ version: 2, files: { 'John 03.mp3': { size: s.size, fingerprint: fingerprintSync(join(own, 'John 03.mp3')), verses } } }),
  )
  await launch()
  await stubDialogs(app, { open: own })
  await audioBar().getByRole('button', { name: 'Set up audio…' }).click()
  await page.getByRole('region', { name: 'My recordings' }).getByRole('button', { name: 'Choose…' }).click()
  await page.getByRole('button', { name: 'Close audio settings' }).click()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('plays from the verse right-clicked', async () => {
  await openJohn3()
  await rightClickVerse(10)
  await page.getByRole('menuitem', { name: 'Play from verse 10' }).click()
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  // Verse 10 starts at 9.5 s; playing begins 0.15 s before.
  await expect(audioBar()).toContainText(/0:(09|1\d) \//)
  await audioBar().getByRole('button', { name: 'Pause' }).click()
})

test('changes the volume while playing, mutes, and remembers the volume but not the mute after a restart', async () => {
  const volume = () => audioBar().getByRole('slider', { name: 'Volume' })
  const speaker = () => audioBar().getByRole('button', { name: /^Volume/ })
  await expect(speaker()).toHaveAccessibleName('Volume 100%')
  await audioBar().getByRole('button', { name: 'Play' }).click()
  await speaker().click()
  await expect(volume()).toBeFocused()
  await volume().fill('40')
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  await volume().press('ArrowDown')
  await expect(volume()).toHaveValue('35')
  await volume().press('ArrowUp')
  await expect(volume()).toHaveValue('40')
  // Up is louder: near the top of the slider.
  const box = (await volume().boundingBox())!
  expect(box.height).toBeGreaterThan(box.width * 2)
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.1)
  await expect.poll(async () => Number(await volume().inputValue())).toBeGreaterThan(80)
  await page.mouse.wheel(0, 100)
  await expect.poll(async () => Number(await volume().inputValue())).toBeLessThan(95)
  await volume().fill('35')
  await page.waitForTimeout(600) // it is saved once the slider rests
  await audioBar().getByRole('button', { name: 'Mute' }).click()
  await expect(volume()).toHaveValue('0')
  await page.screenshot({ path: test.info().outputPath('wide.png') })
  // Esc closes the pop-up and nothing else: the verses stay selected.
  await page.keyboard.press('Escape')
  await expect(volume()).toHaveCount(0)
  await expect(speaker()).toHaveAccessibleName('Volume: muted')
  await expect(page.locator('.passages')).toContainText('John 3')

  // As narrow as the columns get: every control of the bar stays inside the pane.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 760))
  await page.waitForTimeout(500)
  const inside = await audioBar().evaluate(bar => {
    const right = bar.getBoundingClientRect().right
    return [...bar.querySelectorAll('button, input')].every(e => e.getBoundingClientRect().right <= right + 1)
  })
  await page.screenshot({ path: test.info().outputPath('narrow.png') })
  expect(inside).toBe(true)

  await app.close()
  await launch()
  await openJohn3()
  await expect(speaker()).toHaveAccessibleName('Volume 35%')
})

test('keeps a corrected start after a restart, until the automatic time is chosen again', async () => {
  await rightClickVerse(5)
  await page.getByRole('menuitem', { name: 'Start ½ second later' }).click()
  // It plays from the new start at once: 5 s (it was paused near verse 10).
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(audioBar()).toContainText(/0:0[4-8] \//)
  await expect(page.getByText('Verse 5 now starts ½ second later.')).toBeVisible()
  await audioBar().getByRole('button', { name: 'Pause' }).click()
  await rightClickVerse(5)
  await expect(page.getByRole('menuitem', { name: 'Use the automatic time' })).toBeVisible()
  await page.keyboard.press('Escape')

  await app.close()
  await launch()
  await openJohn3()
  await rightClickVerse(5)
  await page.getByRole('menuitem', { name: 'Use the automatic time' }).click()
  await rightClickVerse(5)
  await expect(page.getByRole('menuitem', { name: 'Play from verse 5' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Use the automatic time' })).toHaveCount(0)
  await page.keyboard.press('Escape')
})
