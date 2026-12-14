// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DisplayGroup, DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, clickWord, closeStudyWindow, dragWord, find, openStudyWindow, passages, press, show, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const sentLabels = (api: Api) => lastSent(api).groups.map(g => g.label)
const bar = () => find('.present-bar__shown')!.textContent
const follow = () => find<HTMLInputElement>('.present-bar__follow input')!

/** Presents John 3:16, then forgets the calls made so far. */
async function presentJohn316(api: Api) {
  await show('jn 3:16')
  await click(button('Present ▶'))
  api.present.mockClear()
}

/** Everything a user might do privately. */
async function studyPrivately() {
  await show('ps 23')
  await clickWord('19.23.1')
  expect(find('.strongs-panel')!.textContent).toContain('G2316')
  await click(button('Next chapter'))
  await click(find('[data-book="1"]'))
  await click(find('[data-verse="2"]'))
  await click(find('[data-number="1.1.3"]'), { ctrlKey: true })
  await type('.search__input', 'still waters')
  await click(find('.search-hit'))
  await click(button('Selected verses'))
  await click(find('.passages .icon-btn'))
  await click(button('▸ Lists'))
  await click(button('Recent'))
  await click([...document.querySelectorAll<HTMLElement>('.selectable button')].find(b => b.textContent === 'ps 23'))
  await click(find('.strongs-panel__display input'))
  await press('=', { ctrlKey: true })
  await press('PageDown')
  await press('Escape')
}

describe('before presenting', () => {
  it('opens no display and sends it nothing', async () => {
    const api = await openStudyWindow()
    await studyPrivately()
    await press('Enter', { ctrlKey: true })
    await press('b')
    expect(api.startPresenting).not.toHaveBeenCalled()
    expect(api.present).not.toHaveBeenCalled()
    expect(find('.present-bar')).toBeNull()
    expect(find('[aria-label="Display"]')).toBeNull()
  })
})

describe('with Follow off', () => {
  it('sends the selected verses before opening the display', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(sentLabels(api)).toEqual(['John 3:16'])
    expect(api.present.mock.invocationCallOrder[0]).toBeLessThan(api.startPresenting.mock.invocationCallOrder[0])
    expect(bar()).toBe('On display: John 3:16')
    expect(button('Present ▶')).toBeUndefined()
  })

  it('never changes the display while the user reads, searches and selects', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await studyPrivately()
    expect(api.present).not.toHaveBeenCalled()
    expect(api.scroll).not.toHaveBeenCalled()
    expect(api.setStyles).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })

  it('sends on request, and shows when there is something to send', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    expect(button('Send to display')!.className).toBe('btn')
    await show('ps 23')
    expect(button('Send to display')!.className).toBe('btn btn--primary')
    await click(button('Send to display'))
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(button('Send to display')!.className).toBe('btn')
  })

  it('sends with Ctrl+Enter from the verse box without submitting what is typed there', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await type(VERSE_BOX, 'gen 1:1')
    await press('Enter', { ctrlKey: true }, find(VERSE_BOX)!)
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(passages()).toEqual(['Psalms 23'])
  })

  it('empties the display when nothing is selected', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await press('Escape')
    await press('Enter', { ctrlKey: true })
    expect(sentLabels(api)).toEqual([])
    expect(bar()).toBe('On display: nothing')
  })

  it('stays blank when new verses are sent', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    ;(document.activeElement as HTMLElement).blur()
    await press('b')
    expect(lastSent(api).blank).toBe(true)
    await show('ps 23')
    await click(button('Send to display'))
    expect(lastSent(api)).toMatchObject({ blank: true, groups: [{ label: 'Psalms 23' }] })
    await click(button('Unblank'))
    expect(lastSent(api).blank).toBe(false)
  })
})

describe('highlights', () => {
  it('reach the display when their verses are on it, without sending the selection', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await click(button('Go to Psalms 23'))
    await dragWord('19.23.1')
    await click(button('Apply color'))
    expect(api.addHighlights).toHaveBeenCalledWith([{ bookId: 19, chapter: 23, verse: 1, start: 0, end: 3 }], '#ffd84a')
    expect(sentLabels(api)).toEqual(['John 3:16'])
  })

  it('leave the display as it was when its verses cannot be reloaded', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await dragWord('43.3.16')
    api.loadGroups.mockRejectedValue(new Error('disk gone'))
    await click(button('Remove highlight'))
    expect(api.removeHighlights).toHaveBeenCalled()
    expect(api.present).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })
})

describe("Strong's", () => {
  it('goes to the display at the next send, only when Show on display is ticked', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await clickWord('43.3.16')
    expect(button('Send to display')!.className).toBe('btn')
    await click(find('.strongs-panel__display input'))
    expect(api.present).not.toHaveBeenCalled()
    expect(button('Send to display')!.className).toBe('btn btn--primary')
    await click(button('Send to display'))
    expect(lastSent(api).strongs).toMatchObject({ entry: { id: 'G2316' }, mark: { bookId: 43, chapter: 3, verse: 16, start: 0, end: 3 } })
  })

  it('goes to the display at once with Follow on', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    await click(find('.strongs-panel__display input'))
    await clickWord('43.3.16')
    expect(lastSent(api).strongs).toMatchObject({ entry: { id: 'G2316' } })
  })
})

describe('with Follow on', () => {
  it('sends the selection at once, then every change, including clearing it', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await show('ps 23')
    await click(follow())
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(button('Send to display')!.disabled).toBe(true)
    await show('gen 1:1')
    expect(sentLabels(api)).toEqual(['Genesis 1:1'])
    await press('Escape')
    expect(sentLabels(api)).toEqual([])
  })

  it('still keeps reading other chapters private', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    api.present.mockClear()
    await click(button('Next chapter'))
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('ending', () => {
  it('stops, and starts again unblanked with Follow off', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    await click(button('Blank'))
    await click(button('Stop'))
    expect(api.stopPresenting).toHaveBeenCalled()
    expect(find('.present-bar')).toBeNull()
    await click(button('Present ▶'))
    expect(follow().checked).toBe(false)
    expect(lastSent(api).blank).toBe(false)
  })

  it('notices when the display window is closed', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await settle(() => api.onPresentingEnded.mock.calls[0][0]())
    expect(find('.present-bar')).toBeNull()
    expect(api.stopPresenting).not.toHaveBeenCalled()
  })
})

describe('usePresenting.refresh', () => {
  it('reloads only what is on the display, unless something newer was sent', async () => {
    const { renderHook } = await import('../helpers/renderHook')
    const { fakeControlApi, COUNTS } = await import('../helpers/fakeControlApi')
    const { usePresenting } = await import('../../src/renderer/src/control/usePresenting')
    const { parseReferences } = await import('../../src/shared/parser')
    const { createIndex } = await import('../../src/shared/bibleIndex')
    const shownFor = (text: string) => {
      const refs: RefGroup[] = parseReferences(text, createIndex(COUNTS)).groups
      return { passages: refs, groups: fakeGroups(refs), strongs: null }
    }
    const waiting: (() => void)[] = []
    const api = fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    let next = shownFor('jn 3:16')
    const h = renderHook(() => usePresenting(next))
    await settle(() => h.current.start())
    next = shownFor('ps 23') // selected, but not sent
    await settle(() => void h.current.refresh())
    await settle(() => waiting[0]())
    expect(sentLabels(api)).toEqual(['John 3:16'])

    await settle(() => h.current.toggleBlank()) // re-renders with the new selection
    await settle(() => void h.current.refresh())
    await settle(() => h.current.send())
    await settle(() => waiting[1]())
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    h.unmount()
  })
})
