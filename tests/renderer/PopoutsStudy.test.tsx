// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emptyPopouts, openFlags } from '../../src/shared/popouts'
import { stubWindowOpen } from '../helpers/fakePopouts'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show } from '../helpers/studyWindow'

const searchState = vi.hoisted(() => ({ status: 'done', total: 0, hits: [], note: null, retry: (() => {}) as () => void }))
vi.mock('../../src/renderer/src/control/useSearch', () => ({ useSearch: () => searchState }))

afterEach(() => {
  closeStudyWindow()
  Object.assign(searchState, { status: 'done', retry: () => {} })
})

const popButton = (title: string) => all('button').find(b => b.getAttribute('aria-label') === `Pop out ${title}`)
/** A button on a popped-out section's strip (the toolbar has a Show button too). */
const stripButton = (title: string, label: string) =>
  [...find(`section[aria-label="${title}"]`)!.querySelectorAll('button')].find(b => b.textContent === label)

describe('pop-out windows in the study window', () => {
  it('offers every section of both columns', async () => {
    stubWindowOpen()
    await openStudyWindow()
    for (const title of ['Browse', 'Search', 'My Work', "Strong's", 'Cross-references', 'Commentary']) {
      expect(popButton(title), title).toBeDefined()
    }
  })

  it('moves a section into its own window and back', async () => {
    const windows = stubWindowOpen()
    const api = await openStudyWindow()
    await click(popButton('Commentary'))
    const win = windows.byName('popout:commentary')!
    expect(win.win.document.querySelector('section[aria-label="Commentary"] .section__body')).not.toBeNull()
    expect(find('section[aria-label="Commentary"]')!.textContent).toContain('In its own window')
    expect(api.setPopoutOpen).toHaveBeenLastCalledWith('commentary', true)
    await click(stripButton('Commentary', 'Show'))
    expect(api.focusPopout).toHaveBeenCalledWith('commentary')
    await click(stripButton('Commentary', 'Bring back'))
    expect(win.closed).toBe(true)
    expect(find('section[aria-label="Commentary"] .section__body')).not.toBeNull()
    expect(api.setPopoutOpen).toHaveBeenLastCalledWith('commentary', false)
  })

  it('brings a section back when the user closes its window', async () => {
    stubWindowOpen()
    const api = await openStudyWindow()
    await click(popButton('Cross-references'))
    await settle(() => api.popoutClosed('crossrefs'))
    expect(find('section[aria-label="Cross-references"] .section__body')).not.toBeNull()
    expect(api.setPopoutOpen).toHaveBeenLastCalledWith('crossrefs', false)
  })

  it('reopens the sections that were popped out', async () => {
    const windows = stubWindowOpen()
    await openStudyWindow({ getPopouts: async () => ({ ...openFlags(emptyPopouts()), strongs: true, lists: true }) })
    expect(windows.byName('popout:strongs')).toBeDefined()
    expect(windows.byName('popout:lists')).toBeDefined()
  })

  it('keeps a pop-out open when its column is folded', async () => {
    const windows = stubWindowOpen()
    await openStudyWindow()
    await click(popButton('Search'))
    await click(all('button').find(b => b.title === 'Hide Find'))
    expect(windows.byName('popout:search')).toBeDefined()
  })

  it('shows only the strips when every section of a column is out', async () => {
    stubWindowOpen()
    await openStudyWindow()
    for (const t of ['Browse', 'Search', 'My Work']) await click(popButton(t))
    const left = find('.panel--side')!
    expect(left.querySelectorAll('.section--popped')).toHaveLength(3)
    expect(left.querySelectorAll('.section__body')).toHaveLength(0)
  })

  it('keeps the section in the column and says so when no window opens', async () => {
    Object.defineProperty(window, 'open', { configurable: true, value: vi.fn(() => null) })
    await openStudyWindow()
    await click(popButton('Commentary'))
    await settle()
    expect(find('section[aria-label="Commentary"] [role="alert"]')!.textContent).toBe("Couldn't open a separate window.")
    expect(find('section[aria-label="Commentary"] .section__body')).not.toBeNull()
  })

  it('passes keys pressed in a pop-out to the study window', async () => {
    const windows = stubWindowOpen()
    await openStudyWindow()
    await click(popButton('Commentary'))
    const win = windows.byName('popout:commentary')!.win
    await settle(() => win.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', bubbles: true })))
    expect(find('.help-panel')).not.toBeNull()
  })

  it('brings the study window forward when a key in a pop-out opens Help there', async () => {
    const windows = stubWindowOpen()
    await openStudyWindow()
    await click(popButton('Commentary'))
    const focus = vi.spyOn(window, 'focus')
    const body = windows.byName('popout:commentary')!.win.document.body
    await settle(() => body.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', bubbles: true })))
    expect(focus).toHaveBeenCalled()
    expect(find('.help-panel')).not.toBeNull()
    focus.mockRestore()
  })

  it('leaves the focus in a pop-out for keys that act there or need no window', async () => {
    const windows = stubWindowOpen()
    const api = await openStudyWindow()
    await click(popButton('Search'))
    await click(popButton('Commentary'))
    const focus = vi.spyOn(window, 'focus')
    const body = windows.byName('popout:commentary')!.win.document.body
    await settle(() => body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true })))
    expect(api.focusPopout).toHaveBeenCalledWith('search')
    await settle(() => body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true })))
    expect(focus).not.toHaveBeenCalled()
    focus.mockRestore()
  })

  it('closes the Display window when presenting stops, and reopens it the next time', async () => {
    const windows = stubWindowOpen()
    const api = await openStudyWindow()
    await click(button('Present \u25b6'))
    await click(popButton('Display'))
    const first = windows.byName('popout:display')!
    await click(button('Stop'))
    expect(first.closed).toBe(true)
    expect(api.setPopoutOpen).not.toHaveBeenCalledWith('display', false)
    await click(button('Present \u25b6'))
    expect(windows.byName('popout:display')).toBeDefined()
    expect(windows.opened.filter(o => o.name === 'popout:display')).toHaveLength(2)
  })

  it('lets a text box in a pop-out take the keys it is typed into', async () => {
    const windows = stubWindowOpen()
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present \u25b6'))
    await click(popButton('Search'))
    const win = windows.byName('popout:search')!.win
    const box = win.document.querySelector<HTMLInputElement>('section[aria-label="Search"] input')!
    box.focus()
    const presentCalls = vi.mocked(api.present).mock.calls.length
    await settle(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true, cancelable: true })))
    expect(vi.mocked(api.present).mock.calls.length).toBe(presentCalls)
    expect(button('Unblank')).toBeUndefined()
  })

  it('retries loading the Bible text when a folded Search is popped out', async () => {
    stubWindowOpen()
    await openStudyWindow()
    await click(button('\u25be Search'))
    const retry = vi.fn()
    Object.assign(searchState, { status: 'unavailable', retry })
    await click(popButton('Search'))
    expect(retry).toHaveBeenCalled()
  })

  it('brings a section back into its column, opening the column', async () => {
    stubWindowOpen()
    const api = await openStudyWindow()
    await click(popButton('Commentary'))
    await click(all('button').find(b => b.title === 'Hide Study'))
    expect(find('section[aria-label="Commentary"]')).toBeNull()
    await settle(() => api.popoutClosed('commentary'))
    expect(all('button').find(b => b.title === 'Hide Study')).toBeDefined()
    expect(find('section[aria-label="Commentary"] .section__body')).not.toBeNull()
  })

  it('brings a popped-out Search to the front on Ctrl+F', async () => {
    stubWindowOpen()
    const api = await openStudyWindow()
    await click(popButton('Search'))
    await press('f', { ctrlKey: true })
    expect(api.focusPopout).toHaveBeenCalledWith('search')
    expect(find('.panel--side section[aria-label="Search"]')!.classList.contains('section--popped')).toBe(true)
  })
})
