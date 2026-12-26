// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DictionaryPanel } from '../../src/renderer/src/control/DictionaryPanel'
import type { DictionaryView } from '../../src/renderer/src/control/useDictionary'

let root: Root
let host: HTMLElement
const onOpen = vi.fn()
const calls = { find: vi.fn(), lookUp: vi.fn(), openKey: vi.fn(), follow: vi.fn(), back: vi.fn(), choose: vi.fn(), retry: vi.fn() }
const SUGGESTED = [{ key: 'mary', heading: 'Mary' }, { key: 'mary magdalene', heading: 'Mary Magdalene' }]
const READY: DictionaryView = {
  status: 'ready', head: { work: 'easton', heading: 'Nicodemus' }, also: [], asked: 'easton', canGoBack: false,
  article: {
    meaning: 'victory of the people',
    blocks: [{ runs: ['A ', { i: 'Pharisee' }, ' <b>(', { refs: 'Joh 3:1-21', text: 'John 3:1-21' }, '). See ', { see: 'pharisees', text: 'PHARISEES' }, '.'] }, { n: 2, runs: ['Second.'] }],
  },
  suggest: t => (t ? SUGGESTED : []), ...calls,
}
function render(view: Partial<DictionaryView> = {}) {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(<DictionaryPanel dictionary={{ ...READY, ...view }} onOpen={onOpen} />))
}
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})
const text = () => host.textContent ?? ''
const named = (label: string) => [...host.querySelectorAll<HTMLElement>('button, [role="button"], [role="option"]')].find(b => b.textContent === label)!
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const box = () => host.querySelector('input')!
const typeIn = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box(), value)
    box().dispatchEvent(new Event('input', { bubbles: true }))
  })
const key = (k: string) => {
  const seen = vi.fn()
  window.addEventListener('keydown', seen)
  act(() => void box().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
  window.removeEventListener('keydown', seen)
  return seen.mock.calls.length > 0
}

describe('DictionaryPanel', () => {
  it('shows the article as text, with its meaning, links and credit', () => {
    render()
    expect(host.querySelector('h4')!.textContent).toBe('Nicodemus')
    expect(text()).toContain('Meaning (Hitchcock): victory of the people')
    expect(text()).toContain('A Pharisee <b>(John 3:1-21). See PHARISEES.')
    expect(host.querySelector('em')!.textContent).toBe('Pharisee')
    expect(text()).toContain('2. Second.')
    expect(text()).toContain("Easton's Bible Dictionary · public domain")
    click(named('John 3:1-21'))
    expect(onOpen).toHaveBeenCalledWith('Joh 3:1-21')
    click(named('PHARISEES'))
    expect(calls.follow).toHaveBeenCalledWith('pharisees')
    expect(named('‹ Back')).toBeUndefined()
  })
  it('says when the article is from the other dictionary, and names the others that fit', () => {
    render({ asked: 'smith', canGoBack: true, also: [{ work: 'easton', heading: 'Mary Magdalene' }] })
    expect(text()).toContain("Not in Smith's; this is from Easton's.")
    expect(named("Smith's").getAttribute('aria-pressed')).toBe('true')
    click(named("Easton's"))
    expect(calls.choose).toHaveBeenCalledWith('easton')
    click(named('Mary Magdalene'))
    expect(calls.follow).toHaveBeenCalledWith('mary magdalene')
    click(named('‹ Back'))
    expect(calls.back).toHaveBeenCalled()
  })
  it('suggests names; the keys and a click choose one, and no key leaves the box', () => {
    render()
    typeIn('mar')
    expect([...host.querySelectorAll('[role="option"]')].map(o => o.textContent)).toEqual(['Mary', 'Mary Magdalene'])
    expect([key('ArrowDown'), key('ArrowDown'), key('Enter')]).toEqual([false, false, false])
    expect(calls.openKey).toHaveBeenLastCalledWith('mary magdalene')
    expect([box().value, host.querySelector('[role="option"]')]).toEqual(['', null])
    typeIn('mar')
    key('Enter')
    expect(calls.openKey).toHaveBeenLastCalledWith('mary')
    typeIn('mar')
    click(named('Mary Magdalene'))
    expect(calls.openKey).toHaveBeenLastCalledWith('mary magdalene')
    typeIn('mar')
    expect(key('Escape')).toBe(false)
    expect(host.querySelector('[role="option"]')).toBeNull()
  })
  it('explains itself before a look-up, without a dictionary, and after an error', () => {
    render({ status: 'empty', head: null, article: null })
    expect(text()).toContain('Click a word in the text, or type a name.')
    act(() => root.unmount())
    render({ status: 'missing', head: null, article: null })
    expect(text()).toContain("The dictionary isn't available in this copy.")
    expect(host.querySelector('input')).toBeNull()
    act(() => root.unmount())
    render({ status: 'error', article: null })
    expect(text()).toContain("Couldn't load the article.")
    click(named('Retry'))
    expect(calls.retry).toHaveBeenCalled()
  })
})
