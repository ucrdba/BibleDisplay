import { describe, expect, it } from 'vitest'
import { parseSectionTitle } from '../../data/lib/audio/sections'

describe('parseSectionTitle', () => {
  it('reads the titles LibriVox uses', () => {
    expect(parseSectionTitle('Genesis Ch. 1 - 14')).toEqual(Array.from({ length: 14 }, (_, i) => `Gen ${i + 1}`))
    expect(parseSectionTitle('Psalms 138 - 150')).toHaveLength(13)
    expect(parseSectionTitle('Phillipians Ch. 1 - 4')).toEqual(['Phil 1', 'Phil 2', 'Phil 3', 'Phil 4'])
    expect(parseSectionTitle('Nahum Ch. 1- 3')).toEqual(['Nah 1', 'Nah 2', 'Nah 3'])
    expect(parseSectionTitle('Revelation Ch.1 - 17')).toHaveLength(17)
    expect(parseSectionTitle('Deuteronomy Ch.12 - 25')![0]).toBe('Deut 12')
    expect(parseSectionTitle('Obadiah Ch. 1')).toEqual(['Obad 1'])
    expect(parseSectionTitle('1 Kings Ch. 22')).toEqual(['1Kgs 22'])
  })

  it('refuses what it cannot read', () => {
    expect(parseSectionTitle('Introduction')).toBeNull()
    expect(parseSectionTitle('Genesis Ch. 49 - 51')).toBeNull()
    expect(parseSectionTitle('Genesis Ch. 5 - 3')).toBeNull()
  })
})
