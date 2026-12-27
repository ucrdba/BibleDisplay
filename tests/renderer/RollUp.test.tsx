// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FOLDED_AT_FIRST } from '../../src/shared/panels'
import { EXODUS } from '../helpers/fakeMaps'
import { button, click, closeStudyWindow, find, openStudyWindow, press, show, type } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const column = (name: 'Find' | 'Study') => (button(`Hide ${name}`) as HTMLElement).closest('aside')!
const roll = (name: 'Find' | 'Study') => column(name).querySelector<HTMLButtonElement>('.panel__roll')
const open = (name: 'Find' | 'Study') => [...column(name).querySelectorAll('.section--open')].map(s => s.getAttribute('aria-label'))
const head = (title: string) => find(`section[aria-label="${title}"] .section__head button`)

describe('rolling up a column', () => {
  it('folds every section of that column only, and opens the same ones again', async () => {
    const api = await openStudyWindow({ getMapCatalog: vi.fn(async () => [EXODUS]) })
    const [before, study] = [open('Find'), open('Study')]
    expect(before).toEqual(['Browse', 'Search'])
    expect(study.length).toBeGreaterThan(2)
    expect(roll('Study')!.textContent).toBe('Roll up all')
    await click(roll('Study'))
    expect(open('Study')).toEqual([])
    expect(open('Find')).toEqual(before)
    // Their headings are still there, and it is remembered.
    expect(head('Maps')).not.toBeNull()
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('maps', true)
    expect(roll('Study')!.textContent).toBe('Open again')
    await click(roll('Study'))
    expect(open('Study')).toEqual(study)
    expect(api.setPanelCollapsed).toHaveBeenLastCalledWith(expect.any(String), false)
    // My Work was closed before, so it stays closed.
    await click(roll('Find'))
    expect(open('Find')).toEqual([])
    await click(roll('Find'))
    expect(open('Find')).toEqual(before)
  })

  it('still lets one be opened by its heading, and can then roll up again', async () => {
    await openStudyWindow()
    await click(roll('Study'))
    await click(head('Notes'))
    expect(open('Study')).toEqual(['Notes'])
    expect(roll('Study')!.textContent).toBe('Roll up all')
    await click(roll('Study'))
    await click(roll('Study'))
    expect(open('Study')).toEqual(['Notes'])
  })

  it('opens them all when it does not know which were open', async () => {
    await openStudyWindow({ getPanelCollapsed: vi.fn(async p => p !== 'find' && p !== 'study') })
    expect(roll('Find')!.textContent).toBe('Open again')
    await click(roll('Find'))
    expect(open('Find')).toEqual(['Browse', 'Search', 'My Work'])
  })

  it('keeps the search words, and changes nothing on the display', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await type('section[aria-label="Search"] input', 'still waters')
    const times = api.present.mock.calls.length
    await click(roll('Find'))
    await click(roll('Study'))
    // The small picture of the display is a section too.
    expect(open('Study')).toEqual([])
    await click(roll('Find'))
    expect(find<HTMLInputElement>('section[aria-label="Search"] input')!.value).toBe('still waters')
    expect(api.present.mock.calls.length).toBe(times)
    ;(document.activeElement as HTMLElement).blur()
    await press('b')
    expect(api.present.mock.calls.length).toBe(times + 1)
  })

  it('is not offered while the whole column is hidden', async () => {
    await openStudyWindow()
    expect(FOLDED_AT_FIRST).toContain('lists')
    await click(button('Hide Study'))
    expect((button('Show Study') as HTMLElement).closest('aside')!.querySelector('.panel__roll')).toBeNull()
  })
})
