import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* The index in Help, driving the real app: every subject comes into view just below the folded index. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('the index goes to every subject, stays at the top and folds', async () => {
  await page.keyboard.press('F1')
  const help = page.getByRole('dialog', { name: 'Help' })
  const index = help.getByRole('navigation', { name: 'Help index' })
  const toggle = index.getByRole('button', { name: 'Index', exact: true })
  await expect(index.getByRole('listitem').first()).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('open.png') })

  const names = (await index.getByRole('listitem').allTextContents()).filter(n => n !== 'Release notes')
  expect(names.length).toBeGreaterThan(30)
  const missed: string[] = []
  for (const name of names) {
    await index.getByRole('button', { name, exact: true }).click()
    await expect(index.getByRole('list')).toBeHidden()
    const at = await help.locator('.help-panel').evaluate((panel, name) => {
      const h = [...panel.querySelectorAll('h3')].find(e => e.textContent === name)!.getBoundingClientRect()
      const bar = panel.querySelector('.help-index')!.getBoundingClientRect()
      const box = panel.getBoundingClientRect()
      return { below: h.top - bar.bottom, inside: h.bottom <= box.bottom, stuck: bar.top - box.top, end: panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2 }
    }, name)
    // The last subjects cannot come all the way up: Help ends first.
    if (at.below < 0 || !at.inside || at.stuck < 0 || (at.below > 40 && !at.end)) missed.push(`${name} ${JSON.stringify(at)}`)
    if (name === 'Maps') await page.screenshot({ path: test.info().outputPath('maps.png') })
    await toggle.click()
    if (name === 'Maps') await page.screenshot({ path: test.info().outputPath('maps-open.png') })
  }
  expect(missed).toEqual([])

  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(index.getByRole('list')).toBeHidden()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(help.locator('h3:focus')).toHaveText(names[0])

  await toggle.click()
  await index.getByRole('button', { name: 'Release notes' }).click()
  await expect(help.getByRole('heading', { name: 'Release notes' })).toBeVisible()
})
