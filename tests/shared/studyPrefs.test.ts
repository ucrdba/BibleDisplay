import { describe, expect, it } from 'vitest'
import { DEFAULT_STUDY_PREFS, normalizeStudyPrefs, stepReadingSize } from '../../src/shared/studyPrefs'

describe('normalizeStudyPrefs', () => {
  it('uses the defaults for missing or damaged values', () => {
    expect(normalizeStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS)
    expect(normalizeStudyPrefs({ theme: 'pink', view: 3, text: { font: '', size: 'big', numbers: 'yes', layout: 'x' }, chapter: 9 })).toEqual(
      DEFAULT_STUDY_PREFS,
    )
  })

  it('keeps good values', () => {
    const prefs = {
      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 },
    }
    expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
  })

  it('keeps the text size within limits', () => {
    expect(normalizeStudyPrefs({ text: { size: 500 } }).text.size).toBe(60)
    expect(normalizeStudyPrefs({ text: { size: 1 } }).text.size).toBe(10)
  })
})

describe('stepReadingSize', () => {
  it('steps by 2 and stops at the limits', () => {
    expect(stepReadingSize(18, 1)).toBe(20)
    expect(stepReadingSize(18, -1)).toBe(16)
    expect(stepReadingSize(60, 1)).toBe(60)
    expect(stepReadingSize(10, -1)).toBe(10)
  })
})
