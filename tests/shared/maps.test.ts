import { describe, expect, it } from 'vitest'
import {
  filterMaps,
  groupByPeriod,
  MAP_CREDIT,
  mapsForChapter,
  mapUrl,
  toDisplayMap,
  validateCatalog,
  validTag,
} from '../../src/shared/maps'
import { ACTS_13, EXODUS, PAUL, SAMPLE_MAPS, SMITH_CHRIST } from '../helpers/fakeMaps'

describe('validTag', () => {
  it('accepts chapters inside the book', () => {
    expect(validTag({ bookId: 44, from: 13, to: 14, weight: 1 })).toEqual({ bookId: 44, from: 13, to: 14, weight: 1 })
  })

  it('refuses unknown books, chapters past the end, reversed ranges and other weights', () => {
    expect(validTag({ bookId: 67, from: 1, to: 1, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 1, to: 29, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 5, to: 4, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 0, to: 4, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 1, to: 4, weight: 3 })).toBeNull()
    expect(validTag('Acts 13')).toBeNull()
  })
})

describe('validateCatalog', () => {
  it('keeps good entries in order', () => {
    expect(validateCatalog({ version: 1, maps: SAMPLE_MAPS })).toEqual(SAMPLE_MAPS)
  })

  it('leaves out bad entries and repeated ids, keeping the rest', () => {
    const maps = [
      EXODUS,
      { ...PAUL, id: 'Bad Id' },
      { ...PAUL, period: 'Somewhere' },
      { ...PAUL, source: 'other' },
      { ...PAUL, width: 0 },
      { ...PAUL, title: ' ' },
      { ...PAUL, chapters: [{ bookId: 44, from: 1, to: 99, weight: 1 }] },
      { ...EXODUS, title: 'Again' },
      ACTS_13,
    ]
    expect(validateCatalog({ version: 1, maps })).toEqual([EXODUS, ACTS_13])
  })

  it('has no maps when the catalog is not one', () => {
    expect(validateCatalog(null)).toEqual([])
    expect(validateCatalog({ version: 2, maps: SAMPLE_MAPS })).toEqual([])
    expect(validateCatalog({ version: 1 })).toEqual([])
  })
})

describe('mapsForChapter', () => {
  it('lists the maps about the chapter first, then broader ones, then by catalog order', () => {
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 13 })).toEqual([ACTS_13, PAUL])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 20 })).toEqual([PAUL])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 43, chapter: 3 })).toEqual([SMITH_CHRIST])
  })

  it('finds nothing for a chapter no map is tagged with', () => {
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 1, chapter: 1 })).toEqual([])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 12 })).toEqual([])
  })
})

describe('filterMaps', () => {
  it('keeps titles containing every typed word, ignoring case', () => {
    expect(filterMaps(SAMPLE_MAPS, 'PAUL')).toEqual([PAUL])
    expect(filterMaps(SAMPLE_MAPS, 'palestine christ')).toEqual([SMITH_CHRIST])
    expect(filterMaps(SAMPLE_MAPS, 'christ paul')).toEqual([])
  })

  it('keeps everything for an empty filter', () => {
    expect(filterMaps(SAMPLE_MAPS, '  ')).toEqual(SAMPLE_MAPS)
  })
})

describe('groupByPeriod', () => {
  it('follows the periods in order and leaves out empty ones', () => {
    expect(groupByPeriod(SAMPLE_MAPS)).toEqual([
      { period: 'Patriarchs and Exodus', maps: [EXODUS] },
      { period: 'Life of Jesus', maps: [SMITH_CHRIST] },
      { period: 'Acts and the Letters', maps: [PAUL, ACTS_13] },
    ])
  })
})

describe('mapUrl and toDisplayMap', () => {
  it('addresses a picture by id', () => {
    expect(mapUrl('biblica-acts-13')).toBe('bible-map://biblica-acts-13/')
  })

  it('gives the display what it needs and nothing more', () => {
    const view = { cx: 0.5, cy: 0.5, w: 1, h: 1 }
    expect(toDisplayMap(ACTS_13, view)).toEqual({
      id: 'biblica-acts-13', title: 'Acts 13', credit: MAP_CREDIT.biblica, width: 4000, height: 3000, view,
    })
  })
})
