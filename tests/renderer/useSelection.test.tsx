// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useSelection } from '../../src/renderer/src/control/useSelection'
import { createIndex } from '../../src/shared/bibleIndex'
import { parseReferences } from '../../src/shared/parser'
import type { DisplayGroup, RefGroup } from '../../src/shared/types'
import { COUNTS, fakeControlApi, fakeGroups } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const index = createIndex(COUNTS)
const refs = (text: string) => parseReferences(text, index).groups
const plain = { ctrl: false, shift: false }
const ctrl = { ctrl: true, shift: false }
const john = (verse: number, chapter = 3) => ({ bookId: 43, chapter, verse })
const labels = (h: { current: { passages: RefGroup[] } }) => h.current.passages.map(p => p.label)

describe('useSelection', () => {
  it('loads what is set, and removes and clears passages', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.set(refs('jn 3:16, ps 23')))
    expect(labels(h)).toHaveLength(2)
    expect(h.current.groups[0].verses.map(v => v.verse)).toEqual([16])
    await settle(() => h.current.remove(0))
    expect(labels(h)).toEqual(['Psalms 23'])
    await settle(() => h.current.clear())
    expect(h.current.groups).toEqual([])
  })

  it('builds on clicks that have not loaded yet', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    let text = ''
    await settle(() => {
      h.current.pick(john(16), plain)
      h.current.pick(john(18), ctrl)
      text = h.current.pick(john(5, 1), ctrl)
    })
    expect(text).toBe('Joh 3:16, Joh 3:18, Joh 1:5')
    expect(labels(h)).toEqual(['John 3:16', 'John 3:18', 'John 1:5'])
  })

  it('selects a range with Shift, and a whole chapter', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.pick(john(16), plain))
    await settle(() => h.current.pick(john(18), { ctrl: false, shift: true }))
    expect(labels(h)).toEqual(['John 3:16-18'])
    await settle(() => h.current.pickChapter({ bookId: 43, chapter: 3 }))
    expect(h.current.groups[0].verses).toHaveLength(40)
  })

  it('keeps only the newest request when loads finish out of order', async () => {
    const waiting: (() => void)[] = []
    fakeControlApi({
      loadGroups: (groups: RefGroup[]) => new Promise<DisplayGroup[]>(resolve => waiting.push(() => resolve(fakeGroups(groups)))),
    })
    const h = renderHook(() => useSelection(index))
    const results: boolean[] = []
    await settle(() => {
      void h.current.set(refs('jn 1:1')).then(r => results.push(r))
      void h.current.set(refs('jn 3:16')).then(r => results.push(r))
    })
    await settle(() => waiting[1]())
    await settle(() => waiting[0]())
    expect(labels(h)).toEqual(['John 3:16'])
    expect(results).toEqual([true, false])
  })

  it('keeps the previous selection when a load fails, and says so', async () => {
    const api = fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.set(refs('jn 3:16')))
    api.loadGroups.mockRejectedValueOnce(new Error('disk gone'))
    await settle(() => h.current.set(refs('ps 23')))
    expect(labels(h)).toEqual(['John 3:16'])
    expect(h.current.error).toBe('Could not load the verses: disk gone')
    await settle(() => h.current.pick(john(17), ctrl))
    expect(labels(h)).toEqual(['John 3:16-17'])
    expect(h.current.error).toBeNull()
  })

  it('adds a passage at the end, once', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    await settle(() => h.current.pick(john(16), plain))
    const rom = { bookId: 45, startChapter: 5, startVerse: 8, endChapter: 5, endVerse: 8, whole: false }
    let text = ''
    await settle(() => (text = h.current.add(rom)))
    expect(text).toBe('Joh 3:16, Rom 5:8')
    expect(labels(h)).toEqual(['John 3:16', 'Romans 5:8'])
    await settle(() => (text = h.current.add(rom)))
    expect(text).toBe('Joh 3:16, Rom 5:8')
    expect(labels(h)).toEqual(['John 3:16', 'Romans 5:8'])
  })

  it('a pick that adds keeps the earlier verses', async () => {
    fakeControlApi()
    const h = renderHook(() => useSelection(index))
    let text = ''
    await settle(() => {
      h.current.pick(john(16), plain)
      text = h.current.pick(john(5, 1), plain, true)
    })
    expect(text).toBe('Joh 3:16, Joh 1:5')
    expect(labels(h)).toEqual(['John 3:16', 'John 1:5'])
  })
})
