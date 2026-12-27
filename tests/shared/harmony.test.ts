import { describe, expect, it } from 'vitest'
import {
  accountPassages, accountTags, columnGroups, entriesForChapter, entryById, entryForVerse, HARMONY, searchHarmony, stepEntry, toColumns,
} from '../../src/shared/harmony'
import { NOTHING_SHOWN, shownLabel, textKey, toDisplayState } from '../../src/shared/presenting'
import type { BibleIndex, DisplayGroup } from '../../src/shared/types'

const index: BibleIndex = { verseCount: (_b, c) => (c <= 28 ? 80 : 0) }
const entry = (id: string) => entryById(id)!
const ids = (text: string) => searchHarmony(text, index).flatMap(p => p.entries.map(e => e.id))
const groupsOf = (id: string): DisplayGroup[] => entry(id).accounts.flatMap(accountPassages).map(p => ({ label: p.label, verses: [] }))

describe('finding events', () => {
  it('names who tells each one', () => {
    expect(accountTags(entry('72'))).toBe('Mt Mk Lk Jn')
    expect(accountTags(entry('182'))).toBe('1 Cor')
  })
  it('lists the events of a chapter, with parts of long ones', () => {
    expect(entriesForChapter({ bookId: 43, chapter: 6 }).map(e => e.id)).toEqual(['72', '73', '74', '76'])
    expect(entriesForChapter({ bookId: 40, chapter: 6 }).map(e => e.id)).toEqual(['54', '54.5', '54.6'])
    expect(entriesForChapter({ bookId: 1, chapter: 1 })).toEqual([])
  })
  it('finds the event of a verse: the closest, when several have it', () => {
    expect(entryForVerse({ bookId: 41, chapter: 6, verse: 41 })?.id).toBe('72')
    expect(entryForVerse({ bookId: 40, chapter: 5, verse: 4 })?.id).toBe('54.2')
    expect(entryForVerse({ bookId: 45, chapter: 8, verse: 1 })).toBeNull()
  })
  it('searches the titles for every word, or a reference', () => {
    expect(searchHarmony(' ', index)).toBe(HARMONY)
    expect(ids('FIVE thousand')).toEqual(['72'])
    expect(ids('mk 6:41')).toEqual(['72'])
    expect(ids('mt 5:4')).toEqual(['54', '54.2'])
    expect(ids('zebra')).toEqual([])
    expect(searchHarmony('mustard', null).flatMap(p => p.entries)).toHaveLength(1)
  })
})

describe('going through the events', () => {
  const step = (id: string, dir: 1 | -1) => stepEntry(entry(id), dir)?.id
  it('goes from event to event, past the parts', () => {
    expect([step('53', 1), step('54', 1), step('55', -1), step('128a', 1)]).toEqual(['54', '55', '54', '128b'])
    expect([step('1', -1), step('184', 1)]).toEqual([undefined, undefined])
  })
  it('goes from part to part, then on', () => {
    expect([step('54.1', 1), step('54.9', 1), step('54.1', -1)]).toEqual(['54.2', '55', '54'])
  })
})

describe('the accounts side by side', () => {
  it('takes the ticked ones, each with all its passages', () => {
    const e = entry('166')
    const all = toColumns(e, groupsOf('166'), new Set())
    expect(all.columns).toEqual({
      title: 'The veil rent, and the centurion\'s words',
      accounts: [{ label: 'Matthew 27:51-56', count: 1 }, { label: 'Mark 15:38-41', count: 1 }, { label: 'Luke 23:45, 47-49', count: 2 }],
    })
    const luke = toColumns(e, groupsOf('166'), new Set([40, 41]))
    expect(luke.passages.map(p => p.label)).toEqual(['Luke 23:45', 'Luke 23:47-49'])
    expect(columnGroups(all.groups, all.columns)[2].groups).toEqual(luke.groups)
  })
  it('tells the display, and a tick is a change', () => {
    const all = { ...NOTHING_SHOWN, ...toColumns(entry('72'), groupsOf('72'), new Set()) }
    const two = { ...NOTHING_SHOWN, ...toColumns(entry('72'), groupsOf('72'), new Set([40, 43])) }
    expect(toDisplayState(all, false).columns).toEqual(all.columns)
    expect(toDisplayState(NOTHING_SHOWN, false)).not.toHaveProperty('columns')
    expect(textKey(all)).not.toBe(textKey(two))
    // The same verses one under another are something else.
    expect(textKey(all)).not.toBe(textKey({ ...all, columns: undefined }))
    expect(shownLabel(all, false)).toBe('Harmony: Feeding the five thousand')
  })
})
