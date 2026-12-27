// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, openStudyWindow, press, show, title, type } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const labels = (api: Api) => lastSent(api).columns?.accounts.map(a => a.label)
const section = () => find('section[aria-label="Harmony"]')!
const tabs = () => all('.reading-tabs [role="tab"]')
const accounts = () => all('.harmony-view__account').map(a => a.getAttribute('aria-label'))
const tick = (name: string) => [...document.querySelectorAll('.harmony-view__ticks label')].find(l => l.textContent === name)!.querySelector('input')!
const inList = (name: string) => all('.harmony .maps__all .maps__item').find(b => b.textContent?.startsWith(name))
const FOUR = ['Matthew 14:13-21', 'Mark 6:30-44', 'Luke 9:10-17', 'John 6:1-13']

async function open(overrides: Partial<ControlApi> = {}, follow = false) {
  const api = await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, follow }), ...overrides })
  if (!find('.harmony')) await click(section().querySelector<HTMLElement>('.section__head button'))
  return api
}
async function openEvent(name: string) {
  await click(inList(name))
  await click([...section().querySelectorAll('button')].find(b => b.textContent === 'Open'))
  await settle()
}

describe('the Harmony section', () => {
  it('lists the life of Christ in order, the open chapter first, and searches it', async () => {
    await open()
    expect(all('.harmony .maps__all .maps__heading').map(h => h.textContent)).toHaveLength(14)
    expect(find('.harmony__chapter')).toBeNull()
    await show('mk 6:38')
    expect(find('.harmony__chapter')!.textContent).toContain('For Mark 6')
    expect(find('.harmony__chapter')!.textContent).toContain('Feeding the five thousand Mt Mk Lk Jn')
    await type('.harmony input', 'jn 3:16')
    expect(all('.harmony .maps__all .harmony__name').map(n => n.textContent)).toEqual(['Nicodemus'])
    await type('.harmony input', 'zebra')
    expect(section().textContent).toContain('No events match “zebra”.')
    expect(section().textContent).toContain('A. T. Robertson')
  })
})

describe('the Harmony tab', () => {
  it('puts the accounts side by side, remembers the event, and goes on to the next', async () => {
    const api = await open()
    await openEvent('Feeding the five thousand')
    expect(tabs().map(t => [t.textContent, t.getAttribute('aria-selected')])).toEqual([['Genesis 1', 'false'], ['Harmony: Feeding the five thousand', 'true']])
    expect(accounts()).toEqual(FOUR)
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ harmony: '72', front: 'harmony' }))
    await click(button('Next event ›'))
    await settle()
    expect(find('.harmony-view__title')!.textContent).toBe('The people want to make Jesus a king')
    expect(find('.harmony .maps__all .is-selected')!.textContent).toContain('The people want to make Jesus a king')
    await click(find('[aria-label="Close harmony"]'))
    expect(tabs()).toEqual([])
    expect(title()).toBe('Genesis 1')
  })
  it('hides an account, but never the last, and shows them all again in another event', async () => {
    await open()
    await openEvent('Feeding the five thousand')
    for (const name of ['Matthew', 'Mark', 'Luke']) await click(tick(name))
    expect(accounts()).toEqual(['John 6:1-13'])
    expect(tick('John').disabled).toBe(true)
    await click(button('‹ Previous event'))
    await settle()
    expect(accounts()).toHaveLength(3)
  })
  it('opens from a verse, looks up a word, and opens an account in the text', async () => {
    const api = await open()
    await show('mk 6:38')
    await settle(() =>
      find('.reading [data-verse-key="41.6.38"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    await click(all('[role="menuitem"]').find(i => i.textContent === 'Show in harmony'))
    await settle()
    expect(accounts()).toEqual(FOUR)
    await clickWord('42.9.10')
    expect(api.getStrongsEntry).toHaveBeenCalledWith('G2316')
    await click(all('.harmony-view__account .link-btn').find(b => b.textContent === 'Luke 9:10-17'))
    expect(title()).toBe('Luke 9')
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })
  it('has no Show in harmony for a verse outside it', async () => {
    await open()
    await settle(() =>
      find('.reading [data-verse-key="1.1.1"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    expect(all('[role="menuitem"]').map(i => i.textContent)).not.toContain('Show in harmony')
  })
  it('says so when the accounts cannot be loaded, and tries again', async () => {
    let bad = false
    const loadGroups = vi.fn(async (g: RefGroup[]) => {
      if (bad) throw new Error('no')
      return fakeGroups(g)
    })
    await open({ loadGroups })
    bad = true
    await openEvent('Feeding the five thousand')
    expect(find('.harmony-view [role="alert"]')!.textContent).toContain("Couldn't load the accounts.")
    bad = false
    await click(button('Retry'))
    await settle()
    expect(accounts()).toEqual(FOUR)
  })
  it('adds the ticked accounts to the lesson, in order, also after a step being taught', async () => {
    const api = await open()
    await openEvent('Feeding the five thousand')
    await click(tick('Mark'))
    await click(button('Add to lesson'))
    const texts = () => (api.setLesson.mock.lastCall as unknown as [{ lesson: { steps: { text: string }[] } }])[0].lesson.steps.map(s => s.text)
    const three = ['Mat 14:13-21', 'Luk 9:10-17', 'Joh 6:1-13']
    expect(texts()).toEqual(three)
    // The first step is being taught: more go in after it.
    await click(find('section[aria-label="My Work"] .section__head button'))
    await click(all('.lesson-step__open')[0])
    await click(tabs()[1])
    await click(button('Add to lesson'))
    expect(texts()).toEqual([three[0], ...three, three[1], three[2]])
    await press('Escape')
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true')
  })
})

describe('the harmony on the display', () => {
  it('goes up only when it is sent, with the ticked accounts', async () => {
    const api = await open()
    await show('gen 1:1')
    await click(button('Present ▶'))
    api.present.mockClear()
    await openEvent('Feeding the five thousand')
    await click(tick('Luke'))
    expect(api.present).not.toHaveBeenCalled()
    await press('Enter', { ctrlKey: true })
    expect(labels(api)).toEqual(['Matthew 14:13-21', 'Mark 6:30-44', 'John 6:1-13'])
    expect(lastSent(api).groups).toHaveLength(3)
    expect(find('.present-bar__shown')!.title).toContain('Harmony: Feeding the five thousand')
  })
  it('with Follow goes at once, and nothing shows between two events', async () => {
    const waiting: (() => void)[] = []
    let slow = false
    const loadGroups = vi.fn(async (g: RefGroup[]) => {
      if (slow) await new Promise<void>(r => waiting.push(r))
      return fakeGroups(g)
    })
    const api = await open({ loadGroups }, true)
    await show('gen 1:1')
    await click(button('Present ▶'))
    await openEvent('Feeding the five thousand')
    expect(labels(api)).toEqual(FOUR)
    api.present.mockClear()
    slow = true
    await click(button('Next event ›'))
    expect(api.present).not.toHaveBeenCalled()
    await settle(() => waiting.forEach(r => r()))
    expect(lastSent(api).columns!.title).toBe('The people want to make Jesus a king')
    expect(api.present).toHaveBeenCalledTimes(1)
  })
  it('Show on display opens and sends it in one step', async () => {
    const api = await open()
    await click(button('Present ▶'))
    await click(inList('Nicodemus'))
    await click(button('Show on display'))
    await settle()
    expect(labels(api)).toEqual(['John 2:23-3:21'])
    expect(accounts()).toEqual(['John 2:23-3:21'])
  })
})
