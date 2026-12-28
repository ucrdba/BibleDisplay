import { describe, expect, it } from 'vitest'
import { normalizeSectionSizes, stepSectionSize } from '../../src/shared/sectionSize'

describe('section sizes', () => {
  it('go in steps of 10, from 80 to 200', () => {
    expect([stepSectionSize(100, 1), stepSectionSize(100, -1), stepSectionSize(200, 1), stepSectionSize(80, -1)]).toEqual([110, 90, 200, 80])
  })
  it('keep good sizes, and nothing else', () => {
    expect(normalizeSectionSizes({ strongs: 150, maps: 900, notes: 1, browse: 100, display: 150, crossrefs: 'big', other: 120 })).toEqual({
      strongs: 150,
      maps: 200,
      notes: 80,
    })
    for (const bad of [null, 'big', 7]) expect(normalizeSectionSizes(bad)).toEqual({})
  })
})
