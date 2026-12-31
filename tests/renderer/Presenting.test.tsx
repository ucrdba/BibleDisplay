// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { DisplayGroup, DisplayState, RefGroup } from '../../src/shared/types'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, dragWord, find, openStudyWindow, passages, press, show, type, VERSE_BOX } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

// Follow is ticked by default, so these tests start with it off, as a user who unticked it would.
const FOLLOW_OFF = { follow: false, setFollow: () => {} }
const openWith = (overrides: Partial<ControlApi> = {}) =>
  openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, follow: false }), ...overrides })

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

/** G2316 points on to G25, so the Strong's panel has a link to follow and a Back to return with. */
const linkedEntries: Partial<ControlApi> = {
  getStrongsEntry: async (id: string) => ({
    id, lemma: 'x', xlit: 'theos', pron: '', derivation: '', definition: id === 'G2316' ? 'see G25' : `about ${id}`, kjvDef: '',
  }),
}

const doubleClick = (el: HTMLElement | null) =>
  settle(() => el!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))

/** Everything a user might do privately. */
async function studyPrivately() {
  await show('ps 23')
  await click(find('.strongs-panel__display input')) // so the lookups below are ticked for the display
  await clickWord('19.23.1')
  expect(find('.strongs-panel')!.textContent).toContain('G2316')
  await click(find('.strongs-ref'))
  await click(find('.strongs-panel__back'))
  await click(button('Next chapter'))
  await click(find('[data-book="1"]'))
  await doubleClick(find('[data-chapter="2"]'))
  await click(button('Go to Genesis 2'))
  await click(find('[data-verse="2"]'))
  await click(find('[data-number="1.2.3"]'), { ctrlKey: true })
  await type('.search__input', 'still waters')
  await click(find('.search-hit'))
  await click(button('Selected verses'))
  await click(find('.passages .icon-btn'))
  await click(button('▸ My Work'))
  await click(button('Recent'))
  await click([...document.querySelectorAll<HTMLElement>('.selectable button')].find(b => b.textContent === 'ps 23'))
  await click(find('.strongs-panel__display input'))
  await press('=', { ctrlKey: true })
  await press('PageDown')
  ;(document.activeElement as HTMLElement).blur()
  for (const key of ['Home', 'End', 'ArrowDown', 'ArrowUp']) await press(key)
  await press('Escape')
}

describe('before presenting', () => {
  it('opens no display and sends it nothing', async () => {
    const api = await openWith(linkedEntries)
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
    const api = await openWith()
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(sentLabels(api)).toEqual(['John 3:16'])
    expect(api.present.mock.invocationCallOrder[0]).toBeLessThan(api.startPresenting.mock.invocationCallOrder[0])
    expect(bar()).toBe('On display: John 3:16')
    expect(button('Present ▶')).toBeUndefined()
  })

  it('never changes the display while the user reads, searches and selects', async () => {
    const api = await openWith(linkedEntries)
    await presentJohn316(api)
    await studyPrivately()
    expect(api.present).not.toHaveBeenCalled()
    expect(api.scroll).not.toHaveBeenCalled()
    expect(api.setStyles).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })

  it('sends on request, and shows when there is something to send', async () => {
    const api = await openWith()
    await presentJohn316(api)
    expect(button('Send to display')!.className).toBe('btn')
    await show('ps 23')
    expect(button('Send to display')!.className).toBe('btn btn--primary')
    await click(button('Send to display'))
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(button('Send to display')!.className).toBe('btn')
  })

  it('sends with Ctrl+Enter from the verse box without submitting what is typed there', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await show('ps 23')
    await type(VERSE_BOX, 'gen 1:1')
    await press('Enter', { ctrlKey: true }, find(VERSE_BOX)!)
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(passages()).toEqual(['Psalms 23'])
  })

  it('empties the display when nothing is selected', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await press('Escape')
    await press('Enter', { ctrlKey: true })
    expect(sentLabels(api)).toEqual([])
    expect(bar()).toBe('On display: nothing')
  })

  it('stays blank when new verses are sent', async () => {
    const api = await openWith()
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
  it('are not sent with an unsent selection', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await show('ps 23')
    await click(button('Go to Psalms 23'))
    await dragWord('19.23.1')
    await click(button('Apply color'))
    expect(api.addHighlights).toHaveBeenCalledWith([{ bookId: 19, chapter: 23, verse: 1, start: 0, end: 3 }], '#ffd84a')
    expect(api.present).toHaveBeenCalled() // the reload of John 3:16, which is what is on the display
    expect(sentLabels(api)).toEqual(['John 3:16'])
  })

  it('reach the display when their verses are on it', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await dragWord('43.3.16')
    const highlight = { id: 1, start: 0, end: 3, color: '#ffd84a' }
    api.loadGroups.mockImplementation(async (groups: RefGroup[]) =>
      fakeGroups(groups).map(g => ({ ...g, verses: g.verses.map(v => ({ ...v, highlights: [highlight] })) })),
    )
    await click(button('Apply color'))
    expect(api.present).toHaveBeenCalledTimes(1)
    expect(lastSent(api).groups[0].verses[0].highlights).toEqual([highlight])
    expect(sentLabels(api)).toEqual(['John 3:16'])
  })

  it('leave the display as it was when its verses cannot be reloaded', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await dragWord('43.3.16')
    api.loadGroups.mockRejectedValue(new Error('disk gone'))
    await click(button('Remove all'))
    expect(api.removeHighlights).toHaveBeenCalled()
    expect(api.present).not.toHaveBeenCalled()
    expect(bar()).toBe('On display: John 3:16')
  })
})

describe("Strong's", () => {
  it('goes to the display at the next send, only when Show on display is ticked', async () => {
    const api = await openWith()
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
    const api = await openWith()
    await presentJohn316(api)
    await click(follow())
    await click(find('.strongs-panel__display input'))
    await clickWord('43.3.16')
    expect(lastSent(api).strongs).toMatchObject({ entry: { id: 'G2316' } })
  })
})

describe('with Follow on', () => {
  it('sends the selection at once, then every change, including clearing it', async () => {
    const api = await openWith()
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
    const api = await openWith()
    await presentJohn316(api)
    await click(follow())
    api.present.mockClear()
    await click(button('Next chapter'))
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('Esc with dragged words', () => {
  const toolbar = () => find('[aria-label="Highlight selected words"]')

  it('only drops the words: the selection and the live display stay, and the next Esc clears', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await click(follow())
    api.present.mockClear()
    await dragWord('43.3.16')
    expect(toolbar()).not.toBeNull()
    await press('Escape')
    expect(toolbar()).toBeNull()
    expect(window.getSelection()!.rangeCount).toBe(0)
    expect(passages()).toEqual(['John 3:16'])
    expect(api.present).not.toHaveBeenCalled()
    await press('Escape')
    expect(passages()).toEqual([])
    expect(sentLabels(api)).toEqual([])
  })

  it('also from inside the verse box, which keeps its text', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await click(follow())
    api.present.mockClear()
    await dragWord('43.3.16')
    await press('Escape', {}, find(VERSE_BOX)!)
    expect(toolbar()).toBeNull()
    expect(find<HTMLInputElement>(VERSE_BOX)!.value).toBe('jn 3:16')
    expect(passages()).toEqual(['John 3:16'])
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('ending', () => {
  it('stops, and starts again unblanked, with Follow as it was', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await click(follow())
    await click(button('Blank'))
    await click(button('Stop'))
    expect(api.stopPresenting).toHaveBeenCalled()
    expect(find('.present-bar')).toBeNull()
    await click(button('Present ▶'))
    expect(follow().checked).toBe(true)
    expect(lastSent(api).blank).toBe(false)
  })

  it('starts again with Follow off when it was off', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await click(button('Stop'))
    await click(button('Present ▶'))
    expect(follow().checked).toBe(false)
  })

  it('notices when the display window is closed', async () => {
    const api = await openWith()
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
      return { passages: refs, groups: fakeGroups(refs), strongs: null, map: null }
    }
    const waiting: (() => void)[] = []
    const api = fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    let next = shownFor('jn 3:16')
    const h = renderHook(() => usePresenting(next, FOLLOW_OFF))
    await settle(() => h.current.start())
    next = shownFor('ps 23') // selected, but not sent
    api.present.mockClear()
    await settle(() => void h.current.refresh())
    await settle(() => waiting[0]())
    expect(api.present).toHaveBeenCalledTimes(1)
    expect(sentLabels(api)).toEqual(['John 3:16'])

    await settle(() => h.current.toggleBlank()) // re-renders with the new selection
    api.present.mockClear()
    await settle(() => void h.current.refresh())
    await settle(() => h.current.send()) // sent while the refresh is loading
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    await settle(() => waiting[1]()) // the refresh's now stale load is dropped, and it loads again for Psalms 23
    expect(api.present).toHaveBeenCalledTimes(1)
    expect(waiting).toHaveLength(3)
    await settle(() => waiting[2]())
    expect(api.present).toHaveBeenCalledTimes(2)
    expect(sentLabels(api)).toEqual(['Psalms 23'])
    expect(lastSent(api).blank).toBe(true)
    h.unmount()
  })

  it('does nothing once presenting has ended', async () => {
    const { renderHook } = await import('../helpers/renderHook')
    const { fakeControlApi, COUNTS } = await import('../helpers/fakeControlApi')
    const { usePresenting } = await import('../../src/renderer/src/control/usePresenting')
    const { parseReferences } = await import('../../src/shared/parser')
    const { createIndex } = await import('../../src/shared/bibleIndex')
    const refs: RefGroup[] = parseReferences('jn 3:16', createIndex(COUNTS)).groups
    const waiting: (() => void)[] = []
    const api = fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    const next = { passages: refs, groups: fakeGroups(refs), strongs: null, map: null }
    const h = renderHook(() => usePresenting(next, FOLLOW_OFF))
    await settle(() => h.current.start())
    api.present.mockClear()
    await settle(() => void h.current.refresh())
    await settle(() => h.current.stop())
    await settle(() => waiting[0]())
    expect(api.present).not.toHaveBeenCalled()
    h.unmount()
  })

  it('ends presenting when the display window cannot be opened, unless it was started again since', async () => {
    const { renderHook } = await import('../helpers/renderHook')
    const { fakeControlApi } = await import('../helpers/fakeControlApi')
    const { usePresenting } = await import('../../src/renderer/src/control/usePresenting')
    const failures: ((e: Error) => void)[] = []
    fakeControlApi({ startPresenting: () => new Promise<void>((_, reject) => failures.push(reject)) })
    const h = renderHook(() => usePresenting({ passages: [], groups: [], strongs: null, map: null }, FOLLOW_OFF))
    await settle(() => h.current.start())
    expect(h.current.presenting).toBe(true)
    await settle(() => failures[0](new Error('no window')))
    expect(h.current.presenting).toBe(false)

    await settle(() => h.current.start())
    await settle(() => h.current.stop())
    await settle(() => h.current.start())
    await settle(() => failures[1](new Error('too late')))
    expect(h.current.presenting).toBe(true)
    h.unmount()
  })
})

describe('the display preview', () => {
  const position = () => find('.preview .display-layout__verses')!.scrollTop

  it('starts at the top for each new display window', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await settle(() => (api.onScrollPos.mock.calls[0] as unknown as [(top: number) => void])[0](120))
    expect(position()).toBe(120)
    await click(button('Stop'))
    await click(button('Present ▶'))
    expect(position()).toBe(0)
  })
})

describe('shortcuts and the bar', () => {
  it('sends with Ctrl+Enter from the search box', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await show('ps 23')
    await press('f', { ctrlKey: true })
    await press('Enter', { ctrlKey: true }, find('.search__input')!)
    expect(sentLabels(api)).toEqual(['Psalms 23'])
  })

  it('ignores Ctrl+Enter and B while the Text style window is open', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await show('ps 23')
    await click(button('Text style'))
    ;(document.activeElement as HTMLElement).blur()
    await press('Enter', { ctrlKey: true })
    await press('b')
    expect(api.present).not.toHaveBeenCalled()
  })

  it('scrolls and resizes the display from the bar', async () => {
    const api = await openWith()
    await presentJohn316(api)
    await click(button('Scroll the display down'))
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'pageDown' })
    await click(button('Scroll the display up'))
    expect(api.scroll).toHaveBeenLastCalledWith({ kind: 'pageUp' })
    await click(button('Bigger text on the display'))
    expect(api.setStyles).toHaveBeenLastCalledWith(expect.objectContaining({ scale: expect.any(Number) }))
    const bigger = (api.setStyles.mock.lastCall as unknown as [{ scale: number }])[0].scale
    await click(button('Smaller text on the display'))
    expect((api.setStyles.mock.lastCall as unknown as [{ scale: number }])[0].scale).toBeLessThan(bigger)
  })
})

describe('the monitor list next to Present', () => {
  const monitors = [
    { id: 1, label: 'Monitor 1 — 2560×1440 (this screen)', primary: true },
    { id: 7, label: 'Monitor 2 — 2880×1620', primary: false },
    { id: 9, label: 'Monitor 3 — 2880×1620', primary: false },
  ]
  const info = (list: typeof monitors) => ({
    getDisplayInfo: async () => ({
      width: 1920, height: 1080, secondMonitor: list.length > 1, monitors: list, chosenMonitorId: 7, activeMonitorId: null,
    }),
  })
  const list = () => find<HTMLSelectElement>('.toolbar select')

  it('chooses any monitor, before and while presenting', async () => {
    const api = await openWith(info(monitors))
    expect([...list()!.options].map(o => o.value)).toEqual(['auto', '1', '7', '9'])
    expect(list()!.value).toBe('7')
    await choose('9')
    expect(api.setDisplayMonitor).toHaveBeenLastCalledWith(9)
    await presentJohn316(api)
    await choose('auto')
    expect(api.setDisplayMonitor).toHaveBeenLastCalledWith(null)
    // Moving the display sends nothing new to it, and B works straight away.
    expect(api.present).not.toHaveBeenCalled()
    expect(document.activeElement).not.toBe(list())
  })

  it('is left out with only one monitor', async () => {
    await openWith(info(monitors.slice(0, 1)))
    expect(list()).toBeNull()
  })

  const choose = (value: string) =>
    settle(() => {
      const el = list()!
      el.focus()
      el.value = value
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
})

describe('Follow is a saved setting', () => {
  it('starts ticked with the default settings', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    expect(follow().checked).toBe(true)
    expect(button('Send to display')!.disabled).toBe(true)
  })

  it('saves the choice when it is ticked or unticked', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(follow())
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ follow: false }))
    await click(follow())
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ follow: true }))
  })

  it('keeps a remembered choice of Follow off, and sends nothing before presenting', async () => {
    const api = await openWith()
    await show('jn 3:16')
    expect(api.present).not.toHaveBeenCalled()
    await click(button('Present ▶'))
    expect(follow().checked).toBe(false)
  })

  it('sends nothing before presenting, even with Follow ticked', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    expect(api.present).not.toHaveBeenCalled()
  })
})

describe('Shift+Esc', () => {
  const box = () => find<HTMLInputElement>(VERSE_BOX)!
  const atItsEnd = () => [document.activeElement === box(), box().selectionStart, box().selectionEnd]

  it('goes to the end of the verse box, with its text, the verses and the display as they were', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    box().blur()
    await press('Escape', { shiftKey: true })
    expect(box().value).toBe('jn 3:16')
    expect(atItsEnd()).toEqual([true, 7, 7])
    expect(passages()).toEqual(['John 3:16'])
    expect(api.present).not.toHaveBeenCalled()
    await show('jn 3:16, ps 23')
    expect(sentLabels(api)).toEqual(['John 3:16', 'Psalms 23'])
  })
  it('keeps dragged words, and is not the first of two Escs', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    box().blur()
    await press('Escape', { shiftKey: true })
    box().blur()
    await press('Escape')
    expect(passages()).toEqual([])
    expect(document.activeElement).not.toBe(box())
  })
  it('leaves the words in Search', async () => {
    await openStudyWindow()
    await show('jn 3:16')
    await type('.search__input', 'still waters')
    find('.search__input')!.focus()
    await press('Escape', { shiftKey: true }, find('.search__input')!)
    expect(find<HTMLInputElement>('.search__input')!.value).toBe('still waters')
    expect(atItsEnd()).toEqual([true, 7, 7])
  })
  it('comes back from the teacher view', async () => {
    const api = await openStudyWindow()
    await presentJohn316(api)
    await click(button('Teacher view'))
    await press('Escape', { shiftKey: true })
    expect(find('[aria-label="Teacher view"]')).toBeNull()
    expect(atItsEnd()).toEqual([true, 7, 7])
    expect(api.present).not.toHaveBeenCalled()
  })
})
