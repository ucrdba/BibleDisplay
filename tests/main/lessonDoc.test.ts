import { describe, expect, it, vi } from 'vitest'
import { buildLessonDoc, type LessonDocSources } from '../../src/main/lessonExport/lessonDoc'
import type { Lesson } from '../../src/shared/lesson'
import type { BibleVerse, VerseSpan } from '../../src/shared/types'
import { fakeIndex } from '../helpers/fakeIndex'
import { SMITH_CHRIST } from '../helpers/fakeMaps'

const JPEG = Buffer.from([0xff, 0xd8, 0xff])

function sources(): LessonDocSources {
  return {
    index: fakeIndex,
    getVerses: (s: VerseSpan): BibleVerse[] => {
      const out: BibleVerse[] = []
      for (let c = s.startChapter; c <= s.endChapter; c++) {
        const from = c === s.startChapter ? s.startVerse : 1
        const to = c === s.endChapter ? s.endVerse : fakeIndex.verseCount(s.bookId, c)
        for (let v = from; v <= to; v++) out.push({ bookId: s.bookId, chapter: c, verse: v, text: `text ${c}:${v}`, redLetter: [] })
      }
      return out
    },
    maps: [SMITH_CHRIST],
    picture: vi.fn(() => ({ jpeg: JPEG, width: 800, height: 600 })),

    slidePicture: () => null,
  }
}

const LESSON: Lesson = {
  title: 'Shepherds',
  opening: '  Pray first.  ',
  steps: [
    { kind: 'passage', text: 'ps 23:1-2', note: 'Read slowly' },
    { kind: 'map', name: 'palestine in the time of christ', view: { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 }, note: '' },
    { kind: 'passage', text: 'jn 3:36-4:1', note: '' },
    { kind: 'passage', text: 'jn 99:1', note: 'Never shown' },
    { kind: 'map', name: 'The Road to Jericho', view: null, note: '' },
  ],
}

describe('buildLessonDoc', () => {
  it('lays out the title, opening note, steps, verses, map picture, credit and notes in order', () => {
    const src = sources()
    const doc = buildLessonDoc(LESSON, true, src)
    expect(doc.title).toBe('Shepherds')
    expect(doc.blocks).toEqual([
      { kind: 'note', text: 'Pray first.' },
      { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
      { kind: 'verses', verses: [{ number: '1', text: 'text 23:1' }, { number: '2', text: 'text 23:2' }] },
      { kind: 'note', text: 'Read slowly' },
      { kind: 'heading', level: 1, text: 'Palestine in the time of Christ' },
      { kind: 'picture', picture: { jpeg: JPEG, width: 800, height: 600 } },
      { kind: 'credit', text: SMITH_CHRIST.credit },
      { kind: 'heading', level: 1, text: 'John 3:36-4:1' },
      { kind: 'verses', verses: [{ number: '3:36', text: 'text 3:36' }, { number: '4:1', text: 'text 4:1' }] },
      { kind: 'heading', level: 1, text: 'jn 99:1' },
      { kind: 'missing' },
      { kind: 'note', text: 'Never shown' },
      { kind: 'heading', level: 1, text: 'The Road to Jericho' },
      { kind: 'missing' },
    ])
    expect(src.picture).toHaveBeenCalledWith(SMITH_CHRIST, { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 })
  })

  it('leaves every note out when notes are off', () => {
    const doc = buildLessonDoc(LESSON, false, sources())
    expect(doc.blocks.some(b => b.kind === 'note')).toBe(false)
  })

  it('gives each part of a step with several references its own small heading', () => {
    const doc = buildLessonDoc({ title: 'T', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16; ps 23:1', note: '' }] }, true, sources())
    expect(doc.blocks.map(b => (b.kind === 'heading' ? `${b.level} ${b.text}` : b.kind))).toEqual([
      '1 John 3:16, Psalms 23:1',
      '2 John 3:16',
      'verses',
      '2 Psalms 23:1',
      'verses',
    ])
  })

  it('shows a found map with no picture as not found', () => {
    const src = { ...sources(), picture: () => null, slidePicture: () => null, }
    const doc = buildLessonDoc({ title: 'T', opening: '', steps: [{ kind: 'map', name: SMITH_CHRIST.title, view: null, note: '' }] }, true, src)
    expect(doc.blocks).toEqual([{ kind: 'heading', level: 1, text: SMITH_CHRIST.title }, { kind: 'missing' }])
  })
})
