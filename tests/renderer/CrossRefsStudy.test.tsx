// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, show, title } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const ROM_5_8: CrossRef = { target: { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 }, text: 'But God commendeth his love' }
const refsFor = async (v: VerseRef): Promise<CrossRef[]> => (v.bookId === 43 && v.chapter === 3 && v.verse === 16 ? [ROM_5_8] : [])
const panel = () => find('section[aria-label="Cross-references"]')!
const verseNumber = (key: string) => find(`.reading [data-number="${key}"]`)

describe('cross-references in the study window', () => {
  it('follows the verse number you click', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    expect(panel().textContent).toContain('Click a verse number to see its cross-references.')
    await show('John 3')
    await click(verseNumber('43.3.16'))
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('Romans 5:8')
  })

  it('follows the first verse of what you show, but not Browse or Prev/Next', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16-18')
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
    await click(button('Next chapter'))
    expect(title()).toBe('John 4')
    expect(api.getCrossRefs).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
  })

  it('a click shows the reference instead, keeps the list, and Follow sends it', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('.crossrefs__open'))
    expect(title()).toBe('Romans 5')
    expect(passages()).toEqual(['Romans 5:8'])
    expect(api.present.mock.calls.length).toBeGreaterThan(sent)
    expect(panel().querySelector('.crossrefs__title')!.textContent).toBe('Cross-references: John 3:16')
    expect(api.addRecent).not.toHaveBeenCalledWith('Rom 5:8')
  })

  it('with Follow off, a click changes the selection but sends nothing to the display', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const follow = all('label').find(l => l.textContent?.includes('Follow'))!.querySelector<HTMLInputElement>('input')!
    await click(follow)
    expect(follow.checked).toBe(false)
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('.crossrefs__open'))
    expect(title()).toBe('Romans 5')
    expect(passages()).toEqual(['Romans 5:8'])
    expect(api.present.mock.calls.length).toBe(sent)
  })

  it('+ adds a reference to the selection, and the display follows', async () => {
    const api = await openStudyWindow({ getCrossRefs: vi.fn(refsFor) })
    await show('John 3:16')
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(panel().querySelector<HTMLElement>('[aria-label="Add Romans 5:8 to the selection"]'))
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
    expect(api.present.mock.calls.length).toBeGreaterThan(sent)
  })

  it('folds like the other sections', async () => {
    const api = await openStudyWindow()
    await click(all('section[aria-label="Cross-references"] .section__head button')[0])
    expect(api.setPanelCollapsed).toHaveBeenCalledWith('crossrefs', true)
  })
})
