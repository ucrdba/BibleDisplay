// @vitest-environment jsdom
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePresenting } from '../../src/renderer/src/control/usePresenting'
import type { Shown } from '../../src/shared/presenting'
import type { DisplayState } from '../../src/shared/types'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook } from '../helpers/renderHook'

const passage = (verse: number): Shown => ({
  passages: [{ bookId: 43, startChapter: 3, startVerse: verse, endChapter: 3, endVerse: verse, label: `John 3:${verse}`, whole: false, inputStart: 0, inputEnd: 0 }],
  groups: [{ label: `John 3:${verse}`, verses: [] }],
  strongs: null,
  map: null,
})
const PRACTICE: Shown = { ...passage(16), hidden: ['43.3.16/3'] }
const MAP: Shown = { passages: [], groups: [], strongs: null, map: { id: 'm', title: 'Map', credit: '', view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } } as Shown['map'] }

let api: ReturnType<typeof fakeControlApi>
beforeEach(() => {
  api = fakeControlApi()
})
const sent = () => (api.present.mock.calls as unknown as [DisplayState][]).at(-1)![0]
const setUp = (first: Shown, follow: boolean) => {
  const now = { next: first }
  const state = { follow, setFollow: () => {} }
  const h = renderHook(() => usePresenting(now.next, state))
  act(() => h.current.start())
  return { h, now }
}

describe('practice on the display', () => {
  it('nothing else gets through until it is finished', () => {
    const { h } = setUp(passage(1), false)
    act(() => h.current.markReading('43.3.16'))
    act(() => h.current.practice(PRACTICE))
    expect(sent()).toMatchObject({ groups: PRACTICE.groups, hidden: PRACTICE.hidden })
    expect(sent().reading).toBeUndefined()
    expect(h.current.reading).toBeNull()
    api.present.mockClear()
    act(() => {
      h.current.send()
      h.current.showNow(passage(2))
      h.current.showReading(passage(3))
      h.current.markReading('43.3.17')
    })
    expect(api.present).not.toHaveBeenCalled()
    act(() => h.current.finishPractice())
    expect(sent()).toMatchObject({ groups: passage(1).groups, reading: '43.3.17' })
    act(() => h.current.showNow(passage(2)))
    expect(sent().groups).toEqual(passage(2).groups)
  })
  it('puts back a map, and nothing at all', () => {
    for (const before of [MAP, { passages: [], groups: [], strongs: null, map: null }]) {
      const { h } = setUp(before, false)
      act(() => h.current.practice(PRACTICE))
      act(() => h.current.finishPractice())
      expect(sent()).toEqual({ groups: before.groups, strongs: null, map: before.map, blank: false })
      api.present.mockClear()
      act(() => h.current.finishPractice())
      expect(api.present).not.toHaveBeenCalled()
    }
  })
  it('Follow waits, then shows what was chosen meanwhile', () => {
    const { h, now } = setUp(passage(1), true)
    act(() => h.current.practice(PRACTICE))
    api.present.mockClear()
    now.next = passage(5)
    act(() => h.current.practice({ ...PRACTICE, hidden: [] })) // draws again with the new selection
    act(() => h.current.toggleBlank())
    expect(sent().groups).toEqual(PRACTICE.groups)
    act(() => h.current.finishPractice())
    expect(sent()).toMatchObject({ groups: passage(5).groups, blank: false })
  })
})
