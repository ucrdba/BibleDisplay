import { describe, expect, it } from 'vitest'
import { besides, findMissing, findMoved, missingAsText, namesOf, normalizeCompare, toTranslation, type TranslationInfo } from '../../src/shared/compare'
import { NOTHING_SHOWN, textKey, toDisplayState, wouldChange, type Shown } from '../../src/shared/presenting'
import { normalizeStudyPrefs } from '../../src/shared/studyPrefs'
import type { DisplayGroup } from '../../src/shared/types'

const info = (id: string, short: string): TranslationInfo => ({ id, short, name: short, copyright: '', terms: '' })
const INFOS = [info('asv', 'ASV'), info('web', 'World English'), info('bsb', 'Berean')]
const group = (...verses: [number, number, number][]): DisplayGroup => ({
  label: 'x',
  verses: verses.map(([bookId, chapter, verse]) => ({ bookId, chapter, verse, text: 'k', redLetter: [], highlights: [] })),
})

describe('the saved choices', () => {
  it('are none ticked, and the class sees them, until changed', () => {
    expect(normalizeStudyPrefs({}).compare).toEqual({ ids: [], on: true, classSees: true })
  })
  it('survive anything saved wrongly', () => {
    expect(normalizeCompare({ ids: ['bsb', 3, '', 'bsb', null, 'asv'], on: 0, classSees: 'no' })).toEqual({ ids: ['bsb', 'asv'], on: true, classSees: true })
    expect(normalizeCompare({ ids: 'bsb', on: false, classSees: false })).toEqual({ ids: [], on: false, classSees: false })
    expect(normalizeCompare(7)).toEqual({ ids: [], on: true, classSees: true })
  })
})

describe('the verses beside these', () => {
  const web = toTranslation(INFOS[1], [
    [45, 14, 23, 'a', null, null],
    [45, 16, 25, 'b', [[0, 1]], '14:24'],
    [40, 1, 1, 'c', null, null],
  ])
  it('are found under the KJV numbers, over several passages, without those that are not there', () => {
    expect(besides([web], [group([45, 16, 24], [45, 16, 25]), group([40, 1, 1])])).toEqual([
      { id: 'web', short: 'World English', verses: { '45.16.25': { text: 'b', redLetter: [{ start: 0, end: 1 }], own: '14:24' }, '40.1.1': { text: 'c', redLetter: [] } } },
    ])
  })
  it('leave out a translation that could not be read', () => {
    expect(besides([{ id: 'asv', short: 'ASV', verses: null }, web], [group([40, 1, 1])]).map(o => o.id)).toEqual(['web'])
  })
})

describe('the list of missing verses', () => {
  const kjv: [number, number, number, string][] = [[40, 17, 20, 'a'], [40, 17, 21, 'b'], [44, 8, 37, 'c']]
  const list = findMissing(kjv, [{ id: 'asv', keys: new Set(['40.17.20']) }, { id: 'web', keys: new Set(['40.17.20', '40.17.21']) }])
  it('is in Bible order and says which translations', () => {
    expect(list.map(v => [v.verse, v.notIn])).toEqual([[21, ['asv']], [37, ['asv', 'web']]])
  })
  it('is copied as text', () => {
    expect(missingAsText(list, INFOS)).toBe(
      'Verses of the King James Version that are not in another translation\n\nMatthew 17:21 (not in ASV)\nb\n\nActs 8:37 (not in ASV and World English)\nc',
    )
    expect(namesOf(['bsb', 'asv', 'web'], INFOS)).toBe('ASV, World English and Berean')
  })
  it('joins moved verses into passages only while both numbers run on', () => {
    const at = (chapter: number, verse: number, c: number, v: number) => ({ at: { bookId: 45, chapter, verse }, own: { chapter: c, verse: v } })
    expect(findMoved('x', [at(16, 25, 14, 24), at(16, 26, 14, 25), at(16, 27, 15, 1)])).toEqual([
      { id: 'x', kjv: 'Romans 16:25-26', own: 'Romans 14:24-25' },
      { id: 'x', kjv: 'Romans 16:27', own: 'Romans 15:1' },
    ])
  })
})

describe('what is on the display', () => {
  const verses: Shown = { ...NOTHING_SHOWN, passages: [{ label: 'x', bookId: 1, startChapter: 1, startVerse: 1, endChapter: 1, endVerse: 1, whole: false, inputStart: 0, inputEnd: 0 }], groups: [group([1, 1, 1])] }
  const compared: Shown = { ...verses, others: [{ id: 'asv', short: 'ASV', verses: {} }] }
  it('changes with the translations, but is the same passage', () => {
    expect(wouldChange(verses, compared)).toBe(true)
    expect(wouldChange(compared, { ...compared, others: [{ ...compared.others![0], id: 'web' }] })).toBe(true)
    expect(textKey(verses)).toBe(textKey(compared))
  })
  it('has them only when there are some', () => {
    expect(toDisplayState(compared, false).others).toHaveLength(1)
    expect('others' in toDisplayState(verses, false)).toBe(false)
  })
})
