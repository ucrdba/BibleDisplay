import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSourceList, jpegSize, toEntry, type SourceMap } from '../../data/lib/maps/sourceList'
import { MAP_PERIODS, validateCatalog } from '../../src/shared/maps'

const LIST: SourceMap[] = JSON.parse(readFileSync(join(process.cwd(), 'data', 'maps', 'maps.json'), 'utf8')).maps
const DIR = join(process.cwd(), 'resources', 'maps')
const CATALOG = join(DIR, 'catalog.json')

describe('data/maps/maps.json', () => {
  it('lists 52 Biblica maps and 29 Smith maps with nothing wrong', () => {
    expect(checkSourceList(LIST)).toEqual([])
    expect(LIST.filter(m => m.source === 'biblica')).toHaveLength(52)
    expect(LIST.filter(m => m.source === 'smith1915')).toHaveLength(29)
  })

  it('has maps in every period', () => {
    for (const period of MAP_PERIODS) expect(LIST.some(m => m.period === period)).toBe(true)
  })

  it('reports what is wrong', () => {
    const bad: SourceMap = { ...LIST[0], license: 'CC BY 4.0', tags: [['Nowhere', 1, 1, 1]] }
    expect(checkSourceList([LIST[1], bad, { ...LIST[1], file: 'other.png' }])).toEqual([
      `${bad.id}: the license should be CC BY-SA 4.0`,
      `${bad.id}: bad title, period or chapter tags`,
      `${LIST[1].id}: the id is used twice`,
    ])
  })
})

describe.skipIf(!existsSync(CATALOG))('resources/maps/catalog.json', () => {
  // describe bodies run even when skipped, so do not read a catalog that is not there
  const raw = existsSync(CATALOG) ? JSON.parse(readFileSync(CATALOG, 'utf8')) : { version: 1, maps: [] }
  const maps = validateCatalog(raw)

  it('is the list, entry for entry, with the pictures’ sizes', () => {
    expect(maps).toHaveLength(raw.maps.length)
    expect(maps.map(m => m.id)).toEqual(LIST.map(m => m.id))
    for (const [i, m] of maps.entries()) expect(m).toEqual(toEntry(LIST[i], m))
  })

  const pictures = maps.filter(m => existsSync(join(DIR, `${m.id}.jpg`)))
  it.skipIf(pictures.length === 0)('has every picture, at its stated size and at most 3000 pixels', () => {
    expect(pictures).toHaveLength(maps.length)
    for (const m of maps) {
      const size = jpegSize(readFileSync(join(DIR, `${m.id}.jpg`)))
      expect([m.id, size]).toEqual([m.id, { width: m.width, height: m.height }])
      expect(Math.max(m.width, m.height)).toBeLessThanOrEqual(3000)
    }
  })
})
