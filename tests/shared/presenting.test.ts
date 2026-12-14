import { describe, expect, it } from 'vitest'
import { parseReferences } from '../../src/shared/parser'
import { NOTHING_SHOWN, shownLabel, toDisplayState, wouldChange, type Shown } from '../../src/shared/presenting'
import type { StrongsEntry } from '../../src/shared/types'
import { fakeIndex } from '../helpers/fakeIndex'

const entry = (id: string): StrongsEntry => ({ id, lemma: '', xlit: '', pron: '', derivation: '', definition: '', kjvDef: '' })
const shown = (text: string, strongs: string | null = null): Shown => ({
  passages: parseReferences(text, fakeIndex).groups, groups: [], strongs: strongs === null ? null : { entry: entry(strongs), mark: null },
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
    expect(toDisplayState(NOTHING_SHOWN, true)).toEqual({ groups: [], strongs: null, blank: true })
  })
})
