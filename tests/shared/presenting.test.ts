import { describe, expect, it } from 'vitest'
import { parseReferences } from '../../src/shared/parser'
import { NOTHING_SHOWN, shownLabel, toDisplayState, wouldChange, type Shown } from '../../src/shared/presenting'
import type { DisplayMap } from '../../src/shared/maps'
import type { StrongsEntry } from '../../src/shared/types'
import { fakeIndex } from '../helpers/fakeIndex'

const entry = (id: string): StrongsEntry => ({ id, lemma: '', xlit: '', pron: '', derivation: '', definition: '', kjvDef: '' })
const shown = (text: string, strongs: string | null = null): Shown => ({
  passages: parseReferences(text, fakeIndex).groups, groups: [], map: null, strongs: strongs === null ? null : { entry: entry(strongs), mark: null },
})

describe('wouldChange', () => {
  it('compares the passages, in order', () => {
    expect(wouldChange(shown('jn 3:16'), shown('john 3.16'))).toBe(false)
    expect(wouldChange(shown('jn 3:16'), shown('jn 3:17'))).toBe(true)
    expect(wouldChange(shown('jn 3:16, ps 23'), shown('ps 23, jn 3:16'))).toBe(true)
    expect(wouldChange(shown('jn 3:16'), NOTHING_SHOWN)).toBe(true)
  })

  it("compares the Strong's entry, but only when there are verses to show it with", () => {
    expect(wouldChange(shown('jn 3:16'), shown('jn 3:16', 'G25'))).toBe(true)
    expect(wouldChange(shown('jn 3:16', 'G25'), shown('jn 3:16', 'G25'))).toBe(false)
    expect(wouldChange(NOTHING_SHOWN, shown('', 'G25'))).toBe(false)
  })
})

describe('shownLabel', () => {
  it('names the passages, or nothing, and says when blanked', () => {
    expect(shownLabel(shown('jn 3:16, ps 23'), false)).toBe('John 3:16, Psalms 23')
    expect(shownLabel(NOTHING_SHOWN, false)).toBe('nothing')
    expect(shownLabel(shown('ps 23'), true)).toBe('Psalms 23 (blank)')
  })
})

describe('toDisplayState', () => {
  it('holds exactly what the display needs', () => {
    expect(toDisplayState(NOTHING_SHOWN, true)).toEqual({ groups: [], strongs: null, blank: true, map: null })
  })
})

describe('maps', () => {
  const map = (cx = 0.5): DisplayMap => ({
    id: 'biblica-acts-13', title: 'Acts 13', credit: 'c', width: 4000, height: 3000, view: { cx, cy: 0.5, w: 1, h: 1 },
  })
  const onMap = (m: DisplayMap): Shown => ({ ...NOTHING_SHOWN, map: m })

  it('changes when the map or its view changes, ignoring float noise', () => {
    expect(wouldChange(onMap(map()), onMap(map()))).toBe(false)
    expect(wouldChange(onMap(map(0.5)), onMap(map(0.5 + 1e-9)))).toBe(false)
    expect(wouldChange(onMap(map(0.5)), onMap(map(0.6)))).toBe(true)
    expect(wouldChange(onMap(map()), onMap({ ...map(), id: 'other' }))).toBe(true)
    expect(wouldChange(shown('jn 3:16'), onMap(map()))).toBe(true)
  })

  it('names the map on the display', () => {
    expect(shownLabel(onMap(map()), false)).toBe('Map: Acts 13')
    expect(shownLabel(onMap(map()), true)).toBe('Map: Acts 13 (blank)')
  })

  it('sends the map', () => {
    expect(toDisplayState(onMap(map()), false)).toEqual({ groups: [], strongs: null, blank: false, map: map() })
  })
})
