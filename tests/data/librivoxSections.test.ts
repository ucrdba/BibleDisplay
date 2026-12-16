import { describe, expect, it } from 'vitest'
import { parseSectionTitle, sectionChapters } from '../../data/lib/audio/sections'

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

describe('sectionChapters', () => {
  it('follows the recording where a title names a chapter the file does not hold', () => {
    // "Deuteronomy Ch. 25 - 34" begins with "Chapter 26"; all of Deuteronomy 25 is in the file before.
    expect(sectionChapters('bible_019_kjv_64kb.mp3', 'Deuteronomy Ch. 25 - 34')![0]).toBe('Deut 26')
    expect(sectionChapters('bible_103_kjv_64kb.mp3', 'Acts Ch. 10 - 20')![0]).toBe('Acts 11')
  })

  it('leaves out the chapters the reading skips', () => {
    expect(sectionChapters('bible_007_kjv_64kb.mp3', 'Exodus Ch. 11 - 22')!.at(-1)).toBe('Exod 21')
    expect(sectionChapters('bible_044_kjv_64kb.mp3', '2 Chronicles Ch. 1 - 16')).not.toContain('2Chr 4')
    expect(sectionChapters('bible_050_kjv_64kb.mp3', 'Job Ch. 1 - 22')).toHaveLength(21)
  })

  it('reads every other title as it is', () => {
    expect(sectionChapters('bible_018_kjv_64kb.mp3', 'Deuteronomy Ch.12 - 25')!.at(-1)).toBe('Deut 25')
    expect(sectionChapters('bible_001_kjv_64kb.mp3', 'Introduction')).toBeNull()
  })
})
