import { describe, expect, it } from 'vitest'
import { createIndex } from '../../src/shared/bibleIndex'
import { firstVerses, groupPoints, isTopicWork, refsOf } from '../../src/shared/topics'
import { COUNTS } from '../helpers/fakeControlApi'

// Every chapter has 40 verses.
const index = createIndex(COUNTS)
const cut = (refs: string) => {
  const f = firstVerses(refs, index)!
  return [`${f.group.startChapter}:${f.group.startVerse}-${f.group.endChapter}:${f.group.endVerse}`, f.until]
}

describe('topics', () => {
  it('puts points under their headings', () => {
    const p = (under: boolean) => ({ under, runs: ['x'] })
    expect(groupPoints([p(false), p(false), p(true), p(true), p(false)])).toEqual([{ at: 0, under: [] }, { at: 1, under: [2, 3] }, { at: 4, under: [] }])
    // One with nothing before it stands alone.
    expect(groupPoints([p(true)])).toEqual([{ at: 0, under: [] }])
  })
  it('lists the references of a point', () => {
    expect(refsOf({ under: false, runs: ['a', { refs: 'Joh 3:16', text: '16' }, { see: 'sin', text: 'SIN' }, { refs: 'Rom 8', text: '8' }] })).toEqual(['Joh 3:16', 'Rom 8'])
  })
  it('takes the first five verses of a longer passage', () => {
    expect(cut('Joh 3:16')).toEqual(['3:16-3:16', null])
    expect(cut('Joh 3:16-20')).toEqual(['3:16-3:20', null])
    expect(cut('Joh 3:16-29')).toEqual(['3:16-3:20', 'verse 29'])
    expect(cut('Joh 3:38-4:9')).toEqual(['3:38-4:2', '4:9'])
    expect(cut('Rom 8')).toEqual(['8:1-8:5', 'verse 40'])
    expect(firstVerses('nothing', index)).toBeNull()
  })
  it('knows the books', () => {
    expect([isTopicWork('nave'), isTopicWork('torrey'), isTopicWork('easton')]).toEqual([true, true, false])
  })
})
