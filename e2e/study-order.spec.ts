import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Moving the side columns' sections, driving the real app built by `npm run e2e`. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const NAMES = ['Display', 'Maps', 'Harmony', "Strong's", 'Cross-references', 'Notes', 'Commentary', 'Dictionary', 'Topics']
const order = async () =>
  (await page.locator('section').evaluateAll(all => all.map(s => s.getAttribute('aria-label')!))).filter(n => NAMES.includes(n))
const section = (name: string) => page.locator(`section[aria-label="${name}"]`)
const head = (name: string) => section(name).locator('.section__head button').first()

test.describe.configure({ mode: 'serial', timeout: 20_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('dragging a name moves its section; nothing in the sections is lost', async () => {
  const before = await order()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3:16')
  await page.keyboard.press('Enter')
  await head('Notes').click()
  await section('Notes').getByRole('button', { name: /Add note/ }).click()
  await section('Notes').locator('textarea').fill('half written')
  const notes = page.locator('.commentary__notes')
  await expect(notes).toContainText('God')
  await notes.evaluate(el => (el.scrollTop = 60))

  await head('Commentary').scrollIntoViewIfNeeded()
  const from = (await head('Commentary').boundingBox())!
  await page.mouse.move(from.x + 40, from.y + 10)
  await page.mouse.down()
  await page.mouse.move(from.x + 40, from.y - 10, { steps: 4 })
  const to = (await section('Notes').boundingBox())!
  await page.mouse.move(to.x + 40, to.y + 12, { steps: 8 })
  await expect(section('Notes')).toHaveClass(/is-drop-before/)
  await page.screenshot({ path: test.info().outputPath('dragging.png') })
  await page.mouse.up()

  const after = before.filter(n => n !== 'Commentary')
  after.splice(after.indexOf('Notes'), 0, 'Commentary')
  await expect.poll(order).toEqual(after)
  await expect(page.locator('[class*="is-drop"]')).toHaveCount(0)
  // The drag was not also a click, which would have folded it.
  await expect(notes).toBeVisible()
  expect(await notes.evaluate(el => el.scrollTop)).toBe(60)
  // A note saves itself when anything else is clicked.
  await expect(section('Notes')).toContainText('half written')
})

test('the menu moves a section, and the order is there after a restart', async () => {
  await head('Dictionary').click({ button: 'right' })
  await page.screenshot({ path: test.info().outputPath('menu.png') })
  await page.getByRole('menuitem', { name: 'Move up' }).click()
  const moved = await order()
  expect(moved.slice(-3)).toEqual(['Dictionary', 'Notes', 'Topics'])
  await app.close()
  await launch()
  await expect.poll(order).toEqual(moved)
  await head('Notes').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Put sections back in the usual order' }).click()
  await expect.poll(order).toEqual(NAMES.filter(n => moved.includes(n)))
})

test('Browse goes after Search, keeps its place, and is there after a restart', async () => {
  const FIND = ['Browse', 'Search', 'My Work']
  const findOrder = async () =>
    (await page.locator('section').evaluateAll(all => all.map(s => s.getAttribute('aria-label')!))).filter(n => FIND.includes(n))
  expect(await findOrder()).toEqual(FIND)
  const study = await order()
  const from = (await head('Browse').boundingBox())!
  await page.mouse.move(from.x + 40, from.y + 10)
  await page.mouse.down()
  await page.mouse.move(from.x + 40, from.y + 25, { steps: 4 })
  // Over the other column there is nowhere to land.
  const notes = (await section('Notes').boundingBox())!
  await page.mouse.move(notes.x + 40, notes.y + 5, { steps: 8 })
  await expect(page.locator('[class*="is-drop"]')).toHaveCount(0)
  const to = (await section('Search').boundingBox())!
  await page.mouse.move(to.x + 40, to.y + to.height - 6, { steps: 8 })
  await expect(section('Search')).toHaveClass(/is-drop-after/)
  await page.screenshot({ path: test.info().outputPath('dragging-find.png') })
  await page.mouse.up()
  await expect.poll(findOrder).toEqual(['Search', 'Browse', 'My Work'])
  expect(await order()).toEqual(study)
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('moved-find.png') })
  await app.close()
  await launch()
  await expect.poll(findOrder).toEqual(['Search', 'Browse', 'My Work'])
})
