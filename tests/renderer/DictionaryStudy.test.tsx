// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { DictionaryRow } from '../../src/shared/dictionary'
import { settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, openStudyWindow, passages, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const GOD: DictionaryRow[] = [['god', 'easton', 'God', 0]]
const open = (rows: DictionaryRow[] | null = GOD, more: Partial<ControlApi> = {}) =>
  openStudyWindow({
    getDictionaryRows: async () => rows,
    getArticle: async () => ({ meaning: null, blocks: [{ runs: ['SECRET article, ', { refs: 'Rom 5:8', text: 'Rom. 5:8' }] }] }),
    ...more,
  })
const section = () => find('section[aria-label="Dictionary"]')!
const isOpen = () => section().querySelector('.section__body') !== null
const unfold = () => click(section().querySelector<HTMLElement>('.section__head button'))
const menuItem = () => all('[role="menuitem"]').find(b => b.textContent?.startsWith('Look up'))
const rightClick = async () => {
  await clickWord('43.3.16')
  await settle(() =>
    find('.reading [data-verse-key="43.3.16"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })),
  )
}

describe('the dictionary in the study window', () => {
  it('a click shows Strong’s as before and has the article ready, without unfolding the section', async () => {
    await open()
    await show('jn 3:16')
    await clickWord('43.3.16')
    expect(find('section[aria-label="Strong\'s"]')!.textContent).toContain('G2316')
    expect(isOpen()).toBe(false)
    await unfold()
    expect(section().textContent).toContain('SECRET article')
  })
  it('the right-click item opens the section on the article', async () => {
    await open()
    await show('jn 3:16')
    await rightClick()
    expect(menuItem()!.textContent).toBe('Look up “God”')
    await click(menuItem())
    expect(isOpen()).toBe(true)
    expect(section().textContent).toContain('SECRET article')
  })
  it('has no item for a word without an article, or without a dictionary', async () => {
    for (const rows of [[['ephah', 'easton', 'Ephah', 0]] as DictionaryRow[], null]) {
      await open(rows)
      await show('jn 3:16')
      await rightClick()
      expect(menuItem()).toBeUndefined()
      closeStudyWindow()
    }
  })
  it('a reference opens as a cross-reference does, and the article stays', async () => {
    await open()
    await show('jn 3:16')
    await rightClick()
    await click(menuItem())
    await click(all('.dictionary__link').find(l => l.textContent === 'Rom. 5:8'))
    expect(passages()).toEqual(['Romans 5:8'])
    expect(section().textContent).toContain('SECRET article')
  })
  it('remembers the dictionary, and never gives the display an article', async () => {
    const api = await open()
    await show('jn 3:16')
    await rightClick()
    await click(menuItem())
    await click(button("Smith's"))
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ dictionary: 'smith' }))
    await click(button('Present ▶'))
    await settle()
    expect(api.present).toHaveBeenCalled()
    expect(JSON.stringify(api.present.mock.calls)).not.toContain('SECRET')
  })
})
