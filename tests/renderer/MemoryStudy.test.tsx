// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { MemoryVerse } from '../../src/shared/memory'
import type { DisplayState } from '../../src/shared/types'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2027, 0, 5, 9))
})
afterEach(() => {
  closeStudyWindow()
  vi.useRealTimers()
})

const verse = (chapter: number, v: number, stage: number, due: string): MemoryVerse => ({ bookId: 43, startChapter: chapter, startVerse: v, endChapter: chapter, endVerse: v, stage, due })
/** Two due today, one later. */
const LIST = [verse(3, 16, 1, '2027-01-05'), verse(3, 17, 0, '2027-01-04'), verse(4, 1, 2, '2027-01-10')]
const open = async (list: MemoryVerse[] = LIST, more: Partial<ControlApi> = {}) => {
  const api = await openStudyWindow({ getMemory: async () => list, ...more })
  if (!button('Memory')) await click(find('section[aria-label="My Work"] .section__head button'))
  await click(button('Memory'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => api.setMemory.mock.calls.at(-1)![0]
const sent = (api: Api) => (api.present.mock.calls as unknown as [DisplayState][]).at(-1)![0]
const labels = () => all('.memory-verse > .link-btn').map(b => b.textContent)
const practice = () => find('.practice')
const hiddenWords = () => all('.practice__text .is-hidden')
const words = () => all('.practice__text span')
const isOff = (label: string) => (button(label) as HTMLButtonElement).disabled

describe('the Memory tab', () => {
  it('lists what is due, the longest overdue first, then what comes later', async () => {
    await open()
    expect(labels()).toEqual(['John 3:17', 'John 3:16', 'John 4:1'])
    expect(find('.memory')!.textContent).toContain('in 5 days')
  })
  it('adds the selected verses, and says so when one is there already', async () => {
    const api = await open([])
    expect(isOff('Add these verses')).toBe(true)
    expect(isOff('Print cards…')).toBe(true)
    await show('jn 3:16, 3:18')
    await click(button('Add these verses'))
    expect(kept(api)).toEqual([verse(3, 16, 0, '2027-01-05'), verse(3, 18, 0, '2027-01-05')])
    expect(find('.reading-pane')!.textContent).toContain('Added to your memory verses: John 3:16, John 3:18.')
    api.setMemory.mockClear()
    await click(button('Add these verses'))
    expect(api.setMemory).not.toHaveBeenCalled()
    expect(find('.reading-pane')!.textContent).toContain('John 3:16 is already in your list.')
  })
  it('adds a right-clicked verse, or the selected passage it is in', async () => {
    const api = await open([])
    const add = async (key: string) => {
      await settle(() => find(`.reading [data-verse-key="${key}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })))
      await click(all('[role="menuitem"]').find(b => b.textContent === 'Add to memory verses'))
    }
    await show('jn 3:2-3')
    await add('43.3.1')
    expect(kept(api)).toEqual([verse(3, 1, 0, '2027-01-05')])
    await add('43.3.3')
    expect(kept(api)[1]).toMatchObject({ startVerse: 2, endVerse: 3 })
  })
  it('removes a verse, and Undo brings it back until something else changes', async () => {
    const api = await open()
    await click(find('[aria-label="Remove John 3:16"]'))
    expect(labels()).toEqual(['John 3:17', 'John 4:1'])
    await click(button('Undo'))
    expect(kept(api)).toEqual(LIST)
    expect(button('Undo')).toBeUndefined()
  })
  it('opens a verse for the user alone', async () => {
    const api = await open()
    await click(button('Present ▶'))
    api.present.mockClear()
    await click(button('John 4:1'))
    await settle()
    expect(title()).toBe('John 4')
    expect(api.present).not.toHaveBeenCalled()
    expect(api.addRecent).not.toHaveBeenCalled()
  })
  it('never writes over a list it could not read, and says when one could not be saved', async () => {
    let works = false
    const api = await open(LIST, { getMemory: async () => (works ? LIST : Promise.reject(new Error('busy'))) })
    expect(find('[role="tablist"] ~ [role="alert"]')!.textContent).toContain("couldn't be read")
    await show('jn 3:18')
    await settle(() => find('.reading [data-verse-key="43.3.18"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })))
    await click(all('[role="menuitem"]').find(b => b.textContent === 'Add to memory verses'))
    expect(api.setMemory).not.toHaveBeenCalled()
    works = true
    await click(button('Retry'))
    expect(labels()).toHaveLength(3)
    api.setMemory.mockRejectedValueOnce(new Error('full'))
    await click(find('[aria-label="Remove John 3:16"]'))
    expect(find('.memory [role="alert"]')!.textContent).toContain("Couldn't save your memory verses.")
    await click(button('Undo'))
    expect(find('.memory [role="alert"]')).toBeNull()
  })
  it('makes tomorrow today at midnight', async () => {
    await open([verse(3, 16, 1, '2027-01-06')])
    expect(find('.memory')!.textContent).toContain('tomorrow')
    vi.setSystemTime(new Date(2027, 0, 6, 0, 0, 1))
    await settle(() => vi.advanceTimersByTime(31_000))
    expect(isOff('Practice due verses')).toBe(false)
  })
})

describe('practicing alone', () => {
  it('hides more words each time, with buttons and keys, and goes back', async () => {
    await open()
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(practice()!.textContent).toContain('John 3:16')
    expect(document.activeElement).toBe(practice())
    expect(hiddenWords()).toHaveLength(0)
    const text = find('.practice__text')!.textContent
    await click(button('Hide more'))
    const first = hiddenWords().length
    expect(first).toBeGreaterThan(0)
    await press('PageDown')
    expect(hiddenWords().length).toBeGreaterThan(first)
    await press('ArrowLeft')
    expect(hiddenWords()).toHaveLength(first)
    for (let i = 0; i < 9; i++) await press('ArrowRight')
    expect(hiddenWords()).toHaveLength(words().length)
    expect(isOff('Hide more')).toBe(true)
    expect(find('.practice__text')!.textContent).toBe(text)
    await click(button('Show all'))
    expect(hiddenWords()).toHaveLength(0)
  })
  it('goes through the due verses, keeps each answer, and says when it is done', async () => {
    const api = await open()
    await click(button('Practice due verses'))
    expect(practice()!.textContent).toContain('Verse 1 of 2')
    await click(button('Hide more'))
    await click(button('Not yet'))
    expect(kept(api)[1]).toMatchObject({ stage: 0, due: '2027-01-06' })
    expect(find('.practice h2')!.textContent).toBe('John 3:16')
    expect(hiddenWords()).toHaveLength(0)
    await click(button('I knew it'))
    expect(kept(api)[0]).toMatchObject({ stage: 2, due: '2027-01-08' })
    expect(kept(api)[1]).toMatchObject({ stage: 0, due: '2027-01-06' })
    expect(practice()!.textContent).toContain('Done for today')
    await click(button('Close'))
    expect(practice()).toBeNull()
  })
  it('closes after one verse; Esc closes without an answer; nothing reaches the display', async () => {
    const api = await open()
    await show('jn 3:18')
    await click(button('Present ▶'))
    api.present.mockClear()
    api.scroll.mockClear()
    await click(find('[aria-label="Practice John 3:16"]'))
    for (const key of ['PageDown', 'ArrowRight', 'b', 'n', 'Escape']) await press(key)
    expect(practice()).toBeNull()
    expect(api.setMemory).not.toHaveBeenCalled()
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('I knew it'))
    expect(practice()).toBeNull()
    expect(api.present).not.toHaveBeenCalled()
    expect(api.scroll).not.toHaveBeenCalled()
  })
  it('offers to try again when the verse cannot be opened', async () => {
    const api = await open()
    api.loadGroups.mockRejectedValueOnce(new Error('no'))
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(practice()!.textContent).toContain("Couldn't open the verse.")
    expect(isOff('I knew it')).toBe(true)
    await click(button('Retry'))
    expect(words().length).toBeGreaterThan(0)
  })
})

describe('practicing with the class', () => {
  const begin = async (more: Partial<ControlApi> = {}) => {
    const api = await open(LIST, more)
    await show('jn 4:2')
    await click(button('Present ▶'))
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('Practice with the class'))
    return api
  }
  it('needs the display', async () => {
    await open()
    await click(find('[aria-label="Practice John 3:16"]'))
    expect(isOff('Practice with the class')).toBe(true)
    expect(practice()!.textContent).toContain('Click Present first')
  })
  it('shows the passage with blanks, while the user sees every word', async () => {
    const api = await begin()
    expect(sent(api)).toMatchObject({ groups: [{ label: 'John 3:16' }], hidden: [], strongs: null, map: null, blank: false })
    await press('PageDown')
    const { hidden, groups } = sent(api)
    expect(hidden!.length).toBeGreaterThan(0)
    expect(groups).toHaveLength(1)
    expect(hiddenWords()).toHaveLength(0)
    expect(all('.practice__text .is-marked')).toHaveLength(hidden!.length)
    await press('ArrowLeft')
    expect(sent(api).hidden).toEqual([])
    expect(button('I knew it')).toBeUndefined()
    await press('ArrowDown')
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'lineDown' })
    await press('b')
    expect(sent(api)).toMatchObject({ blank: true, groups: [{ label: 'John 3:16' }] })
    await press('ArrowRight')
    expect(sent(api).blank).toBe(true)
  })
  it('puts back what was there: Finish, Esc, and closing; the schedule does not change', async () => {
    const api = await begin()
    await click(button('Finish'))
    expect(sent(api)).toMatchObject({ groups: [{ label: 'John 4:2' }], blank: false })
    expect(sent(api).hidden).toBeUndefined()
    await click(button('Practice with the class'))
    await press('Escape')
    expect(sent(api).groups[0].label).toBe('John 4:2')
    expect(practice()).not.toBeNull()
    await press('Escape')
    expect(practice()).toBeNull()
    expect(api.setMemory).not.toHaveBeenCalled()
  })
  it('puts back a blank screen', async () => {
    const api = await open()
    await show('jn 4:2')
    await click(button('Present ▶'))
    await click(button('Blank'))
    await click(find('[aria-label="Practice John 3:16"]'))
    await click(button('Practice with the class'))
    expect(sent(api).blank).toBe(false)
    await click(button('Finish'))
    expect(sent(api)).toMatchObject({ blank: true, groups: [{ label: 'John 4:2' }] })
  })
  it('ends when presenting ends', async () => {
    const ended = new Set<() => void>()
    const api = await begin({ onPresentingEnded: cb => (ended.add(cb), () => ended.delete(cb)) })
    api.present.mockClear()
    await settle(() => ended.forEach(cb => cb()))
    expect(button('Finish')).toBeUndefined()
    expect(button('I knew it')).toBeDefined()
    await press('ArrowRight')
    await press('Escape')
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('printing cards', () => {
  it('saves the ticked verses', async () => {
    const exportCards = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Memory verses.pdf', openError: null }))
    await open(LIST, { exportCards })
    await click(button('Print cards…'))
    expect(all('.cards-print__verses label').map(l => l.textContent)).toEqual(['John 3:16', 'John 3:17', 'John 4:1'])
    await click(button('Select none'))
    expect(isOff('Save…')).toBe(true)
    await click(button('Select all'))
    await click(all('.cards-print__verses input')[1])
    await click(button('Save…'))
    expect((exportCards.mock.calls as unknown[][])[0][0]).toEqual({ verses: [LIST[0], LIST[2]], format: 'pdf', open: true })
    expect(find('.cards-print [role="status"]')!.textContent).toBe('Saved: Memory verses.pdf')
    await press('Escape')
    expect(find('.cards-print')).toBeNull()
  })
})
