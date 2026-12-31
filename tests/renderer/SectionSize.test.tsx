// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, click, closeStudyWindow, find, openStudyWindow } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const wheel = (el: Element, deltas: number[], ctrlKey = true) => {
  const events = deltas.map(deltaY => new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, ctrlKey }))
  return settle(() => events.forEach(e => el.dispatchEvent(e))).then(() => events)
}
const body = (name: string) => find(`section[aria-label="${name}"] .section__body`)!
const item = (label: string) => all('[role="menuitem"]').find(b => b.textContent === label) as HTMLButtonElement
const openMenu = (name: string) =>
  settle(() => {
    find(`section[aria-label="${name}"] .section__head`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  })
const lastSaved = (api: { setStudyPrefs: unknown }) => vi.mocked(api.setStudyPrefs as (p: StudyPrefs) => void).mock.lastCall![0]

describe('the size of a section', () => {
  it('follows Ctrl + wheel, a step for each notch however fast, for that section alone', async () => {
    const api = await openStudyWindow()
    const [first] = await wheel(body('Browse'), [-100, -100, -100])
    expect(first.defaultPrevented).toBe(true)
    expect(lastSaved(api).sectionSizes).toEqual({ browse: 130 })
    await wheel(body('Browse'), [100])
    expect(lastSaved(api).sectionSizes).toEqual({ browse: 120 })
    expect(lastSaved(api).text).toEqual(DEFAULT_STUDY_PREFS.text)
  })
  it('adds up the small turns of a pinch', async () => {
    const api = await openStudyWindow()
    await wheel(body('Browse'), [-10, -10])
    expect(api.setStudyPrefs).not.toHaveBeenCalled()
    await wheel(body('Browse'), [-10])
    expect(lastSaved(api).sectionSizes).toEqual({ browse: 110 })
  })
  it('leaves the wheel alone without Ctrl', async () => {
    const api = await openStudyWindow()
    const [e] = await wheel(body('Browse'), [-100], false)
    expect(e.defaultPrevented).toBe(false)
    expect(api.setStudyPrefs).not.toHaveBeenCalled()
  })
  it('is on the menu of its name, which stays open for another click', async () => {
    const api = await openStudyWindow()
    await openMenu('Browse')
    expect(all('[role="menuitem"]').map(b => b.textContent)).toEqual([
      'Larger text', 'Smaller text', 'Usual size', 'Move up', 'Move down', 'Put sections back in the usual order',
    ])
    expect(item('Usual size').disabled).toBe(true)
    await click(item('Larger text'))
    await click(item('Larger text'))
    expect(lastSaved(api).sectionSizes).toEqual({ browse: 120 })
    await click(item('Usual size'))
    expect(lastSaved(api).sectionSizes).toEqual({ browse: 100 })
    expect(find('[role="menu"]')).toBeNull()
  })
  it('stops at the largest and the smallest', async () => {
    await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, sectionSizes: { browse: 200, search: 80 } }) })
    await openMenu('Browse')
    expect([item('Larger text').disabled, item('Smaller text').disabled]).toEqual([true, false])
    await openMenu('Search')
    await settle(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
  })
  it('is above the moves in both columns', async () => {
    await openStudyWindow()
    for (const name of ['Search', 'Notes']) {
      await openMenu(name)
      expect(all('[role="menuitem"]').map(b => b.textContent)).toEqual([
        'Larger text', 'Smaller text', 'Usual size', 'Move up', 'Move down', 'Put sections back in the usual order',
      ])
      await settle(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    }
  })
  it('over the reading text changes the reading text', async () => {
    const api = await openStudyWindow()
    await wheel(find('.reading-pane__scroll')!, [-100, -100])
    expect(lastSaved(api).text.size).toBe(DEFAULT_STUDY_PREFS.text.size + 4)
    expect(lastSaved(api).sectionSizes).toEqual({})
  })
})
