import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/* Bold and underline on words of a verse, driving the real app: study window, display and after a restart. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let display: Page
let work: string

const toolbar = () => page.getByRole('toolbar', { name: 'Highlight selected words' })
const mark = (name: string) => toolbar().getByRole('button', { name, exact: true })
const chosen = () => page.evaluate(() => window.getSelection()!.toString())
/** The words of John 3:16 drawn with a class, one string for each piece. */
const drawn = (p: Page, kind: string) => p.locator(`[data-verse-key="43.3.16"] .word-${kind}`).allTextContents()

async function start() {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3:16-17')
  await page.keyboard.press('Enter')
  await expect(page.locator('.reading [data-verse-key="43.3.16"]')).toBeVisible()
}

/** Drags the mouse over words of one verse, or from one verse into another. */
async function drag(from: string, to = from, a = 16, b = a) {
  const box = await page.evaluate(({ from, to, a, b }) => {
    const spot = (verse: number, words: string, end: boolean) => {
      const el = document.querySelector(`.reading [data-verse-key="43.3.${verse}"]`)!
      let at = el.textContent!.indexOf(words) + (end ? words.length : 0)
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const len = n.textContent!.length
        if (at < len || (end && at === len)) {
          const r = document.createRange()
          r.setStart(n, end ? at - 1 : at)
          r.setEnd(n, end ? at : at + 1)
          const c = r.getBoundingClientRect()
          return { x: end ? c.right - 0.5 : c.left + 0.5, y: c.top + c.height / 2 }
        }
        at -= len
      }
      throw new Error(words)
    }
    return { start: spot(a, from, false), end: spot(b, to, true) }
  }, { from, to, a, b })
  await page.mouse.move(box.start.x, box.start.y)
  await page.mouse.down()
  await page.mouse.move(box.end.x, box.end.y, { steps: 6 })
  await page.mouse.up()
  await expect(toolbar()).toBeVisible()
}

test.describe.configure({ mode: 'serial', timeout: 30_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  await start()
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('bold, then underline, then a color, on the same words without choosing them again', async () => {
  await drag('God so loved')
  const box = (await toolbar().boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth))
  expect(box.width).toBeLessThanOrEqual(560)
  await mark('Bold').click()
  await expect.poll(() => drawn(page, 'bold')).toEqual(['God so loved'])
  await expect(mark('Bold')).toHaveAttribute('aria-pressed', 'true')
  await expect(mark('Underline')).toHaveAttribute('aria-pressed', 'false')
  expect(await chosen()).toBe('God so loved')
  await page.keyboard.press('Control+u')
  await expect.poll(() => drawn(page, 'underline')).toEqual(['God so loved'])
  expect(await chosen()).toBe('God so loved')
  await page.screenshot({ path: test.info().outputPath('toolbar.png') })
  await mark('Highlight #ffffff').click()
  await expect(toolbar()).toHaveCount(0)
  expect(await drawn(page, 'bold')).toEqual(['God so loved'])
})

test('words still selected can be dragged over again, whole or in part', async () => {
  await drag('only begotten')
  await mark('Bold').click()
  await expect.poll(() => drawn(page, 'bold')).toContain('only begotten')
  await drag('begotten Son')
  expect(await chosen()).toBe('begotten Son')
  await drag('only begotten')
  expect(await chosen()).toBe('only begotten')
  await toolbar().getByRole('button', { name: 'Close' }).click()
  expect(await chosen()).toBe('')
  await drag('only begotten')
  await toolbar().getByRole('button', { name: 'Remove all' }).click()
  await expect.poll(() => drawn(page, 'bold')).toEqual(['God so loved'])
})

test('the class sees it at once, and Ctrl+B on part of the words takes it off there', async () => {
  const opened = app.waitForEvent('window')
  await page.getByRole('button', { name: 'Present ▶' }).click()
  display = await opened
  await expect.poll(() => drawn(display, 'bold')).toEqual(['God so loved'])
  const style = await display.locator('.word-bold').first().evaluate(e => {
    const s = getComputedStyle(e)
    return [s.fontWeight, s.textDecorationLine, s.color, s.textDecorationColor]
  })
  expect(style).toEqual(['700', 'underline', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)'])
  await drag('so')
  await page.keyboard.press('Control+b')
  await expect.poll(() => drawn(display, 'bold')).toEqual(['God ', ' loved'])
  await expect.poll(async () => (await drawn(display, 'underline')).join('')).toBe('God so loved')
  expect(await chosen()).toBe('so')
  await display.screenshot({ path: test.info().outputPath('display.png') })
  await page.keyboard.press('Escape')
  await expect(toolbar()).toHaveCount(0)
})

test('across two verses, and Remove all clears everything from the chosen words', async () => {
  await drag('everlasting life', 'For God sent', 16, 17)
  const words = await chosen()
  await mark('Underline').click()
  await expect.poll(async () => (await display.locator('[data-verse-key="43.3.17"] .word-underline').allTextContents())).toEqual(['For God sent'])
  expect(await chosen()).toBe(words)
  await toolbar().getByRole('button', { name: 'Remove all' }).click()
  await expect(display.locator('[data-verse-key="43.3.17"] .word-underline')).toHaveCount(0)
  expect((await drawn(display, 'underline')).join('')).toBe('God so loved')
})

test('it is still there after a restart', async () => {
  await app.close()
  await start()
  expect(await drawn(page, 'bold')).toEqual(['God ', ' loved'])
  expect((await drawn(page, 'underline')).join('')).toBe('God so loved')
})
