import { describe, expect, it } from 'vitest'
import { DEFAULT_COLUMN_WIDTHS } from '../../src/shared/columns'
import { DEFAULT_STUDY_PREFS, normalizeStudyPrefs, stepNoteSize, stepReadingSize } from '../../src/shared/studyPrefs'

describe('normalizeStudyPrefs', () => {
  it('uses the defaults for missing or damaged values', () => {
    expect(normalizeStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS)
    expect(normalizeStudyPrefs({ theme: 'pink', view: 3, text: { font: '', size: 'big', numbers: 'yes', layout: 'x' }, chapter: 9 })).toEqual(
      DEFAULT_STUDY_PREFS,
    )
  })

  it('keeps good values', () => {
    const prefs = {
      theme: 'dark', view: 'selected', text: { font: 'Arial', size: 24, numbers: false, layout: 'paragraph' }, chapter: { bookId: 43, chapter: 3 }, map: null, harmony: '72', front: 'harmony', follow: false, lessonKeys: false, captions: false, markReading: false, followAudio: true,
      clicks: { crossRef: 'add', search: 'add', browse: 'add' },
      columns: DEFAULT_COLUMN_WIDTHS,
      commentary: 'jfb',
      dictionary: 'smith',
      topics: 'torrey',
      verseTopics: false,
      studyOrder: ['notes', 'maps', 'display', 'harmony', 'strongs', 'crossrefs', 'commentary', 'dictionary', 'topics'],
      findOrder: ['search', 'lists', 'browse'],
      sectionSizes: { strongs: 150 },
      planTitle: 'Our church',
      classEnds: '10:45',
      teacherNoteSize: 40,
      compare: { ids: ['bsb'], on: false, classSees: false },
      workButtons: 'menu',
    }
    expect(normalizeStudyPrefs(prefs)).toEqual(prefs)
  })

  it('keeps only a real end of class, and a note size that can be read', () => {
    expect(normalizeStudyPrefs({})).toMatchObject({ classEnds: null, teacherNoteSize: 28 })
    expect(normalizeStudyPrefs({ classEnds: '25:00', teacherNoteSize: 500 })).toMatchObject({ classEnds: null, teacherNoteSize: 72 })
    expect(normalizeStudyPrefs({ classEnds: 1045, teacherNoteSize: 'big' })).toMatchObject({ classEnds: null, teacherNoteSize: 28 })
    expect(stepNoteSize(28, 1)).toBe(32)
    expect(stepNoteSize(18, -1)).toBe(18)
  })

  it('forgets an event that is not in the harmony', () => {
    const { harmony, front } = normalizeStudyPrefs({ harmony: '999', front: 'harmony' })
    expect({ harmony, front }).toEqual({ harmony: null, front: 'text' })
  })

  it('keeps the text size within limits', () => {
    expect(normalizeStudyPrefs({ text: { size: 500 } }).text.size).toBe(60)
    expect(normalizeStudyPrefs({ text: { size: 1 } }).text.size).toBe(10)
  })
})

describe('normalizeStudyPrefs: column widths', () => {
  it('keeps the column widths, or the standard ones', () => {
    expect(DEFAULT_STUDY_PREFS.columns).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeStudyPrefs({ columns: { find: 350, study: 400 } }).columns).toEqual({ find: 350, study: 400 })
    expect(normalizeStudyPrefs({ columns: 'wide' }).columns).toEqual(DEFAULT_COLUMN_WIDTHS)
  })
})

describe('normalizeStudyPrefs: markReading', () => {
  it('is on unless it was turned off', () => {
    expect([{}, { markReading: false }, { markReading: 'no' }].map(p => normalizeStudyPrefs(p).markReading)).toEqual([true, false, true])
  })
})

describe('normalizeStudyPrefs: captions', () => {
  it('shows captions on the Help videos by default, and keeps a saved choice', () => {
    expect(DEFAULT_STUDY_PREFS.captions).toBe(true)
    expect(normalizeStudyPrefs({}).captions).toBe(true)
    expect(normalizeStudyPrefs({ captions: false }).captions).toBe(false)
    expect(normalizeStudyPrefs({ captions: 'no' }).captions).toBe(true)
  })
})

describe('normalizeStudyPrefs: lesson keys', () => {
  it('lets Page Down / Page Up step a lesson by default, and keeps a saved choice', () => {
    expect(DEFAULT_STUDY_PREFS.lessonKeys).toBe(true)
    expect(normalizeStudyPrefs({}).lessonKeys).toBe(true)
    expect(normalizeStudyPrefs({ lessonKeys: false }).lessonKeys).toBe(false)
    expect(normalizeStudyPrefs({ lessonKeys: 'no' }).lessonKeys).toBe(true)
  })
})

describe('normalizeStudyPrefs: click choices', () => {
  it('fills in missing or bad click choices one by one', () => {
    expect(normalizeStudyPrefs({}).clicks).toEqual({ crossRef: 'show', search: 'show', browse: 'only' })
    expect(normalizeStudyPrefs({ clicks: 'add' }).clicks).toEqual({ crossRef: 'show', search: 'show', browse: 'only' })
    expect(normalizeStudyPrefs({ clicks: { crossRef: 'add', search: 'nope', browse: 'show' } }).clicks).toEqual({
      crossRef: 'add',
      search: 'show',
      browse: 'only',
    })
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

describe('normalizeStudyPrefs: the map tab', () => {
  const view = { cx: 0.3, cy: 0.6, w: 0.5, h: 0.4 }

  it('starts with no map and the text in front', () => {
    expect(DEFAULT_STUDY_PREFS.map).toBeNull()
    expect(DEFAULT_STUDY_PREFS.front).toBe('text')
  })

  it('keeps an open map, its view and the tab in front', () => {
    const p = normalizeStudyPrefs({ map: { id: 'biblica-acts-13', view }, front: 'map' })
    expect(p.map).toEqual({ id: 'biblica-acts-13', view })
    expect(p.front).toBe('map')
  })

  it('drops a map with a bad id or view, and puts the text in front without a map', () => {
    expect(normalizeStudyPrefs({ map: { id: '', view }, front: 'map' })).toMatchObject({ map: null, front: 'text' })
    expect(normalizeStudyPrefs({ map: { id: 'x', view: { cx: 9 } }, front: 'map' })).toMatchObject({ map: null, front: 'text' })
    expect(normalizeStudyPrefs({ front: 'map' }).front).toBe('text')
    expect(normalizeStudyPrefs({ map: { id: 'x', view }, front: 'sideways' }).front).toBe('text')
  })
})

describe('normalizeStudyPrefs: commentary', () => {
  it('keeps the chosen commentary, JFB at first', () => {
    expect(DEFAULT_STUDY_PREFS.commentary).toBe('jfb')
    expect(normalizeStudyPrefs({ commentary: 'mhc' }).commentary).toBe('mhc')
    expect(normalizeStudyPrefs({ commentary: 'gill' }).commentary).toBe('jfb')
  })
})

describe('normalizeStudyPrefs: Follow', () => {
  it('is ticked by default', () => {
    expect(DEFAULT_STUDY_PREFS.follow).toBe(true)
    expect(normalizeStudyPrefs({}).follow).toBe(true)
  })

  it('keeps a saved choice of true or false', () => {
    expect(normalizeStudyPrefs({ follow: false }).follow).toBe(false)
    expect(normalizeStudyPrefs({ follow: true }).follow).toBe(true)
  })

  it('is ticked when the saved value is not a boolean', () => {
    for (const bad of ['no', 0, null, {}]) expect(normalizeStudyPrefs({ follow: bad }).follow).toBe(true)
  })
})

describe('topics', () => {
  it('keeps the book and whether the verse’s subjects are listed', () => {
    expect(normalizeStudyPrefs({})).toMatchObject({ topics: 'nave', verseTopics: true })
    expect(normalizeStudyPrefs({ topics: 'torrey', verseTopics: false })).toMatchObject({ topics: 'torrey', verseTopics: false })
    expect(normalizeStudyPrefs({ topics: 'easton', verseTopics: 'no' })).toMatchObject({ topics: 'nave', verseTopics: true })
  })
})

describe('the dictionary', () => {
  it('is Easton’s until another is chosen', () => {
    expect(normalizeStudyPrefs({}).dictionary).toBe('easton')
    expect(normalizeStudyPrefs({ dictionary: 'smith' }).dictionary).toBe('smith')
    expect(normalizeStudyPrefs({ dictionary: 'webster' }).dictionary).toBe('easton')
  })
})
