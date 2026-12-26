// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WordStudy } from '../../src/renderer/src/control/WordStudy'
import type { SearchHit } from '../../src/shared/search'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

let root: Root
let host: HTMLElement
const onOpen = vi.fn()
const onAdd = vi.fn()

const hit = (bookId: number, verse: number, word: string): SearchHit => ({
  bookId, chapter: 1, verse, text: `Have ${word} always`, marks: [{ start: 5, end: 5 + word.length }],
})
const HITS = [hit(40, 1, 'love'), hit(43, 2, 'love'), hit(46, 3, 'charity')]

beforeEach(() => {
  onOpen.mockClear()
  onAdd.mockClear()
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
})
afterEach(() => act(() => root.unmount()))

const render = (id = 'G26', showAdd = true) => settle(() => root.render(<WordStudy id={id} showAdd={showAdd} onOpen={onOpen} onAdd={onAdd}><p>The entry</p></WordStudy>))
const btn = (text: string) => [...host.querySelectorAll<HTMLElement>('button, [role="button"]')].find(b => b.textContent!.startsWith(text) || b.getAttribute('aria-label') === text)!
const refs = () => [...host.querySelectorAll('.word-study__ref')].map(e => e.textContent)
const setUp = (hits: SearchHit[] | Error = HITS) => {
  const getWordStudy = vi.fn(async () => {
    if (hits instanceof Error) throw hits
    return hits
  })
  return fakeControlApi({ getWordCount: vi.fn(async () => (hits instanceof Error ? 3 : hits.length)), getWordStudy })
}

describe('WordStudy', () => {
  it('says how many verses use the word, and loads them only when opened', async () => {
    const api = setUp()
    await render()
    expect(host.textContent).toContain('Used in 3 verses')
    expect(api.getWordStudy).not.toHaveBeenCalled()
    await settle(() => btn('Used in').click())
    expect(api.getWordStudy).toHaveBeenCalledWith('G26')
    expect(refs()).toEqual(['Matthew 1:1', 'John 1:2', '1 Corinthians 1:3'])
    expect(host.querySelector('.word-study__item b')!.textContent).toBe('love')
  })

  it('has the link above the entry, where a short section shows it, and the list below, with Hide', async () => {
    setUp()
    await render()
    expect(host.textContent).toMatch(/^Used in 3 verses.*The entry$/)
    await settle(() => btn('Used in').click())
    expect(host.textContent).toMatch(/The entryTranslated.*Matthew 1:1/)
    await settle(() => btn('Hide').click())
    expect(refs()).toHaveLength(0)
    expect(host.textContent).toContain('The entry')
  })

  it('lists one translation, and all of them again', async () => {
    setUp()
    await render()
    await settle(() => btn('Used in').click())
    await settle(() => btn('charity 1').click())
    expect(refs()).toEqual(['1 Corinthians 1:3'])
    expect(btn('charity 1').getAttribute('aria-pressed')).toBe('true')
    await settle(() => btn('charity 1').click())
    expect(refs()).toHaveLength(3)
  })

  it('narrows to part of the Bible, counting the translations there', async () => {
    setUp()
    await render()
    await settle(() => btn('Used in').click())
    await settle(() => btn('charity 1').click())
    const select = host.querySelector('select')!
    await settle(() => {
      select.value = 'gospels'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    // Charity is not in the Gospels, so that choice no longer holds.
    expect(refs()).toEqual(['Matthew 1:1', 'John 1:2'])
    expect(btn('love 2')).toBeDefined()
    expect(btn('charity')).toBeUndefined()
  })

  it('opens a verse, and adds one with +', async () => {
    setUp()
    await render()
    await settle(() => btn('Used in').click())
    const span = { bookId: 43, startChapter: 1, startVerse: 2, endChapter: 1, endVerse: 2 }
    act(() => btn('John 1:2').click())
    expect(onOpen).toHaveBeenCalledWith(span)
    act(() => btn('Add John 1:2 to the selection').click())
    expect(onAdd).toHaveBeenCalledWith(span)
    await render('G26', false)
    expect(btn('Add John 1:2 to the selection')).toBeUndefined()
  })

  it('starts long lists at 200 verses', async () => {
    setUp(Array.from({ length: 450 }, (_, i) => hit(19, i + 1, 'LORD')))
    await render('H3068')
    await settle(() => btn('Used in').click())
    expect(refs()).toHaveLength(200)
    await settle(() => btn('Show more').click())
    expect(refs()).toHaveLength(400)
    await settle(() => btn('Show more').click())
    expect(refs()).toHaveLength(450)
    expect(btn('Show more')).toBeUndefined()
  })

  it('stays open for the next word, starting its choices afresh', async () => {
    const api = setUp()
    await render()
    await settle(() => btn('Used in').click())
    await settle(() => btn('charity 1').click())
    await render('G25')
    await settle()
    expect(api.getWordStudy).toHaveBeenLastCalledWith('G25')
    expect(refs()).toHaveLength(3)
  })

  it('says when the KJV does not use the word, and when the verses cannot be loaded', async () => {
    setUp([])
    await render()
    expect(host.textContent).toContain('Not used in the KJV text')
    const api = setUp(new Error('no'))
    await render('G27')
    await settle(() => btn('Used in').click())
    expect(host.textContent).toContain("Couldn't load the verses")
    vi.mocked(api.getWordStudy).mockResolvedValue(HITS)
    await settle(() => btn('Retry').click())
    expect(refs()).toHaveLength(3)
  })
})
