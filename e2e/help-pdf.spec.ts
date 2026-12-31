import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { dialogsAsked, openedPaths, stubDialogs, stubOpenPath } from './support/standIns'

/* Save as PDF in Help, driving the real app: the finished PDF is read back with PDF.js. */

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

test('Help is saved as a PDF with every topic, links, bookmarks and page numbers, then opened', async () => {
  const out = join(work, 'Help.pdf')
  await page.keyboard.press('F1')
  const help = page.getByRole('dialog', { name: 'Help' })
  const topics = (await help.locator('h3').allTextContents()).filter(t => t !== 'Videos')
  await stubOpenPath(app)

  await stubDialogs(app, { save: null })
  await help.getByRole('button', { name: 'Save as PDF…' }).click()
  await expect.poll(async () => (await dialogsAsked(app)).length).toBe(1)
  await expect(help.getByRole('button', { name: 'Save as PDF…' })).toBeEnabled()
  expect(existsSync(out)).toBe(false)

  await stubDialogs(app, { save: out })
  await help.getByRole('button', { name: 'Save as PDF…' }).click()
  await expect(help.getByRole('status')).toHaveText('Saved Help.pdf.', { timeout: 20_000 })
  expect((await dialogsAsked(app))[0].defaultPath).toMatch(/^Bible Display Help \d+\.\d+\.\d+\.pdf$/)
  expect(await openedPaths(app)).toEqual([out])
  copyFileSync(out, test.info().outputPath('Help.pdf'))

  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(out)) }).promise
  const squash = (s: string) => s.replace(/\s+/g, '')
  const pages: string[] = []
  let links = 0
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n)
    expect(p.view.slice(2)).toEqual([612, 792])
    pages.push(squash((await p.getTextContent()).items.map(i => ('str' in i ? i.str : '')).join('')))
    if (n === 1) links = (await p.getAnnotations()).filter(a => a.subtype === 'Link' && a.dest).length
  }
  pages.forEach((text, i) => expect(text).toContain(`${i + 1}of${pdf.numPages}`))
  const afterContents = pages.slice(1).join('')
  for (const t of topics) expect(afterContents).toContain(squash(t))
  expect(links).toBeGreaterThanOrEqual(topics.length)
  const outline = (await pdf.getOutline()) ?? []
  expect(outline.flatMap(o => [o, ...o.items]).map(o => o.title)).toEqual(expect.arrayContaining(topics))
})
