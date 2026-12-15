import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { loadMapCatalog, mapIdFromUrl, mapPicturePath } from '../../src/main/mapCatalog'
import { ACTS_13, SAMPLE_MAPS } from '../helpers/fakeMaps'

const dirWith = (catalog: string | null) => {
  const dir = mkdtempSync(join(tmpdir(), 'maps-'))
  if (catalog !== null) writeFileSync(join(dir, 'catalog.json'), catalog)
  return dir
}

describe('loadMapCatalog', () => {
  it('reads the maps', () => {
    expect(loadMapCatalog(dirWith(JSON.stringify({ version: 1, maps: SAMPLE_MAPS })))).toEqual(SAMPLE_MAPS)
  })

  it('has no maps when the catalog is missing or unreadable', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(loadMapCatalog(dirWith(null))).toEqual([])
    expect(loadMapCatalog(dirWith('{ not json'))).toEqual([])
    quiet.mockRestore()
  })
})

describe('mapPicturePath and mapIdFromUrl', () => {
  it('gives the picture of a map in the catalog', () => {
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, ACTS_13.id)).toBe(join('C:/maps', 'biblica-acts-13.jpg'))
  })

  it('gives nothing for anything else, so no other file can be asked for', () => {
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, 'catalog')).toBeNull()
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, '..')).toBeNull()
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, '')).toBeNull()
  })

  it('reads the id from the address', () => {
    expect(mapIdFromUrl('bible-map://biblica-acts-13/')).toBe('biblica-acts-13')
    expect(mapIdFromUrl('not a url')).toBe('')
  })
})
