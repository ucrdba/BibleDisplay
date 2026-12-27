import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Rolling up the side columns' sections, driving the real app built by `npm run e2e`. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.locator('section[aria-label="Browse"]')).toBeVisible()
}
const column = (name: 'Find' | 'Study') => page.locator('aside.panel').filter({ has: page.getByRole('heading', { name, exact: true }) })
const roll = (name: 'Find' | 'Study') => column(name).locator('.panel__roll')
const open = (name: 'Find' | 'Study') => column(name).locator('.section--open').evaluateAll(all => all.map(s => s.getAttribute('aria-label')))
const picture = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) })

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await launch()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('both columns roll up to their names and open again as they were, with nothing lost', async () => {
  await page.locator('.ref-input__input').fill('jn 3:16')
  await page.keyboard.press('Enter')
  const notes = page.locator('section[aria-label="Notes"]')
  await notes.locator('.section__head button').first().click()
  await notes.getByRole('button', { name: /Add note/ }).click()
  await notes.locator('textarea').fill('half written')
  const [find, study] = [await open('Find'), await open('Study')]
  // Its button stays in view when the column is scrolled.
  await column('Study').evaluate(el => el.scrollTo(0, el.scrollHeight))
  await expect(roll('Study')).toBeInViewport({ ratio: 1 })
  await picture('open')
  await roll('Study').click()
  await roll('Find').click()
  await expect.poll(() => open('Study')).toEqual([])
  await expect.poll(() => open('Find')).toEqual([])
  // Every name is in view, without scrolling.
  for (const name of ['Find', 'Study'] as const)
    for (const h of await column(name).locator('.section__head').all()) await expect(h).toBeInViewport({ ratio: 1 })
  await picture('rolled')
  await roll('Study').click()
  await roll('Find').click()
  await expect.poll(() => open('Study')).toEqual(study)
  await expect.poll(() => open('Find')).toEqual(find)
  await expect(notes).toContainText('half written')
})

test('it is remembered after a restart, and fits the narrowest column in the dark', async () => {
  await roll('Study').click()
  await page.waitForTimeout(300)
  await app.close()
  await launch()
  await expect(roll('Study')).toHaveText('Open again')
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  for (const name of ['Find', 'Study']) {
    const edge = (await page.getByRole('separator', { name: new RegExp(name) }).boundingBox())!
    await page.mouse.move(edge.x + edge.width / 2, edge.y + 200)
    await page.mouse.down()
    await page.mouse.move(edge.x + (name === 'Find' ? -900 : 900), edge.y + 200, { steps: 6 })
    await page.mouse.up()
  }
  for (const name of ['Find', 'Study'] as const) {
    await expect(roll(name)).toBeInViewport({ ratio: 1 })
    const [button, title] = [(await roll(name).boundingBox())!, (await column(name).getByRole('heading', { name, exact: true }).boundingBox())!]
    expect(button.x).toBeGreaterThanOrEqual(title.x + title.width - 1)
  }
  await picture('narrow')
})
