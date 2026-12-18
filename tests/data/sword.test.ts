import { describe, expect, it } from 'vitest'
import { readZCom, SwordError, testamentSlots } from '../../data/lib/commentary/sword'
import { makeZCom } from '../helpers/swordFixture'

describe('testamentSlots', () => {
  it('has two headings, then each book’s introduction and each chapter’s introduction and verses', () => {
    const slots = testamentSlots('nt', { 40: [2], 41: [1, 1] })
    expect(slots.slice(0, 9)).toEqual([
      null,
      null,
      { book: 40, chapter: 0, verse: 0 },
      { book: 40, chapter: 1, verse: 0 },
      { book: 40, chapter: 1, verse: 1 },
      { book: 40, chapter: 1, verse: 2 },
      { book: 41, chapter: 0, verse: 0 },
      { book: 41, chapter: 1, verse: 0 },
      { book: 41, chapter: 1, verse: 1 },
    ])
    // Books 42-66 have no chapters here, so only their introduction slots follow Mark 2.
    expect(slots.length).toBe(2 + 4 + 5 + 25)
    expect(testamentSlots('ot', {}).length).toBe(2 + 39)
  })
})

describe('readZCom', () => {
  it('reads each slot’s note, empty slots and shared ones, for both index sizes', () => {
    for (const driver of ['zCom', 'zCom4'] as const) {
      const entries = readZCom(makeZCom([null, 'One', 'link', null, 'Two'], driver), driver)
      expect(entries.map(e => e.text)).toEqual(['', 'One', 'One', '', 'Two'])
      expect(entries[1]).toMatchObject({ block: 0, offset: 0, size: 3 })
      expect(entries[2]).toMatchObject({ block: 0, offset: 0, size: 3 })
      expect(entries[4]).toMatchObject({ block: 0, offset: 3, size: 3 })
    }
  })

  it('refuses index files of the wrong size', () => {
    const z = makeZCom(['One'], 'zCom')
    expect(() => readZCom(z, 'zCom4')).toThrow(SwordError)
  })
})
