// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { ComparePrefs, TranslationInfo, TranslationRow } from '../../src/shared/compare'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { NOTHING_SHOWN, type Shown } from '../../src/shared/presenting'
import type { DisplayState } from '../../src/shared/types'
import { usePresenting } from '../../src/renderer/src/control/usePresenting'
import { fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'
import { all, button, click, clickWord, closeStudyWindow, find, marked, openStudyWindow, passages, press, show, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(() => {
  closeStudyWindow()
  vi.restoreAllMocks()
})

const info = (id: string, short: string, name: string): TranslationInfo => ({ id, short, name, copyright: 'Public domain', terms: 'Free.' })
const INFOS = [info('asv', 'ASV', 'American Standard'), info('web', 'World English', 'World English Bible'), info('bsb', 'Berean', 'Berean Standard Bible')]
/** Every chapter 1 to 3 of Genesis and John has 40 verses; verse 5 is not there, and verse 6 has another number. */
const ROWS = (id: string): TranslationRow[] =>
  [1, 43].flatMap(b => [1, 2, 3].flatMap(c => Array.from({ length: 40 }, (_, i): TranslationRow => [b, c, i + 1, `${id} ${b}.${c}.${i + 1}`, i === 0 ? [[0, 3]] : null, i === 5 ? '9:9' : null]).filter(r => r[2] !== 5)))

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const sent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState] | undefined)?.[0]
const columns = () => all('.compare__names h3').map(h => h.textContent)
const column = (name: string) => find(`.compare__column[aria-label="${name}"]`)!
const cells = (name: string) => [...column(name).children].map(c => c.textContent!.trim())
const compareButton = () => find('.compare-menu__button')!
const box = (label: string) => all('.compare-menu__popup label').find(l => l.textContent!.trim() === label)!.querySelector('input')!

async function open(compare: Partial<ComparePrefs> = {}, prefs: Partial<StudyPrefs> = {}, overrides: Partial<ControlApi> = {}) {
  return openStudyWindow({
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, ...prefs, compare: { ids: [], on: true, classSees: true, ...compare } }),
    getTranslations: async () => INFOS,
    getTranslation: vi.fn(async (id: string) => ROWS(id)),
    ...overrides,
  })
}
const tick = async (label: string) => {
  if (!find('.compare-menu__popup')) await click(compareButton())
  await click(box(label))
  await settle()
}

describe('the Compare button', () => {
  it('puts the ticked translations beside the text in a fixed order, and remembers them', async () => {
    const api = await open()
    expect(find('.compare')).toBeNull()
    expect(compareButton().textContent).toBe('Compare ▾')
    await tick('Berean Standard Bible')
    await tick('American Standard')
    expect(columns()).toEqual(['KJV', 'ASV', 'Berean'])
    expect(compareButton().textContent).toBe('Compare: ASV, Berean ▾')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ compare: { ids: ['bsb', 'asv'], on: true, classSees: true } }))
    await tick('Berean Standard Bible')
    await tick('American Standard')
    expect(find('.compare')).toBeNull()
    expect(all('.reading__verse').length).toBe(40)
  })

  it('hides them all in one click, for the class too, and brings the same ones back', async () => {
    const api = await open({ ids: ['asv', 'bsb'] })
    await show('jn 3:16')
    await click(button('Present ▶'))
    await tick('Show other translations')
    expect(find('.compare')).toBeNull()
    expect(sent(api)!.others).toBeUndefined()
    expect(sent(api)!.groups[0].label).toBe('John 3:16')
    expect(compareButton().textContent).toBe('Compare ▾')
    expect(['American Standard', 'World English Bible', 'Berean Standard Bible'].map(n => box(n).checked)).toEqual([true, false, true])
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ compare: { ids: ['asv', 'bsb'], on: false, classSees: true } }))
    await tick('Show other translations')
    expect(columns()).toEqual(['KJV', 'ASV', 'Berean'])
    expect(sent(api)!.others!.map(o => o.id)).toEqual(['asv', 'bsb'])
  })

  it('stays off the next time, until a translation is ticked', async () => {
    await open({ ids: ['asv'], on: false })
    expect(find('.compare')).toBeNull()
    await tick('Berean Standard Bible')
    expect(columns()).toEqual(['KJV', 'ASV', 'Berean'])
  })

  it('has nothing to show or hide with none ticked', async () => {
    await open()
    await click(compareButton())
    expect([box('Show other translations').checked, box('Show other translations').disabled]).toEqual([false, true])
  })

  it('opens with the ticks of last time, and leaves out one that is gone', async () => {
    await open({ ids: ['niv', 'web'] })
    expect(columns()).toEqual(['KJV', 'World English'])
  })

  it('is not there without other translations', async () => {
    await open({}, {}, { getTranslations: async () => [] })
    expect(find('.compare-menu')).toBeNull()
  })

  it('closes its menu with Esc, which does nothing else, or with a click elsewhere', async () => {
    await open()
    await show('jn 3:16')
    await click(compareButton())
    await press('Escape')
    expect(find('.compare-menu__popup')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
    await click(compareButton())
    await settle(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(find('.compare-menu__popup')).toBeNull()
  })
})

describe('the columns in the study window', () => {
  it('have a row for each verse, with its own number, and say what is not there', async () => {
    await open({ ids: ['web'] })
    expect(cells('KJV')).toHaveLength(40)
    const web = cells('World English')
    expect(web).toHaveLength(40)
    expect(web.slice(3, 6)).toEqual(['4web 1.1.4', 'Not in this translation', '9:9web 1.1.6'])
    // Partners are in the same row, whatever is missing.
    const rows = (name: string) => [...column(name).children].map(c => (c as HTMLElement).style.gridRow)
    expect(rows('World English')).toEqual(rows('KJV'))
    expect(new Set(rows('KJV')).size).toBe(40)
    expect(column('World English').querySelector('.reading__red')!.textContent).toBe('web')
  })

  it('keep the KJV working, and a number in another column selects the verse', async () => {
    const api = await open({ ids: ['web'] })
    await clickWord('1.1.3')
    expect(api.getStrongsEntry).toHaveBeenCalledWith('G2316')
    await click(column('World English').children[7].querySelector('button'))
    expect(passages()).toEqual(['Genesis 1:8'])
    expect(marked()).toEqual(['1.1.8'])
    expect(column('World English').querySelectorAll('.is-selected')).toHaveLength(1)
  })

  it('work for selected verses too, each passage under its name', async () => {
    await open({ ids: ['asv'] }, { view: 'selected' })
    await show('jn 3:16; gen 1:1-2')
    expect(all('.compare .reading__heading').map(h => h.textContent)).toEqual(['John 3:16', 'Genesis 1:1-2'])
    expect(all('.compare__column--other .reading__text').map(t => t.textContent)).toEqual(['asv 43.3.16', 'asv 1.1.1', 'asv 1.1.2'])
  })

  it('say so when a translation cannot be read, and ticking it again tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getTranslation = vi.fn(async (id: string) => ROWS(id)).mockRejectedValueOnce(new Error('damaged'))
    const api = await open({ ids: ['asv'] }, {}, { getTranslation })
    expect(cells('ASV')).toEqual(['This translation could not be opened.'])
    expect(cells('KJV')).toHaveLength(40)
    // The class sees the KJV as it is.
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(sent(api)!.others).toBeUndefined()
    await tick('American Standard')
    await tick('American Standard')
    expect(cells('ASV')).toHaveLength(40)
  })

  it('take the last ticks when an earlier one is slower to load', async () => {
    let finish = () => {}
    const slow = new Promise<TranslationRow[]>(done => (finish = () => done(ROWS('asv'))))
    await open({}, {}, { getTranslation: async id => (id === 'asv' ? slow : ROWS(id)) })
    await tick('American Standard')
    expect(find('.compare')).toBeNull()
    await tick('American Standard')
    await tick('Berean Standard Bible')
    expect(columns()).toEqual(['KJV', 'Berean'])
    await settle(() => finish())
    expect(columns()).toEqual(['KJV', 'Berean'])
  })
})

describe('what the class sees', () => {
  const names = (api: Api) => sent(api)!.others?.map(o => o.short)

  it('is the same columns, at once with Follow on', async () => {
    const api = await open({ ids: ['web'] })
    await show('jn 3:5-6')
    await click(button('Present ▶'))
    expect(names(api)).toEqual(['World English'])
    expect(sent(api)!.others![0].verses).toEqual({ '43.3.6': { text: 'web 43.3.6', redLetter: [], own: '9:9' } })
    await tick('American Standard')
    expect(names(api)).toEqual(['ASV', 'World English'])
    await tick('The class sees them too')
    expect(names(api)).toBeUndefined()
    expect(sent(api)!.groups[0].label).toBe('John 3:5-6')
    expect(columns()).toEqual(['KJV', 'ASV', 'World English'])
  })

  it('waits to be sent with Follow off', async () => {
    const api = await open({}, { follow: false })
    await show('jn 3:16')
    await click(button('Present ▶'))
    const before = api.present.mock.calls.length
    await tick('American Standard')
    expect(api.present.mock.calls.length).toBe(before)
    await press('Enter', { ctrlKey: true })
    expect(names(api)).toEqual(['ASV'])
  })

  it('stays as it was while a translation loads', async () => {
    let finish = () => {}
    const slow = new Promise<TranslationRow[]>(done => (finish = () => done(ROWS('asv'))))
    const api = await open({}, {}, { getTranslation: () => slow })
    await show('jn 3:16')
    await click(button('Present ▶'))
    const before = api.present.mock.calls.length
    await tick('American Standard')
    expect(api.present.mock.calls.length).toBe(before)
    await settle(() => finish())
    expect(names(api)).toEqual(['ASV'])
  })

  it('has the columns with lesson steps', async () => {
    const kept = { lesson: { title: 'L', opening: '', steps: [{ kind: 'passage' as const, text: 'John 3:16', note: '' }] }, path: null, dirty: false }
    const api = await open({ ids: ['asv'] }, { follow: false }, { getLesson: async () => kept as never })
    await click(button('Present ▶'))
    ;(document.activeElement as HTMLElement | null)?.blur()
    await press('n')
    await settle()
    expect(sent(api)!.groups.map(g => g.label)).toEqual(['John 3:16'])
    expect(names(api)).toEqual(['ASV'])
  })

  it('does not change for the harmony', async () => {
    const api = await open({ ids: ['asv'] }, { harmony: '72', front: 'harmony' })
    await click(button('Present ▶'))
    expect(sent(api)!.columns!.accounts).toHaveLength(4)
    expect(names(api)).toBeUndefined()
  })

  it('keeps the chapter being read when the ticks change, and practice has no columns', async () => {
    const api = fakeControlApi()
    const passage = (label: string, bookId: number): Shown => {
      const ref = { label, bookId, startChapter: 1, startVerse: 1, endChapter: 1, endVerse: 2, whole: false, inputStart: 0, inputEnd: 0 }
      return { ...NOTHING_SHOWN, passages: [ref], groups: fakeGroups([ref]) }
    }
    const chosen = passage('chosen', 1)
    const plain = (s: Shown): Shown => ({ ...s, others: undefined })
    const compared = (s: Shown): Shown => ({ ...s, others: [{ id: 'asv', short: 'ASV', verses: {} }] })
    const follow = { follow: true, setFollow: () => {} }
    let change = (_: typeof plain) => {}
    const hook = renderHook(() => {
      const [forClass, setForClass] = useState(() => plain)
      change = next => setForClass(() => next)
      return usePresenting(chosen, follow, forClass)
    })
    await settle(() => hook.current.start())
    await settle(() => hook.current.showReading(passage('read', 43)))
    await settle(() => change(compared))
    expect(sent(api)!.groups[0].label).toBe('read')
    expect(names(api)).toEqual(['ASV'])
    await settle(() => hook.current.practice({ ...passage('by heart', 43), hidden: [] }))
    expect(names(api)).toBeUndefined()
    await settle(() => hook.current.finishPractice())
    expect(sent(api)!.groups[0].label).toBe('read')
    expect(names(api)).toEqual(['ASV'])
    hook.unmount()
  })
})

describe('the list of verses not in a translation', () => {
  const MISSING = {
    verses: [
      { bookId: 43, chapter: 2, verse: 5, text: 'first', notIn: ['asv', 'bsb'] },
      { bookId: 43, chapter: 3, verse: 5, text: 'second', notIn: ['asv', 'web', 'bsb'] },
    ],
    moved: [{ id: 'web', kjv: 'Romans 16:25-27', own: 'Romans 14:24-26' }],
  }
  const items = () => all('.missing-verses__list li').map(l => l.textContent)
  const openList = async () => {
    await click(compareButton())
    await click(button('Verses not in a translation…'))
    await settle()
  }

  it('shows all of them or one translation’s, copies them, and opens one', async () => {
    const writeText = vi.fn(async (_: string) => {})
    Object.assign(navigator, { clipboard: { writeText } })
    await open({}, { view: 'selected' }, { getMissingVerses: async () => MISSING })
    await openList()
    expect(items()).toEqual(['John 2:5 not in ASV and Bereanfirst', 'John 3:5 not in ASV, World English and Bereansecond'])
    expect(find('.missing-verses')!.textContent).toContain('World English has Romans 16:25-27 at Romans 14:24-26.')
    const select = find<HTMLSelectElement>('.missing-verses select')!
    await settle(() => {
      select.value = 'web'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(items()).toHaveLength(1)
    await click(button('Copy list'))
    expect(writeText.mock.lastCall![0]).toContain('John 3:5 (not in ASV, World English and Berean)\nsecond')
    await click(button('John 3:5'))
    expect(find('.missing-verses')).toBeNull()
    expect(title()).toBe('John 3')
  })

  it('closes with Esc, which does nothing else', async () => {
    await open({}, {}, { getMissingVerses: async () => MISSING })
    await show('jn 3:16')
    await openList()
    await press('Escape')
    expect(find('.missing-verses')).toBeNull()
    expect(passages()).toEqual(['John 3:16'])
  })
})
