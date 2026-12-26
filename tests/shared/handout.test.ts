import { describe, expect, it } from 'vitest'
import {
  AMOUNTS, blanksIn, changeQuestions, changeStep, changeWhole, dropEmptyQuestions, forStudents, NO_STEP_HANDOUT, suggestBlanks, toggleBlank,
  verseWords, wordList, type Blank, type StepHandout,
} from '../../src/shared/handout'
import { formatLesson, normalizeKeptLesson, parseLesson, type Lesson } from '../../src/shared/lesson'

const JOHN = { key: '43.3.16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' }
const PSALM = [
  { key: '19.23.1', text: 'The LORD is my shepherd; I shall not want.' },
  { key: '19.23.2', text: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.' },
  { key: '19.23.3', text: 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.' },
]
const step = (blanks: Blank[], more: Partial<StepHandout> = {}): StepHandout => ({ ...NO_STEP_HANDOUT, blanks, ...more })
const words = (b: Blank[]) => b.map(x => x.word)
const LESSON: Lesson = {
  title: 'Born again',
  opening: 'Pray',
  steps: [
    { kind: 'passage', text: 'John 3:16', note: 'my note' },
    { kind: 'map', name: 'Palestine', view: null, note: '' },
  ],
}
const FULL = [
  (l: Lesson) => toggleBlank(l, 0, { verse: '43.3.16', at: 4, word: 'loved' }),
  (l: Lesson) => changeQuestions(l, 0, () => [{ text: 'Who?', lines: 3, answer: 'Whoever believes.' }, { text: 'Why?', lines: 0, answer: '' }]),
  (l: Lesson) => changeStep(l, 1, h => ({ ...h, whole: true })),
  (l: Lesson) => changeWhole(l, h => ({ ...h, maps: false, questions: [{ text: 'And you?', lines: 2, answer: '' }] })),
].reduce((l, f) => f(l), LESSON)

describe('the words of a verse', () => {
  it('leaves punctuation out and keeps God’s and Beth-el whole', () => {
    expect(verseWords("God's house, Beth-el; (selah) name’s.").map(w => w.word)).toEqual(["God's", 'house', 'Beth-el', 'selah', 'name’s'])
  })
  it('finds a blank by place and word, and leaves out one that does not fit', () => {
    const at = (n: number, word: string) => blanksIn(step([{ verse: '43.3.16', at: n, word }]), JOHN).map(w => JOHN.text.slice(w.start, w.end))
    expect(at(4, 'loved')).toEqual(['loved'])
    expect(at(5, 'loved')).toEqual([])
    expect(blanksIn(step([{ verse: '43.3.17', at: 4, word: 'loved' }]), JOHN)).toEqual([])
  })
})

describe('suggesting blanks', () => {
  it('picks telling words, about as many as asked, never two together, and always the same', () => {
    const total = PSALM.flatMap(v => verseWords(v.text)).length
    for (const amount of ['few', 'some', 'many'] as const) {
      const blanks = suggestBlanks(PSALM, undefined, amount)
      expect(blanks.length).toBeGreaterThan(0)
      expect(blanks.length).toBeLessThanOrEqual(Math.round(total / AMOUNTS[amount]))
      expect(suggestBlanks(PSALM, undefined, amount)).toEqual(blanks)
      for (const b of blanks) expect(blanks.some(x => x.verse === b.verse && x.at === b.at + 1)).toBe(false)
      for (const w of words(blanks)) expect(['The', 'my', 'shall', 'not', 'maketh', 'down', 'the', 'his']).not.toContain(w)
    }
    expect(words(suggestBlanks([JOHN], undefined, 'some'))).toContain('everlasting')
  })
  it('counts the blanks that are there, adds to them, and then has no more to add', () => {
    const mine = step([{ verse: '43.3.16', at: 4, word: 'loved' }])
    const more = suggestBlanks([JOHN], mine, 'many')
    expect(words(more)).not.toContain('loved')
    expect(suggestBlanks([JOHN], step([...mine.blanks, ...more]), 'many')).toEqual([])
  })
  it('skips a passage left whole, and a verse shown twice counts once', () => {
    expect(suggestBlanks([JOHN], step([], { whole: true }), 'many')).toEqual([])
    expect(suggestBlanks([JOHN, JOHN], undefined, 'some')).toEqual(suggestBlanks([JOHN], undefined, 'some'))
  })
})

describe('the word list', () => {
  it('has each word once, mixed up the same way every time', () => {
    const text = ['loved', 'Son', 'life', 'Love', 'love', 'world']
    const list = wordList(text)
    expect([...list.words].sort()).toEqual(['Son', 'life', 'love', 'loved', 'world'])
    expect(list.repeated).toBe(true)
    expect(wordList(text)).toEqual(list)
  })
  it('is never in the order of the text', () => {
    const all = 'grace faith gift works boast workmanship created ordained walk peace'.split(' ')
    for (let n = 3; n <= all.length; n++) for (let from = 0; from + n <= all.length; from++) {
      const some = all.slice(from, from + n)
      expect(wordList(some).words).not.toEqual(some)
      expect(wordList(some).repeated).toBe(false)
    }
  })
})

describe('changing a lesson’s handout', () => {
  it('blanks a word, brings it back, and leaves nothing behind', () => {
    const blank = { verse: '43.3.16', at: 4, word: 'loved' }
    const on = toggleBlank(LESSON, 0, blank)
    expect(on.steps[0].handout!.blanks).toEqual([blank])
    expect(toggleBlank(on, 0, blank)).toEqual(LESSON)
  })
  it('drops questions without text, and only then changes the lesson', () => {
    expect(dropEmptyQuestions(FULL)).toBe(FULL)
    const empty = changeQuestions(changeQuestions(LESSON, 1, () => [{ text: ' ', lines: 2, answer: 'x' }]), null, () => [{ text: '', lines: 2, answer: '' }])
    expect(dropEmptyQuestions(empty)).toEqual(LESSON)
  })
  it('gives the students’ page no notes and no answers', () => {
    const copy = JSON.stringify(forStudents(FULL))
    for (const secret of ['Pray', 'my note', 'Whoever']) expect(copy).not.toContain(secret)
    expect(copy).toContain('Who?')
  })
})

describe('the handout in the lesson file', () => {
  it('is there and back unchanged', () => {
    const text = formatLesson(FULL)
    expect(text.split('\r\n')).toEqual([
      'Lesson: Born again', '> Pray', '#handout options words=on name=on maps=off', '#handout question 2 And you?',
      'John 3:16', '> my note', '#handout blank 43.3.16 4 loved', '#handout question 3 Who?', '#handout answer Whoever believes.', '#handout question 0 Why?',
      'map: Palestine', '#handout whole', '',
    ])
    expect(parseLesson(text)).toEqual(FULL)
    expect(normalizeKeptLesson({ lesson: FULL })!.lesson).toEqual(FULL)
  })
  it('is comments to older versions: without its lines, the lesson is the same as before', () => {
    const old = formatLesson(FULL).split('\r\n').filter(l => !l.startsWith('#')).join('\r\n')
    expect(old).toBe(formatLesson(LESSON))
    expect(parseLesson(old)).toEqual(LESSON)
  })
  it('ignores lines it cannot read, and keeps to the limits', () => {
    const l = parseLesson(['Lesson: x', '#handout nonsense', 'John 3:16', '#handout blank 43.3 4 loved', '#handout blank 43.3.16 none loved', '#handout question many words', '#handout answer lost', '#handout question 99 Long?', '# handout'].join('\n'))
    expect(l.steps).toEqual([{ kind: 'passage', text: 'John 3:16', note: '', handout: step([], { questions: [{ text: 'Long?', lines: 10, answer: '' }] }) }])
    const many = changeQuestions(LESSON, 0, () => Array.from({ length: 60 }, () => ({ text: 'q'.repeat(600), lines: 1, answer: 'a'.repeat(2000) })))
    const kept = normalizeKeptLesson({ lesson: many })!.lesson.steps[0].handout!.questions
    expect([kept.length, kept[0].text.length, kept[0].answer.length]).toEqual([50, 500, 1000])
  })
})
