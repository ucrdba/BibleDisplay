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
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

const audioBar = () => page.getByRole('group', { name: 'Audio' })
const rightClickVerse = (verse: number) => page.locator(`.reading [data-verse-key="43.3.${verse}"]`).click({ button: 'right' })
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

test("a click on the day's reading in the plan plays its verses, with the menu to open it silently", async () => {
  const work = page.locator('section[aria-label="My Work"]')
  const head = work.getByRole('button', { name: /^\W*My Work$/ })
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
  await work.getByRole('tab', { name: 'Plan' }).click()
  const plan = page.locator('.plan')
  await plan.getByLabel('Order').selectOption('straight')
  await plan.getByLabel('Begin at').fill('jn 3:32')
  const d = new Date()
  await plan.getByLabel('Start on').fill([d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'))
  await page.getByRole('button', { name: 'Start plan', exact: true }).click()
  const reading = page.locator('.plan-today .link-btn').first()
  await expect(reading).toHaveText('John 3:32-36')
  await page.getByRole('button', { name: 'Genesis', exact: true }).click()
  await reading.click({ button: 'right' })
  await page.screenshot({ path: test.info().outputPath('plan-menu.png') })
  // At the pointer, not moved up as a tall menu would be.
  const [menuBox, linkBox] = [await page.getByRole('menu').boundingBox(), await reading.boundingBox()]
  expect(menuBox!.y).toBeGreaterThanOrEqual(linkBox!.y)
  await page.getByRole('menuitem', { name: 'Open without playing' }).click()
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await reading.click()
  await expect(page.locator('.reading-pane__title')).toHaveText('John 3')
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(audioBar()).toContainText(/John 3:3[2-6]/)
  await page.screenshot({ path: test.info().outputPath('plan-playing.png') })
  // John 4 has no recording here: it is skipped, and the pane stays.
  await expect(page.getByText(/Skipped John 4 \(no recording\)/)).toBeVisible({ timeout: 15_000 })
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(page.locator('.reading-pane__title')).toHaveText('John 3')
})

test('marks the verse being read, keeps it in view, and leaves you alone when you scroll away', async () => {
  const pane = page.locator('.reading-pane__scroll')
  const markedVerse = page.locator('.reading__verse.is-playing')
  const markedNumber = async () => Number((await markedVerse.locator('[data-verse-key]').getAttribute('data-verse-key'))!.split('.')[2])
  await page.keyboard.press('Escape') // so no verses are selected
  await rightClickVerse(6)
  await page.getByRole('menuitem', { name: 'Play from verse 6' }).click()
  await expect(audioBar()).toContainText(/John 3:[678]/)
  await expect(markedVerse).toHaveCount(1)
  await page.screenshot({ path: test.info().outputPath('marked.png') })
  // Off and on while playing: the audio goes on.
  await audioBar().getByRole('button', { name: 'Track verse' }).click()
  await expect(markedVerse).toHaveCount(0)
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  await audioBar().getByRole('button', { name: 'Track verse' }).click()
  await expect(markedVerse).toHaveCount(1)
  // Seven more verses, a second each, go past the bottom of the pane: the text has moved along with them.
  await expect.poll(markedNumber, { timeout: 15_000 }).toBeGreaterThanOrEqual(16)
  await expect(markedVerse).toBeInViewport({ ratio: 0.5 })
  expect(await pane.evaluate(el => el.scrollTop)).toBeGreaterThan(0)

  await pane.evaluate(el => el.scrollTo({ top: 0, behavior: 'instant' }))
  const left = await markedNumber()
  await expect.poll(markedNumber).toBeGreaterThanOrEqual(left + 2)
  expect(await pane.evaluate(el => el.scrollTop)).toBe(0)
  await audioBar().getByRole('button', { name: /^John 3:/ }).click()
  await expect(markedVerse).toBeInViewport({ ratio: 0.5 })
  await audioBar().getByRole('button', { name: 'Pause' }).click()
  const paused = await markedNumber()
  await page.waitForTimeout(1200)
  expect(await markedNumber()).toBe(paused)

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Track the verse being read' }).uncheck()
  await expect(markedVerse).toHaveCount(0)
  await page.getByRole('button', { name: 'Close settings' }).click()
  // The same choice as Track verse on the audio bar.
  const mark = audioBar().getByRole('button', { name: 'Track verse', exact: true })
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
  await page.screenshot({ path: test.info().outputPath('mark-off.png') })
  await mark.click()
  await expect(markedVerse).toHaveCount(1)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Track the verse being read' })).toBeChecked()
  await page.getByRole('button', { name: 'Close settings' }).click()
  await expect(markedVerse).toHaveCount(1)
  await openJohn3() // the whole chapter selected, as it was
  await page.screenshot({ path: test.info().outputPath('marked-selected.png') })
})

test('Follow audio: the display shows the chapter being read, marks the verse and scrolls along', async () => {
  const typeRef = async (ref: string) => {
    await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill(ref)
    await page.keyboard.press('Enter')
  }
  await typeRef('jn 3:16-18')
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  const display = await opened
  const heading = display.locator('.verse-heading')
  const read = display.locator('.verse.is-reading')
  const readNumber = async () => Number((await read.locator('[data-verse-key]').getAttribute('data-verse-key'))!.split('.')[2])
  await expect(heading).toHaveText('John 3:16-18')
  const bar = page.getByRole('toolbar', { name: 'Display' })
  await expect(bar.getByRole('checkbox', { name: 'Follow audio' })).not.toBeChecked()
  await bar.getByRole('checkbox', { name: 'Follow audio' }).check()

  await rightClickVerse(16)
  await page.getByRole('menuitem', { name: 'Play from verse 16' }).click()
  await expect(read).toHaveCount(1)
  await expect(heading).toHaveText('John 3:16-18')
  // Past verse 18 the whole chapter comes up, at the verse being read.
  await expect(heading).toHaveText('John 3')
  await expect.poll(readNumber).toBeGreaterThanOrEqual(21)
  await expect(read).toBeInViewport({ ratio: 0.9 })
  await page.waitForTimeout(400)
  await display.screenshot({ path: test.info().outputPath('follow-display.png') })
  await page.screenshot({ path: test.info().outputPath('follow-study.png') })

  // Scrolled away by hand, it stays there.
  await display.locator('.display-layout__verses').evaluate(el => el.scrollTo({ top: 0, behavior: 'instant' }))
  const left = await readNumber()
  await expect.poll(readNumber).toBeGreaterThanOrEqual(left + 2)
  expect(await display.locator('.display-layout__verses').evaluate(el => el.scrollTop)).toBe(0)

  // Another passage sent meanwhile stays.
  await page.locator('.reading [data-number="43.3.2"]').click()
  await expect(heading).toHaveText('John 3:2')
  await page.waitForTimeout(2200)
  await expect(heading).toHaveText('John 3:2')
  await expect(read).toHaveCount(0)

  await audioBar().getByRole('button', { name: 'Pause' }).click()
  await bar.getByRole('checkbox', { name: 'Follow audio' }).uncheck()
  await bar.getByRole('button', { name: 'Stop' }).click()
  await openJohn3()
})

test('Selected verses: plays only those, one passage after another, then stops', async () => {
  const box = page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
  await box.fill('jn 3:16; jn 3:20-21')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Selected verses' }).click()
  await expect(audioBar()).toContainText('John 3:16 · 1 of 2')
  await expect(audioBar()).toContainText('0:00 / 0:01')
  await audioBar().getByRole('button', { name: 'Play' }).click()
  const heard: string[] = []
  await expect
    .poll(
      async () => {
        const text = (await audioBar().textContent())!
        const verse = /John 3:\d+(?!-)/.exec(text)?.[0]
        if (verse && heard.at(-1) !== verse) heard.push(verse)
        if (verse === 'John 3:20') await page.screenshot({ path: test.info().outputPath('selected.png') })
        return heard.includes('John 3:21') && (await audioBar().getByRole('button', { name: 'Play' }).isVisible())
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBe(true)
  expect(heard.slice(0, 3)).toEqual(['John 3:16', 'John 3:20', 'John 3:21'])
  await expect(audioBar()).toContainText('1 of 2')
  await page.getByRole('button', { name: 'Chapter', exact: true }).click()
  await openJohn3()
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
