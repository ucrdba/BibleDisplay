// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STUDY_SECTIONS } from '../../src/shared/studyOrder'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, click, closeStudyWindow, find, openStudyWindow } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const NAMES = ['Maps', "Strong's", 'Cross-references', 'Notes', 'Commentary', 'Dictionary']
/** The Study sections, top to bottom, without those that are not there now. */
const order = () => all('section').map(s => s.getAttribute('aria-label')!).filter(n => NAMES.includes(n))
const section = (name: string) => find(`section[aria-label="${name}"]`)!
const head = (name: string) => section(name).querySelector('.section__head')!
const fire = (el: Element, type: string, clientY = 0) =>
  settle(() => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientY })
    Object.defineProperty(e, 'dataTransfer', { value: {} })
    el.dispatchEvent(e)
  })
const item = (label: string) => all('[role="menuitem"]').find(b => b.textContent === label) as HTMLButtonElement
const menu = async (name: string, label: string) => {
  await fire(head(name), 'contextmenu')
  await click(item(label))
}

describe('ordering the Study sections', () => {
  it('drags one by its name, shows where it will land, and saves it', async () => {
    const api = await openStudyWindow()
    const before = order()
    expect(before.at(-1)).toBe('Dictionary')
    await fire(head('Dictionary'), 'dragstart')
    // Nothing has a size here: above 0 is the top half, below it the bottom half.
    await fire(section("Strong's"), 'dragover', -1)
    expect(section("Strong's").className).toContain('is-drop-before')
    await fire(section("Strong's"), 'drop', -1)
    expect(order()).toEqual(before.flatMap(n => (n === 'Dictionary' ? [] : n === "Strong's" ? ['Dictionary', n] : [n])))
    expect(all('[class*="is-drop"]')).toEqual([])
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(
      expect.objectContaining({ studyOrder: ['display', 'maps', 'harmony', 'dictionary', 'strongs', 'crossrefs', 'notes', 'commentary', 'topics'] }),
    )
  })
  it('takes no drop of anything else', async () => {
    const api = await openStudyWindow()
    const before = order()
    await fire(section('Notes'), 'dragover', -1)
    await fire(section('Notes'), 'drop', -1)
    expect([order(), all('[class*="is-drop"]')]).toEqual([before, []])
    expect(api.setStudyPrefs).not.toHaveBeenCalled()
  })
  it('moves by the menu, neither opening nor closing it, and puts the usual order back', async () => {
    const api = await openStudyWindow()
    const before = order()
    const closed = section('Notes').querySelector('.section__body') === null
    await menu('Notes', 'Move up')
    expect(order().indexOf('Notes')).toBe(before.indexOf('Notes') - 1)
    expect(section('Notes').querySelector('.section__body') === null).toBe(closed)
    expect(find('[role="menu"]')).toBeNull()
    await menu('Notes', 'Move down')
    expect(order()).toEqual(before)
    await menu('Notes', 'Move down')
    await menu('Commentary', 'Put sections back in the usual order')
    expect(order()).toEqual(before)
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ studyOrder: [...STUDY_SECTIONS] }))
  })
  it('offers only moves that can be made, and Esc closes just the menu', async () => {
    await openStudyWindow()
    await fire(head('Topics'), 'contextmenu')
    expect([item('Move up').disabled, item('Move down').disabled, item('Put sections back in the usual order').disabled]).toEqual([false, true, true])
    const seen = vi.fn()
    window.addEventListener('keydown', seen)
    await settle(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    window.removeEventListener('keydown', seen)
    expect([find('[role="menu"]'), seen.mock.calls.length]).toEqual([null, 0])
  })
  it('starts in the saved order', async () => {
    await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, studyOrder: ['notes', 'dictionary', 'maps', 'strongs', 'crossrefs', 'commentary', 'display'] }) })
    expect(order().slice(0, 2)).toEqual(['Notes', 'Dictionary'])
  })
})
