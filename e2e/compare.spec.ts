import { _electron, expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Other translations beside the KJV, driving the real app built by `npm run e2e`, with the real texts and the real display window. */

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
const names = (p: Page) => p.locator(p === page ? '.compare__names h3' : '.compare-rows__names h3').allTextContents()
const compare = () => page.locator('.compare-menu__button')
const popup = () => page.locator('.compare-menu__popup')
const column = (name: string) => page.locator('.compare').getByRole('group', { name, exact: true })
const picture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(`${name}.png`) })
const show = async (reference: string) => {
  await page.locator('.ref-input__input').fill(reference)
  await button('Show').click()
}
const tick = async (name: RegExp, on = true) => {
  await compare().click()
  await popup().getByLabel(name).setChecked(on)
  await page.keyboard.press('Escape')
  await expect(popup()).toHaveCount(0)
}
/** The tops of the verses of each row, rounded: level rows have one top each. */
const tops = (cells: Locator, columns: number) =>
  cells.evaluateAll((els, n) => {
    const rows = new Map<number, number>()
    for (const el of els) {
      const top = Math.round(el.getBoundingClientRect().top)
      rows.set(top, (rows.get(top) ?? 0) + 1)
    }
    return { rows: rows.size, level: [...rows.values()].every(c => c === n) }
  }, columns)
const setWindow = (width: number, height: number) =>
  app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows().find(b => !b.webContents.getURL().includes('display'))!
    win.unmaximize()
    win.setContentSize(w, h)
  }, [width, height])

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the verses of each translation are level with the KJV, and the place in the text is kept', async () => {
  await setWindow(1500, 900)
  await show('jn 3:16')
  const top = () => page.locator('.reading-pane__scroll').evaluate(el => el.scrollTop)
  await page.locator('.reading-pane__scroll').evaluate(el => {
    const verse = el.querySelector('[data-verse-key="43.3.20"]')!.closest('.reading__verse')!
    el.scrollTop += verse.getBoundingClientRect().top - el.getBoundingClientRect().top
  })
  await expect.poll(top).toBeGreaterThan(200)
  await tick(/Berean/)
  await expect.poll(() => names(page)).toEqual(['KJV', 'Berean'])
  const under = await page.locator('.reading-pane__scroll').evaluate(el => {
    const head = el.querySelector('.compare__names')!.getBoundingClientRect().bottom
    return el.querySelector('[data-verse-key="43.3.20"]')!.closest('.reading__verse')!.getBoundingClientRect().top - head
  })
  expect(Math.abs(under)).toBeLessThan(3)
  expect(await tops(page.locator('.compare__column > *'), 2)).toEqual({ rows: 36, level: true })
  await expect(column('Berean')).toContainText('For God so loved the world that He gave His one and only Son')
  await picture(page, 'two')
  // The names are still in view far down the chapter.
  await expect(page.locator('.compare__names')).toBeInViewport({ ratio: 1 })
})

test('Strong’s works in the KJV, and dragging in another column copies only that column', async () => {
  const word = column('KJV').locator('[data-verse-key="43.3.16"]')
  await word.evaluate(el => el.scrollIntoView({ block: 'center' }))
  const at = (await word.boundingBox())!
  await page.mouse.click(at.x + 35, at.y + 12)
  await expect(page.locator('section[aria-label="Strong\'s"]')).toContainText(/G\d+/)
  const cells = column('Berean').locator('.reading__text')
  const from = (await cells.nth(15).boundingBox())!
  const to = (await cells.nth(16).boundingBox())!
  await page.mouse.move(from.x + 60, from.y + 12)
  await page.mouse.down()
  await page.mouse.move(to.x + 60, to.y + 12, { steps: 6 })
  await page.mouse.up()
  const words = await page.evaluate(() => window.getSelection()!.toString())
  expect(words).toContain('one and only Son')
  expect(words).not.toContain('begotten')
  await expect(page.locator('.highlight-toolbar')).toHaveCount(0)
  await page.keyboard.press('Control+c')
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).not.toContain('begotten')
  // A number there selects the verse.
  await column('Berean').getByRole('button', { name: '17', exact: true }).click()
  await expect(page.locator('.passages')).toContainText('John 3:17')
})

test('the class sees the same rows, in up to four columns', async () => {
  await show('jn 5:3-6; mt 5:3-9')
  const [opened] = await Promise.all([app.waitForEvent('window'), button('Present ▶').click()])
  display = opened
  await expect.poll(() => names(display)).toEqual(['KJV', 'Berean', 'KJV', 'Berean'])
  const cells = display.locator('.compare-rows .verse-body > *')
  expect(await tops(cells, 2)).toEqual({ rows: 11, level: true })
  await expect(display.getByText('Not in this translation')).toHaveCount(1)
  await picture(display, 'display-two')
  await tick(/American/)
  await tick(/World English/)
  await expect.poll(() => names(display)).toEqual(['KJV', 'ASV', 'World English', 'Berean', 'KJV', 'ASV', 'World English', 'Berean'])
  expect(await tops(cells, 4)).toEqual({ rows: 11, level: true })
  await picture(display, 'display-four')
  await picture(page, 'four')
  // Narrow: every column keeps its width and the text scrolls sideways.
  await setWindow(1000, 700)
  await expect.poll(() => page.locator('.compare__names h3').first().evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(195)
  await picture(page, 'narrow')
  // The whole menu can be seen there too, also from the small button of no ticks.
  for (const name of [/American/, /World English/, /Berean/]) await tick(name, false)
  await compare().click()
  const box = (await popup().boundingBox())!
  const pane = (await page.locator('.reading-pane').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(pane.x)
  expect(box.x + box.width).toBeLessThanOrEqual(pane.x + pane.width)
  await picture(page, 'narrow-menu')
  await page.keyboard.press('Escape')
  for (const name of [/American/, /World English/, /Berean/]) await tick(name)
  await setWindow(1500, 900)
  await button('🌙 Dark').or(page.getByRole('button', { name: /Dark/ })).first().click()
  await picture(page, 'dark')
})

test('the teacher compares alone, and the teacher view shows what the class sees', async () => {
  await button('Teacher view').click()
  await expect(page.locator('.teacher .compare-rows')).toBeVisible()
  // The passage's name looks as it does on the display.
  const look = (label: Locator) => label.first().evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).color])
  expect(await look(page.locator('.teacher .compare-rows__label'))).toEqual(await look(display.locator('.compare-rows__label')))
  await picture(page, 'teacher')
  await page.keyboard.press('Escape')
  await tick(/The class sees/, false)
  await expect(display.locator('.compare-rows')).toHaveCount(0)
  await expect(display.locator('.verse-view')).toContainText('Blessed are the poor in spirit')
  expect(await names(page)).toHaveLength(4)
  await tick(/The class sees/)
  await expect(display.locator('.compare-rows')).toHaveCount(1)
})

test('one click hides the other translations, and one brings them back', async () => {
  await tick(/Show other translations/, false)
  await expect(page.locator('.compare')).toHaveCount(0)
  await expect(display.locator('.compare-rows')).toHaveCount(0)
  await expect(compare()).toHaveText('Compare ▾')
  await compare().click()
  await picture(page, 'off')
  await page.keyboard.press('Escape')
  await tick(/Show other translations/)
  expect(await names(page)).toHaveLength(4)
  await expect(display.locator('.compare-rows')).toHaveCount(1)
})

test('Romans 16:25 stands beside the World English 14:24', async () => {
  await show('ro 16:24-27')
  const web = column('World English')
  await expect(web.getByRole('button', { name: '14:24', exact: true })).toBeVisible()
  await expect(web).toContainText('Now to him who is able to establish you')
  await expect(display.locator('.compare-rows')).toContainText('14:26')
  await picture(display, 'romans')
})

test('the list has every verse that is not there, and opens one', async () => {
  await compare().click()
  await picture(page, 'menu')
  await button('Verses not in a translation…').click()
  const list = page.locator('.missing-verses__list li')
  await expect(list).toHaveCount(16)
  await expect(page.locator('.missing-verses')).toContainText('World English has Romans 16:25-27 at Romans 14:24-26.')
  await expect(button('Close')).toBeInViewport({ ratio: 1 })
  await picture(page, 'list')
  await page.locator('.missing-verses select').selectOption({ label: 'World English Bible Updated' })
  await expect(list).toHaveCount(4)
  await button('Acts 8:37').click()
  await expect(page.locator('.reading-pane__title')).toHaveText('Acts 8')
  await expect(column('KJV').locator('[data-verse-key="44.8.37"]')).toBeInViewport()
  await expect(column('Berean').getByText('Not in this translation')).toBeInViewport()
})

test('the ticks are there the next time', async () => {
  await tick(/American/, false)
  await tick(/World English/, false)
  await app.close()
  await launch()
  await expect(compare()).toHaveText('Compare: Berean ▾')
  await expect.poll(() => names(page)).toEqual(['KJV', 'Berean'])
})
