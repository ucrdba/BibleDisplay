// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useReading } from '../../src/renderer/src/control/useReading'
import { createIndex } from '../../src/shared/bibleIndex'
import type { DisplayGroup, RefGroup } from '../../src/shared/types'
import { COUNTS, fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const index = createIndex(COUNTS)
const JOHN_3 = { bookId: 43, chapter: 3 }
const V16 = { ...JOHN_3, verse: 16 }

describe('useReading', () => {
  it('opens a whole chapter and asks to scroll to a verse', async () => {
    fakeControlApi()
    const h = renderHook(() => useReading(index))
    expect(h.current.group).toBeNull()
    await settle(() => h.current.open(JOHN_3, V16))
    expect(h.current.chapter).toEqual(JOHN_3)
    expect(h.current.group!.verses).toHaveLength(40)
    expect(h.current.target.verse).toEqual(V16)
  })

  it('only scrolls when the chapter is already open', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3))
    const before = h.current.target.n
    await settle(() => h.current.open(JOHN_3, V16))
    expect(api.loadGroups).toHaveBeenCalledTimes(1)
    expect(h.current.target).toEqual({ verse: V16, n: before + 1 })
  })

  it('reloads without scrolling', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3, V16))
    const { n } = h.current.target
    await settle(() => h.current.reload())
    expect(api.loadGroups).toHaveBeenCalledTimes(2)
    expect(h.current.target.n).toBe(n)
  })

  it('keeps only the newest chapter when loads finish out of order', async () => {
    const waiting: (() => void)[] = []
    fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    const h = renderHook(() => useReading(index))
    await settle(() => {
      h.current.open({ bookId: 1, chapter: 1 })
      h.current.open(JOHN_3)
    })
    await settle(() => waiting[1]())
    await settle(() => waiting[0]())
    expect(h.current.chapter).toEqual(JOHN_3)
  })

  it('stays on the open chapter when the next one cannot be loaded', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useReading(index))
    await settle(() => h.current.open(JOHN_3))
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await settle(() => h.current.open({ bookId: 43, chapter: 4 }))
    expect(h.current.chapter).toEqual(JOHN_3)
    expect(h.current.error).toBe('Could not open John 4: disk gone')
  })
})
