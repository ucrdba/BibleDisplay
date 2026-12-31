import { describe, expect, it } from 'vitest'
import { FIND_SECTIONS, moveSection, normalizeFindOrder, normalizeStudyOrder, stepSection, STUDY_SECTIONS } from '../../src/shared/studyOrder'
import { normalizeStudyPrefs } from '../../src/shared/studyPrefs'

const USUAL = ['display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'topics']

describe('the order of the Study sections', () => {
  it('is the usual one until it is changed', () => {
    expect(STUDY_SECTIONS).toEqual(USUAL)
    for (const bad of [undefined, null, 'maps', {}, []]) expect(normalizeStudyOrder(bad)).toEqual(USUAL)
    expect(normalizeStudyPrefs({}).studyOrder).toEqual(USUAL)
  })
  it('keeps a saved order; sections it does not have go at the bottom, and unknown or repeated ones are dropped', () => {
    expect(normalizeStudyPrefs({ studyOrder: ['notes', 'maps', 'browse', 7, 'notes', 'strongs'] }).studyOrder).toEqual([
      'notes', 'maps', 'strongs', 'display', 'harmony', 'crossrefs', 'commentary', 'dictionary', 'topics',
    ])
  })
  it('keeps the order of the Find sections apart from it', () => {
    expect(FIND_SECTIONS).toEqual(['browse', 'search', 'lists'])
    for (const bad of [undefined, null, 'browse', {}, []]) expect(normalizeFindOrder(bad)).toEqual(FIND_SECTIONS)
    const prefs = normalizeStudyPrefs({ findOrder: ['search', 'maps', 'search', 'browse'] })
    expect(prefs.findOrder).toEqual(['search', 'browse', 'lists'])
    expect(prefs.studyOrder).toEqual(USUAL)
  })
  it('moves a section before or after another', () => {
    const order = normalizeStudyOrder(USUAL)
    expect(moveSection(order, 'dictionary', 'maps', 'before').slice(0, 3)).toEqual(['display', 'dictionary', 'maps'])
    expect(moveSection(order, 'display', 'strongs', 'after').slice(0, 4)).toEqual(['maps', 'harmony', 'strongs', 'display'])
    expect(moveSection(order, 'notes', 'notes', 'after')).toEqual(USUAL)
  })
  it('steps past sections that are not in the column just now, and stops at the ends', () => {
    const order = normalizeStudyOrder(USUAL)
    const shown = order.filter(p => p !== 'display' && p !== 'crossrefs' && p !== 'harmony')
    expect(stepSection(order, shown, 'notes', -1)).toEqual(['display', 'maps', 'harmony', 'notes', 'strongs', 'crossrefs', 'commentary', 'dictionary', 'topics'])
    expect(stepSection(order, shown, 'strongs', 1)).toEqual(['display', 'maps', 'harmony', 'crossrefs', 'notes', 'strongs', 'commentary', 'dictionary', 'topics'])
    expect(stepSection(order, shown, 'maps', -1)).toBeNull()
    expect(stepSection(order, shown, 'topics', 1)).toBeNull()
  })
})
