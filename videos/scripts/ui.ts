import type { Locator } from '@playwright/test'
import type { Director } from '../tool/model'
import { clickRing, showKey } from '../tool/pointer'

/** Places in the study window that several videos use. */

export const verseBox = (d: Director) => d.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23')
export const searchBox = (d: Director) => d.page.getByLabel('Search text')
export const searchMode = (d: Director) => d.page.getByLabel('Search mode')
export const searchScope = (d: Director) => d.page.getByLabel('Search in')

/** A section's name (the button that folds it), e.g. 'Browse'. */
export const sectionName = (d: Director, title: string) =>
  d.page.getByRole('region', { name: title, exact: true }).locator('.section__head button[aria-expanded]')

/** The My Work section of the Find column. */
export const myWork = (d: Director) => d.page.getByRole('region', { name: 'My Work', exact: true })

/** Opens My Work on one of its tabs; with `film` the pointer does it, for the viewer to see. */
export async function openMyWork(d: Director, tab: 'Lesson' | 'Recent' | 'Plan' | 'Memory', film = true): Promise<void> {
  const head = sectionName(d, 'My Work')
  const click = (l: Locator) => (film ? d.click(l) : l.click())
  if ((await head.getAttribute('aria-expanded')) === 'false') await click(head)
  await click(myWork(d).getByRole('tab', { name: tab, exact: true }))
}

/** A section of the Study column, by its name. */
export const study = (d: Director, name: string) => d.page.getByRole('region', { name, exact: true })

/** The bar that shows while presenting. */
export const displayBar = (d: Director) => d.page.getByRole('toolbar', { name: 'Display' })

/** A verse of the reading pane, to right-click. */
export const verseText = (d: Director, key: string) => d.page.locator(`.reading-pane [data-verse-key="${key}"]`).first()

/** Shows a passage before filming starts. */
export async function openPassage(d: Director, text: string): Promise<void> {
  await verseBox(d).waitFor()
  await verseBox(d).fill(text)
  await verseBox(d).press('Enter')
  await d.page.locator('.reading__verse.is-selected').first().waitFor()
}

/** Points LibriVox at an empty folder, so the audio bar is the same on every computer. */
export async function noAudio(d: Director, folder: string): Promise<void> {
  await d.stubDialogs({ open: folder })
  await d.page.evaluate(() =>
    (window as unknown as { bible: { control: { chooseAudioFolder(k: string): Promise<unknown> } } }).bible.control.chooseAudioFolder('librivox'),
  )
  await d.page.reload()
  await verseBox(d).waitFor()
}

/** The « / » button of a whole column. */
export const columnFold = (d: Director, column: 'find' | 'study') =>
  d.page.locator('aside.panel--side').nth(column === 'find' ? 0 : 1).locator('.panel__toggle')

export const viewButton = (d: Director, name: 'Chapter' | 'Selected verses') =>
  d.page.getByRole('group', { name: 'View' }).getByRole('button', { name })

/** The list of selected passages above the text: the nth item's name and its ✕. */
export const passageItem = (d: Director, n: number) => d.page.getByRole('list', { name: 'Selected passages' }).getByRole('listitem').nth(n - 1)

export const book = (d: Director, id: number) => d.page.locator(`[data-book="${id}"]`)
export const chapterButton = (d: Director, n: number) => d.page.locator(`.browse [data-chapter="${n}"]`)
export const verseInBrowse = (d: Director, n: number) => d.page.locator(`.browse [data-verse="${n}"]`)
/** A verse number in the reading pane, e.g. verseNumber(d, 43, 3, 16) for John 3:16. */
export const verseNumber = (d: Director, bookId: number, chapter: number, verse: number) =>
  d.page.locator(`[data-number="${bookId}.${chapter}.${verse}"]`)

export const helpHeading = (d: Director, name: string) => d.page.getByRole('dialog', { name: 'Help' }).getByRole('heading', { name, exact: true })

/** Opens Help (the ? Help button) and points at a heading in it. */
export async function helpAt(d: Director, heading: string): Promise<void> {
  await d.click('? Help')
  await d.point(helpHeading(d, heading))
}

/** Clicks a target with a key held down, naming the key on screen the way press() does. */
export async function clickWith(d: Director, key: 'Control' | 'Shift', label: string, target: Locator): Promise<void> {
  await d.page.evaluate(showKey, label)
  await d.page.keyboard.down(key)
  try {
    await d.click(target)
  } finally {
    await d.page.keyboard.up(key)
  }
}

/** Moves to a word in a verse of the reading pane, or of another part of the window, and clicks it (the word, not the whole verse). */
export async function clickWord(d: Director, verseKey: string, word: string, within = '.reading-pane'): Promise<void> {
  const verse = d.page.locator(`${within} [data-verse-key="${verseKey}"]`)
  await verse.scrollIntoViewIfNeeded()
  // A marker over the word, to move to; it does not take the click.
  await verse.evaluate((el, w) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = (n.textContent ?? '').search(new RegExp(`\\b${w}\\b`))
      if (at < 0) continue
      const r = document.createRange()
      r.setStart(n, at)
      r.setEnd(n, at + w.length)
      const b = r.getBoundingClientRect()
      const m = document.createElement('div')
      m.id = 'video-word-target'
      m.style.cssText = `position:fixed;pointer-events:none;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`
      document.body.appendChild(m)
      return
    }
    throw new Error(`No word "${w}" in this verse.`)
  }, word)
  const marker = d.page.locator('#video-word-target')
  await d.point(marker)
  const box = await marker.boundingBox()
  await d.page.evaluate(clickRing)
  await d.page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
  await marker.evaluate(el => el.remove())
  await d.pause(500)
}

/** Drags across words of a verse, at first the first selected one in the reading pane, from the start of word `from` to the end of word `to` (counted from 1). */
export async function dragWords(
  d: Director,
  from: number,
  to: number,
  verse = d.page.locator('.reading-pane .reading__verse.is-selected .reading__text').first(),
): Promise<void> {
  await verse.scrollIntoViewIfNeeded()
  await verse.evaluate((el, [a, b]) => {
    const text = el.textContent ?? ''
    const words = [...text.matchAll(/[A-Za-z']+/g)]
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const spot = (offset: number) => {
      let seen = 0
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const len = (n.textContent ?? '').length
        // The node holding the character at this offset: at a boundary between highlights, the later one (an empty range has no box).
        if (offset < seen + len) return { node: n, at: offset - seen }
        seen += len
      }
      throw new Error('No such word.')
    }
    const mark = (id: string, offset: number, length: number) => {
      walker.currentNode = el
      const { node, at } = spot(offset)
      const r = document.createRange()
      r.setStart(node, at)
      r.setEnd(node, Math.min(at + length, (node.textContent ?? '').length))
      const box = r.getBoundingClientRect()
      const m = document.createElement('div')
      m.id = id
      m.style.cssText = `position:fixed;pointer-events:none;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
      document.body.appendChild(m)
    }
    const first = words[a - 1]
    const last = words[b - 1]
    mark('video-drag-from', first.index!, 1)
    // The arrow aims at a mark's middle: in the middle of a letter, the drag could start after it.
    document.getElementById('video-drag-from')!.style.width = '2px'
    mark('video-drag-to', last.index! + last[0].length, 1)
  }, [from, to])
  try {
    await d.drag(d.page.locator('#video-drag-from'), d.page.locator('#video-drag-to'))
  } finally {
    await d.page.evaluate(() => document.querySelectorAll('#video-drag-from, #video-drag-to').forEach(e => e.remove()))
  }
}

/** Drags from the middle of a target by dx, dy pixels (the target has no second place to drag to). */
export async function dragBy(d: Director, from: Locator, dx: number, dy: number): Promise<void> {
  const box = await from.boundingBox()
  if (!box) throw new Error(`Not on screen: ${from}`)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await d.page.evaluate(
    ([a, b, c, e]) => {
      for (const [id, px, py] of [['video-dragby-from', a, b], ['video-dragby-to', c, e]] as const) {
        const m = document.createElement('div')
        m.id = id
        m.style.cssText = `position:fixed;pointer-events:none;left:${px}px;top:${py}px;width:2px;height:2px`
        document.body.appendChild(m)
      }
    },
    [x, y, x + dx, y + dy],
  )
  try {
    await d.drag(d.page.locator('#video-dragby-from'), d.page.locator('#video-dragby-to'))
  } finally {
    await d.page.evaluate(() => document.querySelectorAll('#video-dragby-from, #video-dragby-to').forEach(e => e.remove()))
  }
}
