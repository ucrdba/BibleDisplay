// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { SearchHit } from '../../src/shared/search'
import { DEFAULT_STUDY_PREFS, type ClickPrefs } from '../../src/shared/studyPrefs'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, show, title } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

// vi.mock is hoisted above the imports, so the results it uses must be hoisted too.
const { HITS } = vi.hoisted(() => ({
  HITS: [
    { bookId: 19, chapter: 23, verse: 1, text: 'The LORD is my shepherd', marks: [] },
    { bookId: 19, chapter: 23, verse: 2, text: 'He maketh me to lie down', marks: [] },
  ] as SearchHit[],
}))

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 2, hits: HITS, note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const ROM_5_8: CrossRef = { target: { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8 }, text: 'But God commendeth his love' }
const refsFor = vi.fn(async () => [ROM_5_8])
const open = (clicks: Partial<ClickPrefs>) =>
  openStudyWindow({
    getCrossRefs: refsFor,
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, ...clicks } })),
  })
const crossRef = () => find('section[aria-label="Cross-references"] .crossrefs__open')
const hit = (i: number, mods: MouseEventInit = {}) => click(all('.search-hit')[i], mods)

describe('the Settings window', () => {
  it('opens from the top row, saves a choice, and closes', async () => {
    const api = await open({})
    await click(button('Settings'))
    expect(find('[role="dialog"][aria-label="Settings"]')).not.toBeNull()
    const addCrossRef = all('fieldset[aria-label="A cross-reference"] input')[1]
    await click(addCrossRef)
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ clicks: { crossRef: 'add', search: 'show', browse: 'only' } }))
    await click(button('Close'))
    expect(find('[role="dialog"][aria-label="Settings"]')).toBeNull()
  })

  it('its audio box is the Audio settings one', async () => {
    const api = await open({})
    await click(button('Settings'))
    await click(find('[aria-label="Settings"] input[type="checkbox"]'))
    expect(api.setAudioPrefs).toHaveBeenCalledWith({ autoContinue: true })
  })
})

describe('clicks that add', () => {
  it('a cross-reference click adds the reference once, with no + buttons', async () => {
    await open({ crossRef: 'add' })
    await show('John 3:16')
    expect(find('.crossrefs__add')).toBeNull()
    await click(crossRef())
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
    expect(title()).toBe('Romans 5')
    await click(crossRef())
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
  })

  it('a search result click adds; Ctrl adds more', async () => {
    await open({ search: 'add' })
    await show('John 3:16')
    await hit(0)
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Psalms 23:1'])
    await hit(1, { ctrlKey: true })
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Psalms 23:1-2'])
  })

  it('a search result click replaces by default', async () => {
    await open({})
    await show('John 3:16')
    await hit(0)
    await settle()
    expect(passages()).toEqual(['Psalms 23:1'])
  })

  it('a plain click in Browse adds the verse', async () => {
    await open({ browse: 'add' })
    await show('John 3:16')
    await click(find('.browse [data-verse="18"]'))
    await settle()
    expect(passages()).toEqual(['John 3:16', 'John 3:18'])
  })

  it('a plain click in Browse selects only that verse by default', async () => {
    await open({})
    await show('John 3:16')
    await click(find('.browse [data-verse="18"]'))
    await settle()
    expect(passages()).toEqual(['John 3:18'])
  })
})
