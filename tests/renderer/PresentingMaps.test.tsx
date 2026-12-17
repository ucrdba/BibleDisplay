// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { DisplayState } from '../../src/shared/types'
import { ACTS_13, SAMPLE_MAPS, sizedResizeObserver } from '../helpers/fakeMaps'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

// settle() does not wait for a promise its action returns, so real time is waited here.
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)) })

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const withMaps: Partial<ControlApi> = { getMapCatalog: async () => SAMPLE_MAPS }
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const bar = () => find('.present-bar__shown')!.title
const tab = (i: number) => all('.reading-tabs [role="tab"]')[i]
const mapItem = (title: string) => all('.maps__all .maps__item').find(b => b.textContent?.startsWith(title))
const viewer = () => find('.map-viewer')!

async function open(overrides: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({
    ...withMaps,
    // Follow is ticked by default, so these tests start with it off, as a user who unticked it would.
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, follow: false }),
    ...overrides,
  })
  // The map viewer measures itself as 800 x 600.
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(800, 600) })
  return api
}

async function openMap(title: string) {
  await click(mapItem(title))
  await click(button('Open'))
}

async function drag() {
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })))
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 160, clientY: 120 })))
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointerup', { bubbles: true })))
}

describe('maps and the display', () => {
  it('with Follow off, nothing done with maps reaches the display', async () => {
    const api = await open()
    await show('jn 3:16')
    await click(button('Present ▶'))
    api.present.mockClear()
    await openMap('Acts 13')
    await click(button('Zoom in'))
    await drag()
    await click(tab(0))
    await click(tab(1))
    await press('Escape')
    await openMap("Paul's Journeys")
    await click(button('Close map'))
    expect(api.present).not.toHaveBeenCalled()
  })

  it('Send sends the map as it is seen when the map is in front, and the verses when the text is', async () => {
    const api = await open()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await openMap('Acts 13')
    await click(button('Zoom in'))
    await click(button('Send to display'))
    const sent = lastSent(api)
    expect(sent).toMatchObject({ groups: [], strongs: null, blank: false, map: { id: ACTS_13.id, title: 'Acts 13', credit: ACTS_13.credit } })
    expect(sent.map!.view.w).toBeCloseTo(1 / 1.5)
    expect(bar()).toBe('Map: Acts 13')
    await click(tab(0))
    await click(button('Send to display'))
    expect(lastSent(api)).toMatchObject({ map: null, groups: [{ label: 'John 3:16' }] })
    expect(bar()).toBe('John 3:16')
  })

  it('Present starts with what is in front', async () => {
    const api = await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    expect(lastSent(api).map).toMatchObject({ id: ACTS_13.id, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } })
  })

  it('Send is highlighted when the view differs from the display', async () => {
    await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    const send = () => button('Send to display')!
    expect(send().className).not.toContain('btn--primary')
    await click(button('Zoom in'))
    expect(send().className).toContain('btn--primary')
  })

  it('with Follow on, the display follows the map at most every 100 ms, and the tab in front', async () => {
    const api = await open()
    await show('jn 3:16')
    await openMap('Acts 13')
    await click(button('Present ▶'))
    await click(find('.present-bar__follow input'))
    // The clock is faked from here, so how long the clicks take cannot matter. The helpers wait on real timers, so the zooms use plain act.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      const zoomIn = () => act(() => { button('Zoom in')!.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
      const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
      // Let the send made by ticking Follow age past the 100 ms limit.
      await advance(150)
      api.present.mockClear()
      await zoomIn()
      await zoomIn()
      await zoomIn()
      expect(api.present).toHaveBeenCalledTimes(1)
      await advance(99)
      expect(api.present).toHaveBeenCalledTimes(1)
      await advance(1)
      expect(api.present).toHaveBeenCalledTimes(2)
      expect(lastSent(api).map!.view.w).toBeCloseTo(1 / 1.5 ** 3)
    } finally {
      vi.useRealTimers()
    }
    await click(tab(0))
    await wait(150)
    expect(lastSent(api)).toMatchObject({ map: null, groups: [{ label: 'John 3:16' }] })
  })

  describe.each([
    ['Follow is turned off', async () => click(find('.present-bar__follow input'))],
    ['Stop is pressed', async () => click(button('Stop'))],
  ])('when %s with a map send pending', (_name, act) => {
    it('nothing more is sent', async () => {
      const api = await open()
      await openMap('Acts 13')
      await click(button('Present ▶'))
      await click(find('.present-bar__follow input'))
      await wait(150)
      await click(button('Zoom in'))
      await click(button('Zoom in'))
      api.present.mockClear()
      await act()
      await wait(150)
      expect(api.present).not.toHaveBeenCalled()
    })
  })

  it('Show on display opens the map and sends it, and is offered only while presenting', async () => {
    const api = await open()
    await click(mapItem('Acts 13'))
    expect(button('Show on display')).toBeUndefined()
    await click(button('Present ▶'))
    await click(button('Show on display'))
    expect(lastSent(api).map).toMatchObject({ id: ACTS_13.id })
    expect(tab(1).getAttribute('aria-selected')).toBe('true')
  })

  it('disables scrolling and text size while a map is on the display; Blank keeps the map', async () => {
    const api = await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    for (const title of ['Scroll the display up', 'Scroll the display down', 'Smaller text on the display', 'Bigger text on the display']) {
      expect(button(title)!.disabled).toBe(true)
    }
    await click(button('Blank'))
    expect(lastSent(api)).toMatchObject({ blank: true, map: { id: ACTS_13.id } })
    expect(bar()).toBe('Map: Acts 13 (blank)')
  })
})
