import { describe, expect, it } from 'vitest'
import { IMPORT_LIMIT } from '../../src/shared/importList'
import {
  extractLessonText,
  formatLesson,
  normalizeKeptLesson,
  parseLesson,
  titleFromPath,
  UNTITLED,
  type Lesson,
} from '../../src/shared/lesson'

const EXAMPLE = [
  'Lesson: The Exodus',
  'ex 14:21-31',
  '> Ask who remembers how the sea was parted.',
  'map: The Exodus and Conquest of Canaan @ 0.42 0.31 0.2 0.15',
  '> Trace the route from Goshen to Sinai.',
  '> Then point to Sinai.',
  'ex 15:1-2',
  '',
  '# A comment.',
].join('\n')

describe('parseLesson', () => {
  it('reads the example', () => {
    expect(parseLesson(EXAMPLE)).toEqual({
      title: 'The Exodus',
      opening: '',
      steps: [
        { kind: 'passage', text: 'ex 14:21-31', note: 'Ask who remembers how the sea was parted.' },
        {
          kind: 'map',
          name: 'The Exodus and Conquest of Canaan',
          view: { cx: 0.42, cy: 0.31, w: 0.2, h: 0.15 },
          note: 'Trace the route from Goshen to Sinai.\nThen point to Sinai.',
        },
        { kind: 'passage', text: 'ex 15:1-2', note: '' },
      ],
    })
  })

  it('reads an old verse list: every line is a passage step', () => {
    const lesson = parseLesson('jn 3:16\r\n\r\n  ps 23  \r\nluke 1:18..', 'Sermon')
    expect(lesson.title).toBe('Sermon')
    expect(lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['jn 3:16', 'ps 23', 'luke 1:18..'])
  })

  it('uses the fallback title, or Untitled lesson, when there is no Lesson: line', () => {
    expect(parseLesson('jn 3:16', 'My file').title).toBe('My file')
    expect(parseLesson('jn 3:16').title).toBe(UNTITLED)
    expect(parseLesson('lesson:   \njn 3:16', 'My file').title).toBe('My file')
  })

  it('takes Lesson: only as the first line that is not blank or a comment', () => {
    const lesson = parseLesson('# notes\n\nLESSON: Ruth\njn 3:16\nLesson: Not a title')
    expect(lesson.title).toBe('Ruth')
    expect(lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['jn 3:16', 'Lesson: Not a title'])
  })

  it('keeps notes before the first step as the opening note', () => {
    const lesson = parseLesson('Lesson: Ruth\n> Bring the map handout.\n>\n> 30 minutes.\nruth 1:16')
    expect(lesson.opening).toBe('Bring the map handout.\n\n30 minutes.')
    expect(lesson.steps[0].note).toBe('')
  })

  it('removes one space after > and keeps the rest', () => {
    expect(parseLesson('jn 3:16\n>   indented\n>no space').steps[0].note).toBe('  indented\nno space')
  })

  it('reads map lines in any case, with or without a view', () => {
    const steps = parseLesson('MAP: Paul\nmap:   The Holy Land (relief)  ').steps
    expect(steps).toEqual([
      { kind: 'map', name: 'Paul', view: null, note: '' },
      { kind: 'map', name: 'The Holy Land (relief)', view: null, note: '' },
    ])
  })

  it('shows the whole map when the view numbers are not valid', () => {
    expect(parseLesson('map: Paul @ 0.5 x 0.2 0.2').steps[0]).toEqual({ kind: 'map', name: 'Paul', view: null, note: '' })
    expect(parseLesson('map: Paul @ 2 0.5 0.2 0.2').steps[0]).toEqual({ kind: 'map', name: 'Paul', view: null, note: '' })
  })

  it('ignores a byte-order mark and any line ending', () => {
    const lesson = parseLesson('\uFEFFLesson: A\rjn 3:16\r\nps 23\n')
    expect(lesson.title).toBe('A')
    expect(lesson.steps).toHaveLength(2)
  })

  it('stops at the step limit, dropping the notes of steps past it', () => {
    const lines = Array.from({ length: IMPORT_LIMIT + 5 }, (_, i) => `ps ${(i % 150) + 1}\n> note ${i}`)
    const lesson = parseLesson(lines.join('\n'))
    expect(lesson.steps).toHaveLength(IMPORT_LIMIT)
    expect(lesson.steps[IMPORT_LIMIT - 1].note).toBe(`note ${IMPORT_LIMIT - 1}`)
  })
})

describe('formatLesson', () => {
  const lesson: Lesson = {
    title: 'The Exodus',
    opening: 'Bring the handout.\n\nThirty minutes.',
    steps: [
      { kind: 'passage', text: 'Exodus 14:21-31', note: 'Ask who remembers.' },
      { kind: 'map', name: 'The Exodus and Conquest of Canaan', view: { cx: 0.123456, cy: 0.5, w: 0.25, h: 1 / 3 }, note: '' },
      { kind: 'map', name: 'Paul', view: null, note: 'Two lines\nof note' },
    ],
  }

  it('writes the format with CRLF line endings', () => {
    expect(formatLesson(lesson)).toBe(
      [
        'Lesson: The Exodus',
        '> Bring the handout.',
        '>',
        '> Thirty minutes.',
        'Exodus 14:21-31',
        '> Ask who remembers.',
        'map: The Exodus and Conquest of Canaan @ 0.1235 0.5 0.25 0.3333',
        'map: Paul',
        '> Two lines',
        '> of note',
        '',
      ].join('\r\n'),
    )
  })

  it('gives back the same lesson when read again (views to 4 places)', () => {
    const again = parseLesson(formatLesson(lesson))
    expect(again.title).toBe(lesson.title)
    expect(again.opening).toBe(lesson.opening)
    expect(again.steps[0]).toEqual(lesson.steps[0])
    expect(again.steps[1]).toEqual({ ...lesson.steps[1], view: { cx: 0.1235, cy: 0.5, w: 0.25, h: 0.3333 } })
    expect(again.steps[2]).toEqual(lesson.steps[2])
  })

  it('keeps a note that itself starts with >', () => {
    const quoted: Lesson = { title: 'Q', opening: '', steps: [{ kind: 'passage', text: 'jn 1:1', note: '> a quote' }] }
    expect(parseLesson(formatLesson(quoted)).steps[0].note).toBe('> a quote')
  })
})

describe('extractLessonText', () => {
  it('takes the first code block out of a chatbot answer', () => {
    const answer = "Here's your lesson:\n\n```text\nLesson: Ruth\nruth 1:16\n```\n\nEnjoy!"
    expect(extractLessonText(answer)).toBe('Lesson: Ruth\nruth 1:16')
  })

  it('leaves text with no code block alone', () => {
    expect(extractLessonText('Lesson: Ruth\nruth 1:16')).toBe('Lesson: Ruth\nruth 1:16')
  })
})

describe('titleFromPath', () => {
  it('is the file name without .txt', () => {
    expect(titleFromPath('C:\\Lessons\\The Exodus.txt')).toBe('The Exodus')
    expect(titleFromPath('/home/a/Ruth.TXT')).toBe('Ruth')
    expect(titleFromPath('C:\\Lessons\\notes.md')).toBe('notes.md')
  })
})

describe('normalizeKeptLesson', () => {
  it('keeps a good value', () => {
    const kept = {
      lesson: { title: 'A', opening: 'o', steps: [{ kind: 'passage', text: 'jn 3:16', note: 'n' }] },
      path: 'C:\\a.txt',
      dirty: true,
    }
    expect(normalizeKeptLesson(kept)).toEqual(kept)
  })

  it('drops bad steps and fills in defaults', () => {
    expect(
      normalizeKeptLesson({
        lesson: {
          title: '  ',
          steps: [
            { kind: 'passage', text: '  ' },
            { kind: 'map', name: 'Paul', view: { cx: 5 } },
            { kind: 'other' },
            null,
          ],
        },
        path: 7,
      }),
    ).toEqual({ lesson: { title: UNTITLED, opening: '', steps: [{ kind: 'map', name: 'Paul', view: null, note: '' }] }, path: null, dirty: false })
  })

  it('is null for something that is not a kept lesson', () => {
    expect(normalizeKeptLesson(null)).toBeNull()
    expect(normalizeKeptLesson({ lesson: { title: 'A' } })).toBeNull()
    expect(normalizeKeptLesson('lesson')).toBeNull()
  })
})
