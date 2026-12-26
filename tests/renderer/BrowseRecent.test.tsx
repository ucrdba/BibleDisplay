// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { closeStudyWindow, openStudyWindow, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

/** The study window on Genesis 1, with a Recent list that works. */
async function open(o: { adds?: boolean; before?: string[] } = {}) {
  let list = o.before ?? []
  await openStudyWindow({
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, browse: o.adds ? ('add' as const) : DEFAULT_STUDY_PREFS.clicks.browse } }),
    listRecent: async () => [...list],
    addRecent: async t => void (list = [t, ...list.filter(x => x !== t)]),
    removeRecent: async gone => void (list = list.filter(x => !gone.includes(x))),
  })
  return () => list
}
const item = (kind: 'chapter' | 'verse', n: number) => document.querySelector(`.browse [data-${kind}="${n}"]`)!
const mouse = async (el: Element, type: string, init: MouseEventInit = {}) => {
  await settle(() => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init })))
  await settle()
}
const verse = (n: number, init?: MouseEventInit) => mouse(item('verse', n), 'click', init)
const ctrl = { ctrlKey: true }

describe('Browse and the Recent list', () => {
  it('puts a clicked verse at the top, and each new one on its own line', async () => {
    const list = await open({ before: ['ps 23'] })
    await verse(3)
    await verse(5)
    expect(list()).toEqual(['Gen 1:5', 'Gen 1:3', 'ps 23'])
    await verse(3)
    expect(list()).toEqual(['Gen 1:3', 'Gen 1:5', 'ps 23'])
  })

  it('keeps one line for a selection being built up', async () => {
    const list = await open()
    await verse(3)
    await verse(5, ctrl)
    await verse(8, ctrl)
    expect(list()).toEqual(['Gen 1:3, Gen 1:5, Gen 1:8'])
    await verse(8, ctrl)
    expect(list()).toEqual(['Gen 1:3, Gen 1:5'])
    await verse(10)
    await verse(12, { shiftKey: true })
    expect(list()).toEqual(['Gen 1:10-12', 'Gen 1:3, Gen 1:5'])
  })

  it('does the same when clicks add', async () => {
    const list = await open({ adds: true })
    await verse(3)
    await verse(5)
    expect(list()).toEqual(['Gen 1:3, Gen 1:5'])
  })

  it('keeps a line that was there before, and one that was typed', async () => {
    const list = await open({ before: ['Gen 1:3'] })
    await verse(3)
    await verse(5, ctrl)
    expect(list()).toEqual(['Gen 1:3, Gen 1:5', 'Gen 1:3'])
    await show('gen 1:9')
    await verse(11, ctrl)
    expect(list()).toEqual(['Gen 1:9, Gen 1:11', 'gen 1:9', 'Gen 1:3, Gen 1:5', 'Gen 1:3'])
  })

  it('adds nothing when the last verse is taken away, or a chapter is only opened to read', async () => {
    const list = await open()
    await mouse(item('chapter', 2), 'click')
    expect(list()).toEqual([])
    await verse(3)
    await verse(3, ctrl)
    expect(list()).toEqual(['Gen 2:3'])
  })

  it('adds a double-clicked chapter', async () => {
    const list = await open()
    await mouse(item('chapter', 2), 'dblclick')
    expect(list()).toEqual(['Gen 2'])
  })
})
