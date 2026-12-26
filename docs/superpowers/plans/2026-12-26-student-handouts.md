# Student Handouts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From a lesson, make a page to print for the class with blanks and questions, and a separate answer sheet for the teacher.

**Architecture:** What a handout is (blanks, questions, choices, suggestions, word list, its lines in the lesson file) is pure shared code and part of the lesson. The main process turns a lesson into page blocks, and the Word and PDF writers that lesson export already has draw them. A window in the study window edits the lesson.

**Tech Stack:** Electron 44, React 19, TypeScript 7, docx, pdfkit, Vitest 5, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-student-handouts-design.md`

The code of Tasks 1 to 3 and its tests were run in a copy of the project while this plan was written: types clean, all tests passing, and the PDF pages and the Word page (opened in Microsoft Word) looked at. Task 4's test has not been run.

## Global Constraints

- The students' file never holds an answer, a note, or a sign of which word belongs to which blank.
- Every blank is the same length.
- A lesson without a handout is written to its file exactly as before. Handout lines start with `#handout`.
- **Export…** gives the same files as before. The display never shows a handout.
- Many files use CRLF. Keep each file's own line endings. The patches below are shown with LF.
- Leave the user's untracked files alone. Stage files by name, never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Never bump the version by hand. Building an installer and pushing are not part of this plan.
- One test file: `npm test -- tests/shared/handout.test.ts`. Types: `npm run typecheck`.

---

### Task 1: Blanks, questions and the lesson file

**Files:** Create `src/shared/handout.ts`; modify `src/shared/lesson.ts`; test `tests/shared/handout.test.ts`.

**Interfaces — Produces:** `Blank`, `HandoutQuestion`, `StepHandout`, `LessonHandout`, `Lesson.handout?`, `LessonStep.handout?`, `verseWords`, `blanksIn`, `suggestBlanks`, `wordList`, `lessonHandout`, `changeStep`, `changeWhole`, `changeQuestions`, `toggleBlank`, `dropEmptyQuestions`, `forStudents`.

- [ ] **Step 1: Write the failing test** `tests/shared/handout.test.ts`

```ts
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
```

- [ ] **Step 2:** Run it — expect FAIL: module not found.
- [ ] **Step 3: Write** `src/shared/handout.ts`

```ts
import type { Lesson, LessonStep } from './lesson'

/** A word left out of a verse: which verse ("43.3.16"), which of its words (from 1), and the word, to check it by. */
export interface Blank {
  verse: string
  at: number
  word: string
}
export interface HandoutQuestion {
  text: string
  /** How many lines to write on. */
  lines: number
  /** Only for the answer sheet. */
  answer: string
}
/** A step's part of the handout. */
export interface StepHandout {
  blanks: Blank[]
  /** Printed without its blanks, which are kept. */
  whole: boolean
  questions: HandoutQuestion[]
}
/** The choices, and the questions about the whole lesson. */
export interface LessonHandout {
  wordList: boolean
  nameDate: boolean
  maps: boolean
  questions: HandoutQuestion[]
}

export const NO_STEP_HANDOUT: StepHandout = { blanks: [], whole: false, questions: [] }
export const DEFAULT_LESSON_HANDOUT: LessonHandout = { wordList: true, nameDate: true, maps: true, questions: [] }
export const LINES_MAX = 10
export const QUESTIONS_MAX = 50
const TEXT_MAX = 500
const ANSWER_MAX = 1000
const BLANKS_MAX = 5000

export const newQuestion = (): HandoutQuestion => ({ text: '', lines: 2, answer: '' })

// ---- Words

export interface VerseWord {
  /** Its place in the verse, from 1. */
  at: number
  word: string
  start: number
  end: number
}

/** The words of a verse without their punctuation; "God's" and "Beth-el" are one word. */
export const verseWords = (text: string): VerseWord[] =>
  [...text.matchAll(/[A-Za-zÀ-ɏ]+(?:['’-][A-Za-zÀ-ɏ]+)*['’]?/g)].map((m, i) => ({ at: i + 1, word: m[0], start: m.index, end: m.index + m[0].length }))

export interface VerseText {
  /** "43.3.16" */
  key: string
  text: string
}

/** The words blanked in a verse. A blank whose word is not there is left out. */
export function blanksIn(handout: StepHandout | undefined, verse: VerseText): VerseWord[] {
  const blanks = handout?.blanks.filter(b => b.verse === verse.key) ?? []
  return blanks.length === 0 ? [] : verseWords(verse.text).filter(w => blanks.some(b => b.at === w.at && b.word === w.word))
}

/** The verses of a step once each, in order. */
const once = (verses: VerseText[]) => verses.filter((v, i) => verses.findIndex(x => x.key === v.key) === i)

// ---- Suggestions

export const AMOUNTS = { few: 14, some: 9, many: 6 } as const
export type Amount = keyof typeof AMOUNTS

/** Words that carry little of what a verse says, so they are never suggested. */
const LITTLE = new Set(
  (
    'about according after again against also although among another answered away because been before behold being beside between both ' +
    'came cannot come cometh could dost doth down each either else even ever every except forth from goeth gone hast hath have having ' +
    'hence here hers herself himself hither into itself lest like made make maketh many mayest might mine more moreover most much must ' +
    'myself neither nevertheless notwithstanding once only other others ought ours ourselves over said saith same saying says seeing ' +
    'shall shalt should since some such take taken than that thee their theirs them themselves then thence there therefore these they ' +
    'thine thing things this thither those thou though through thus thyself till together took toward under until unto upon verily very ' +
    'went were what whatsoever when whence where wherefore wherein whereof whether which while whither whom whomsoever whose whoso ' +
    'whosoever will wilt with within without would your yours yourselves ' +
    'a an and any are as at be but by did do for go had has he her him his how i if in is it its let may me my nay no nor not now o of ' +
    'off on one or our out own see she so the thy to too two up us was way we who why ye yea yet you all am art saw say set put got lo ah'
  ).split(' '),
)

/** How good a word is as a blank; 0: not at all. Names first, then longer words. */
function worth(text: string, w: VerseWord): number {
  if (LITTLE.has(w.word.toLowerCase())) return 0
  // A capital in the middle of a clause is a name; after punctuation it may only start what somebody says.
  const name = /^[A-Z]/.test(w.word) && /[A-Za-z’'] $/.test(text.slice(0, w.start))
  if (!name && w.word.length < 4) return 0
  return Math.min(w.word.length, 9) + (name ? 4 : 0)
}

/** New blanks for a passage, so that about one word in `AMOUNTS[amount]` is blank. Those there already count, and stay. */
export function suggestBlanks(verses: VerseText[], handout: StepHandout | undefined, amount: Amount): Blank[] {
  if (handout?.whole) return []
  const words = once(verses).flatMap(v => {
    const blanked = new Set(blanksIn(handout, v).map(w => w.at))
    return verseWords(v.text).map(w => ({ verse: v.key, at: w.at, word: w.word, worth: worth(v.text, w), blank: blanked.has(w.at) }))
  })
  if (words.length < 5) return []
  const target = Math.max(1, Math.round(words.length / AMOUNTS[amount]))
  const used = new Set(words.filter(w => w.blank).map(w => w.word.toLowerCase()))
  let need = target - words.filter(w => w.blank).length
  const out: Blank[] = []
  // One from each equal part of the passage that has none yet.
  for (let part = 0; part < target && need > 0; part++) {
    const from = Math.floor((part * words.length) / target)
    const to = Math.floor(((part + 1) * words.length) / target)
    if (words.slice(from, to).some(w => w.blank)) continue
    let best = -1
    let bestWorth = 0
    for (let i = from; i < to; i++) {
      if (words[i - 1]?.blank || words[i + 1]?.blank) continue
      // A word already asked for is worth less than a new one.
      const value = words[i].worth && Math.max(0.5, words[i].worth - (used.has(words[i].word.toLowerCase()) ? 6 : 0))
      if (value > bestWorth) {
        best = i
        bestWorth = value
      }
    }
    if (best < 0) continue
    const { verse, at, word } = words[best]
    words[best].blank = true
    used.add(word.toLowerCase())
    out.push({ verse, at, word })
    need--
  }
  return out
}

// ---- The word list

/** The blanked words once each (ignoring capitals), mixed up the same way every time; `repeated` when one is needed again. */
export function wordList(blanked: string[]): { words: string[]; repeated: boolean } {
  const byKey = new Map<string, string>()
  for (const word of blanked) {
    const key = word.toLowerCase()
    // "Love" that starts a sentence and "love" are listed as "love".
    if (!byKey.has(key) || word === key) byKey.set(key, word)
  }
  const inText = [...byKey.values()]
  let seed = 7
  for (const c of inText.join(' ')) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647
  const words = [...inText]
  for (let i = words.length - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647
    const j = seed % (i + 1)
    ;[words[i], words[j]] = [words[j], words[i]]
  }
  if (words.length > 2 && words.every((w, i) => w === inText[i])) words.push(words.shift()!)
  return { words, repeated: blanked.length > inText.length }
}

// ---- Changes to a lesson

export const lessonHandout = (lesson: Lesson): LessonHandout => lesson.handout ?? DEFAULT_LESSON_HANDOUT

const isEmpty = (h: StepHandout) => h.blanks.length === 0 && !h.whole && h.questions.length === 0
const isDefault = (h: LessonHandout) => h.wordList && h.nameDate && h.maps && h.questions.length === 0

/** Changes a step's part of the handout; an empty one is taken away. */
export function changeStep(lesson: Lesson, step: number, change: (h: StepHandout) => StepHandout): Lesson {
  return {
    ...lesson,
    steps: lesson.steps.map((s, i): LessonStep => {
      if (i !== step) return s
      const { handout, ...rest } = s
      const next = change(handout ?? NO_STEP_HANDOUT)
      return isEmpty(next) ? rest : { ...rest, handout: next }
    }),
  }
}

export function changeWhole(lesson: Lesson, change: (h: LessonHandout) => LessonHandout): Lesson {
  const { handout, ...rest } = lesson
  const next = change(handout ?? DEFAULT_LESSON_HANDOUT)
  return isDefault(next) ? rest : { ...rest, handout: next }
}

/** Changes the questions of a step, or of the whole lesson with null. */
export function changeQuestions(lesson: Lesson, step: number | null, change: (q: HandoutQuestion[]) => HandoutQuestion[]): Lesson {
  if (step === null) return changeWhole(lesson, h => ({ ...h, questions: change(h.questions).slice(0, QUESTIONS_MAX) }))
  return changeStep(lesson, step, h => ({ ...h, questions: change(h.questions).slice(0, QUESTIONS_MAX) }))
}

export function toggleBlank(lesson: Lesson, step: number, blank: Blank): Lesson {
  return changeStep(lesson, step, h => {
    const others = h.blanks.filter(b => b.verse !== blank.verse || b.at !== blank.at)
    return { ...h, blanks: others.length < h.blanks.length ? others : [...h.blanks, blank] }
  })
}

const unwritten = (q: HandoutQuestion) => q.text.trim() === ''

/** The lesson without questions that have no text; the same lesson when there are none. */
export function dropEmptyQuestions(lesson: Lesson): Lesson {
  let out = lesson
  if (lesson.handout?.questions.some(unwritten)) out = changeQuestions(out, null, q => q.filter(x => !unwritten(x)))
  lesson.steps.forEach((s, i) => {
    if (s.handout?.questions.some(unwritten)) out = changeQuestions(out, i, q => q.filter(x => !unwritten(x)))
  })
  return out
}

/** The lesson as the students' page may know it: no notes and no answers. */
export function forStudents(lesson: Lesson): Lesson {
  const plain = (questions: HandoutQuestion[]) => questions.map(q => ({ ...q, answer: '' }))
  return {
    ...lesson,
    opening: '',
    ...(lesson.handout && { handout: { ...lesson.handout, questions: plain(lesson.handout.questions) } }),
    steps: lesson.steps.map(s => ({ ...s, note: '', ...(s.handout && { handout: { ...s.handout, questions: plain(s.handout.questions) } }) })),
  }
}

// ---- Checking and the lesson file

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

function normalizeQuestions(raw: unknown): HandoutQuestion[] {
  return list(raw)
    .map(obj)
    .map(q => ({
      text: line(q.text, TEXT_MAX),
      lines: Number.isInteger(q.lines) ? Math.min(LINES_MAX, Math.max(0, q.lines as number)) : 2,
      answer: line(q.answer, ANSWER_MAX),
    }))
    .filter(q => q.text !== '')
    .slice(0, QUESTIONS_MAX)
}

function normalizeBlanks(raw: unknown): Blank[] {
  const seen = new Set<string>()
  return list(raw)
    .map(obj)
    .filter((b): b is Obj & Blank => {
      const ok =
        typeof b.verse === 'string' && /^\d+\.\d+\.\d+$/.test(b.verse) && Number.isInteger(b.at) && (b.at as number) > 0 && typeof b.word === 'string' && /^\S+$/.test(b.word)
      const id = `${b.verse} ${b.at}`
      return ok && !seen.has(id) && !!seen.add(id)
    })
    .slice(0, BLANKS_MAX)
    .map(({ verse, at, word }) => ({ verse, at, word }))
}

/** Checks a step's handout; undefined when it has nothing in it. */
export function normalizeStepHandout(raw: unknown): StepHandout | undefined {
  const r = obj(raw)
  const h = { blanks: normalizeBlanks(r.blanks), whole: r.whole === true, questions: normalizeQuestions(r.questions) }
  return isEmpty(h) ? undefined : h
}

/** Checks a lesson's handout; undefined when it is as it starts. */
export function normalizeLessonHandout(raw: unknown): LessonHandout | undefined {
  const r = obj(raw)
  const h = { wordList: r.wordList !== false, nameDate: r.nameDate !== false, maps: r.maps !== false, questions: normalizeQuestions(r.questions) }
  return isDefault(h) ? undefined : h
}

const LINE = '#handout'
const onOff = (on: boolean) => (on ? 'on' : 'off')

const questionLines = (questions: HandoutQuestion[]) =>
  normalizeQuestions(questions).flatMap(q => [`${LINE} question ${q.lines} ${q.text}`, ...(q.answer ? [`${LINE} answer ${q.answer}`] : [])])

/** The lines of a lesson file for a step's handout. Older versions of the app take them for comments. */
export const stepHandoutLines = (h: StepHandout | undefined): string[] =>
  h ? [...(h.whole ? [`${LINE} whole`] : []), ...h.blanks.map(b => `${LINE} blank ${b.verse} ${b.at} ${b.word}`), ...questionLines(h.questions)] : []

export const lessonHandoutLines = (h: LessonHandout | undefined): string[] =>
  h ? [`${LINE} options words=${onOff(h.wordList)} name=${onOff(h.nameDate)} maps=${onOff(h.maps)}`, ...questionLines(h.questions)] : []

/** Gathers the #handout lines of one step, or those before the first step. Lines it cannot read are ignored. */
export class HandoutLines {
  private readonly blanks: Partial<Blank>[] = []
  private readonly questions: HandoutQuestion[] = []
  private readonly options: Record<string, boolean> = {}
  private whole = false

  /** Takes a line of a lesson file; false when it is not a handout line. */
  add(text: string): boolean {
    const m = /^#handout\s+(\w+)\s*(.*)$/.exec(text)
    if (!m) return false
    const [, kind, rest] = m
    if (kind === 'whole') this.whole = true
    else if (kind === 'options') for (const o of rest.matchAll(/(\w+)=(on|off)/g)) this.options[o[1]] = o[2] === 'on'
    else if (kind === 'blank') {
      const [verse, at, word] = rest.split(/\s+/)
      this.blanks.push({ verse, at: Number(at), word })
    } else if (kind === 'question') {
      const q = /^(\d+)\s+(.+)$/.exec(rest)
      if (q) this.questions.push({ text: q[2], lines: Number(q[1]), answer: '' })
    } else if (kind === 'answer' && this.questions.length > 0) this.questions[this.questions.length - 1].answer = rest
    return true
  }
  step(): StepHandout | undefined {
    return normalizeStepHandout({ blanks: this.blanks, whole: this.whole, questions: this.questions })
  }
  lesson(): LessonHandout | undefined {
    const { words, name, maps } = this.options
    return normalizeLessonHandout({ wordList: words, nameDate: name, maps, questions: this.questions })
  }
}
```

and change `src/shared/lesson.ts`:

```diff
--- a/src/shared/lesson.ts
+++ b/src/shared/lesson.ts
@@ -1,3 +1,4 @@
 import { IMPORT_LIMIT } from './importList'
+import { HandoutLines, lessonHandoutLines, normalizeLessonHandout, normalizeStepHandout, stepHandoutLines, type LessonHandout, type StepHandout } from './handout'
 import type { MapView } from './maps'
 import { normalizeMapView } from './mapView'
@@ -5,6 +6,6 @@
 /** One step of a lesson: verses to show, or a map. The note is private to the teacher. */
 export type LessonStep =
-  | { kind: 'passage'; text: string; note: string }
-  | { kind: 'map'; name: string; view: MapView | null; note: string }
+  | { kind: 'passage'; text: string; note: string; handout?: StepHandout }
+  | { kind: 'map'; name: string; view: MapView | null; note: string; handout?: StepHandout }
 
 export interface Lesson {
@@ -13,4 +14,6 @@
   opening: string
   steps: LessonStep[]
+  /** The student handout's choices and closing questions; missing while they are as they start. */
+  handout?: LessonHandout
 }
 
@@ -38,4 +41,8 @@
 }
 
+// Only a lesson that has a handout gets the property, so one without is the same as before.
+const handoutOf = <T>(handout: T | undefined) => (handout ? { handout } : {})
+const withHandout = (step: LessonStep, handout: StepHandout | undefined): LessonStep => ({ ...step, ...handoutOf(handout) })
+
 /** Reads lesson text. Never fails: lines it cannot use become passage steps, which are checked later. */
 export function parseLesson(text: string, fallbackTitle: string = UNTITLED): Lesson {
@@ -46,7 +53,14 @@
   const steps: LessonStep[] = []
   const notes: string[][] = []
+  const whole = new HandoutLines()
+  const handouts: HandoutLines[] = []
   for (const raw of text.replace(/^﻿/, '').split(/\r\n|\r|\n/)) {
     const line = raw.trim()
-    if (line === '' || line.startsWith('#')) continue
+    if (line === '') continue
+    if (line.startsWith('#')) {
+      // Comments, except the handout's lines.
+      if (!full) (handouts.at(-1) ?? whole).add(line)
+      continue
+    }
     if (!started) {
       started = true
@@ -71,9 +85,11 @@
     steps.push(m ? mapStep(m[1]) : { kind: 'passage', text: line, note: '' })
     notes.push([])
+    handouts.push(new HandoutLines())
   }
   return {
     title: title || fallbackTitle,
     opening: opening.join('\n'),
-    steps: steps.map((s, i) => ({ ...s, note: notes[i].join('\n') })),
+    steps: steps.map((s, i) => withHandout({ ...s, note: notes[i].join('\n') }, handouts[i].step())),
+    ...handoutOf(whole.lesson()),
   }
 }
@@ -84,9 +100,9 @@
 /** Writes a lesson in the file format, with Windows line endings. Comments and blank lines are not kept. */
 export function formatLesson(lesson: Lesson): string {
-  const out = [`Lesson: ${lesson.title}`, ...noteLines(lesson.opening)]
+  const out = [`Lesson: ${lesson.title}`, ...noteLines(lesson.opening), ...lessonHandoutLines(lesson.handout)]
   for (const s of lesson.steps) {
     if (s.kind === 'passage') out.push(s.text)
     else out.push(`map: ${s.name}${s.view ? ` @ ${[s.view.cx, s.view.cy, s.view.w, s.view.h].map(round).join(' ')}` : ''}`)
-    out.push(...noteLines(s.note))
+    out.push(...noteLines(s.note), ...stepHandoutLines(s.handout))
   }
   return out.join('\r\n') + '\r\n'
@@ -106,7 +122,8 @@
   if (!isObj(raw)) return null
   const note = str(raw.note)
-  if (raw.kind === 'passage' && typeof raw.text === 'string' && raw.text.trim()) return { kind: 'passage', text: raw.text.trim(), note }
+  const handout = normalizeStepHandout(raw.handout)
+  if (raw.kind === 'passage' && typeof raw.text === 'string' && raw.text.trim()) return withHandout({ kind: 'passage', text: raw.text.trim(), note }, handout)
   if (raw.kind === 'map' && typeof raw.name === 'string' && raw.name.trim()) {
-    return { kind: 'map', name: raw.name.trim(), view: normalizeMapView(raw.view), note }
+    return withHandout({ kind: 'map', name: raw.name.trim(), view: normalizeMapView(raw.view), note }, handout)
   }
   return null
@@ -119,5 +136,5 @@
   const steps = (l.steps as unknown[]).map(normalizeStep).filter((s): s is LessonStep => s !== null).slice(0, IMPORT_LIMIT)
   return {
-    lesson: { title: typeof l.title === 'string' && l.title.trim() ? l.title.trim() : UNTITLED, opening: str(l.opening), steps },
+    lesson: { title: typeof l.title === 'string' && l.title.trim() ? l.title.trim() : UNTITLED, opening: str(l.opening), steps, ...handoutOf(normalizeLessonHandout(l.handout)) },
     path: typeof raw.path === 'string' && raw.path !== '' ? raw.path : null,
     dirty: raw.dirty === true,
```

- [ ] **Step 4:** Run it with `tests/shared/lesson.test.ts`, `tests/shared/lessonEdit.test.ts` and `tests/main/userDbLesson.test.ts` — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(handouts): blanks and questions, kept with the lesson`.

---

### Task 2: The two files

**Files:** Create `src/main/lessonExport/handoutDoc.ts`, `src/main/lessonExport/exportHandout.ts`; modify `src/shared/lessonExport.ts`, `src/main/lessonExport/{lessonDoc,exportLesson,lessonPdf,lessonDocx}.ts`; test `tests/main/handoutDoc.test.ts`.

**Interfaces**
- Consumes: Task 1.
- Produces: `HandoutSheet = 'students' | 'answers'`, `HandoutRequest`, `normalizeHandoutRequest(raw)`, `exportHandout(request, deps): Promise<LessonExportResult>`.

- [ ] **Step 1: Write the failing test** `tests/main/handoutDoc.test.ts`

```ts
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { exportHandout } from '../../src/main/lessonExport/exportHandout'
import { buildHandoutDoc } from '../../src/main/lessonExport/handoutDoc'
import { BLANK } from '../../src/main/lessonExport/lessonDoc'
import { lessonDocx } from '../../src/main/lessonExport/lessonDocx'
import { lessonPdf } from '../../src/main/lessonExport/lessonPdf'
import { changeQuestions, changeStep, changeWhole, toggleBlank } from '../../src/shared/handout'
import type { Lesson } from '../../src/shared/lesson'
import { normalizeHandoutRequest } from '../../src/shared/lessonExport'
import { fakeIndex } from '../helpers/fakeIndex'
import { pdfText } from '../helpers/pdfText'

const sources = {
  index: fakeIndex,
  getVerses: () => [{ bookId: 43, chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son.', redLetter: [] }],
  maps: [],
  picture: () => null,
}
const LESSON: Lesson = [
  (l: Lesson) => toggleBlank(l, 0, { verse: '43.3.16', at: 4, word: 'loved' }),
  (l: Lesson) => toggleBlank(l, 0, { verse: '43.3.16', at: 12, word: 'begotten' }),
  (l: Lesson) => changeQuestions(l, 0, () => [{ text: 'Who gave?', lines: 2, answer: 'SECRETANSWER' }]),
  (l: Lesson) => changeQuestions(l, null, () => [{ text: 'And you?', lines: 1, answer: '' }]),
].reduce((l, f) => f(l), {
  title: 'Born again',
  opening: 'SECRETOPENING',
  steps: [
    { kind: 'passage', text: 'jn 3:16', note: 'SECRETNOTE' },
    { kind: 'map', name: 'Nowhere', view: null, note: '' },
  ],
} as Lesson)
const students = (l = LESSON) => buildHandoutDoc(l, 'students', sources)
const answers = (l = LESSON) => buildHandoutDoc(l, 'answers', sources)
/** Everything in every part of a Word file. */
const allOf = (docx: Buffer) => Object.values(unzipSync(new Uint8Array(docx))).map(f => strFromU8(f, true)).join('\n')
const textOf = (docx: Buffer) => strFromU8(unzipSync(new Uint8Array(docx))['word/document.xml']).replace(/<[^>]+>/g, '')

describe('the handout’s pages', () => {
  it('gives students blanks, a word list and lines', () => {
    const doc = students()
    expect(doc.blocks.map(b => b.kind)).toEqual(['nameDate', 'words', 'heading', 'gapped', 'question', 'heading', 'missing', 'heading', 'question'])
    expect(doc.blocks[3]).toEqual({
      kind: 'gapped',
      verses: [{ number: '16', parts: ['For God so ', { blank: true }, ' the world, that he gave his only ', { blank: true }, ' Son.'] }],
    })
    expect(doc.blocks.at(-1)).toEqual({ kind: 'question', number: 2, text: 'And you?', lines: 1 })
  })
  it('fills everything in on the answer sheet', () => {
    const doc = answers()
    expect(doc.blocks.map(b => b.kind)).toEqual(['subtitle', 'heading', 'gapped', 'answer', 'heading', 'missing', 'heading', 'answer'])
    expect(JSON.stringify(doc)).toContain('{"filled":"loved"}')
    expect(doc.blocks[3]).toEqual({ kind: 'answer', number: 1, text: 'Who gave?', answer: 'SECRETANSWER' })
  })
  it('follows the choices and Leave whole', () => {
    const plain = students(changeWhole(changeStep(LESSON, 0, h => ({ ...h, whole: true })), h => ({ ...h, nameDate: false, maps: false })))
    expect(plain.blocks.map(b => b.kind)).toEqual(['heading', 'gapped', 'question', 'heading', 'question'])
    expect(JSON.stringify(plain)).not.toContain('blank')
  })
})

describe('the files', () => {
  it('hold no answer, note or, with the word list off, blanked word anywhere in the students’ file', async () => {
    const noList = students(changeWhole(LESSON, h => ({ ...h, wordList: false })))
    for (const doc of [students(), noList]) {
      const everything = allOf(await lessonDocx(doc)) + (await lessonPdf(doc, false)).toString('latin1') + pdfText(await lessonPdf(doc, false)).join('')
      expect(everything).not.toContain('SECRET')
      expect(everything.includes('begotten')).toBe(doc !== noList)
    }
  })
  it('have blanks of one length and lines to write on, in Word and PDF', async () => {
    const word = textOf(await lessonDocx(students()))
    const pdf = pdfText(await lessonPdf(students(), false)).join('')
    for (const text of [word, pdf]) {
      expect(text).toContain(`so ${BLANK} the world, that he gave his only ${BLANK} Son.`)
      expect(text).toContain('1. Who gave?')
    }
    expect(strFromU8(unzipSync(new Uint8Array(await lessonDocx(students())))['word/document.xml']).match(/w:leader="underscore"/g)).toHaveLength(3)
  })
  it('show the words and answers on the answer sheet', async () => {
    for (const text of [textOf(await lessonDocx(answers())), pdfText(await lessonPdf(answers(), false)).join('')]) {
      for (const s of ['Answer sheet', 'so loved the world', 'SECRETANSWER']) expect(text).toContain(s)
      expect(text).not.toContain('SECRETNOTE')
    }
  })
  it('are saved under names that tell them apart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'handout-'))
    const askPath = vi.fn(async (name: string) => join(dir, name))
    for (const sheet of ['students', 'answers'] as const) {
      const r = await exportHandout({ lesson: LESSON, sheet, format: 'docx', open: false }, { sources, askPath, openPath: async () => '' })
      const name = `Born again - ${sheet === 'students' ? 'handout' : 'answers'}.docx`
      expect(r).toEqual({ kind: 'saved', fileName: name, openError: null })
      expect(textOf(readFileSync(join(dir, name))).includes('SECRETANSWER')).toBe(sheet === 'answers')
    }
  })
  it('checks what the window asks for; anything but the answer sheet is the students’ page', () => {
    expect(normalizeHandoutRequest({ lesson: { steps: [] } })).toBeNull()
    expect(normalizeHandoutRequest({ lesson: LESSON, sheet: 'other', format: 'pdf', open: false })).toMatchObject({ sheet: 'students', format: 'pdf', open: false })
  })
})
```

- [ ] **Step 2:** Run it — expect FAIL.
- [ ] **Step 3: Write the code**

`src/main/lessonExport/handoutDoc.ts`:

```ts
import { blanksIn, forStudents, lessonHandout, wordList, type HandoutQuestion, type StepHandout } from '../../shared/handout'
import type { HandoutSheet } from '../../shared/lessonExport'
import type { Lesson } from '../../shared/lesson'
import { findMap, stepLabel } from '../../shared/lessonCheck'
import { parseReferences } from '../../shared/parser'
import type { LessonBlock, LessonDoc, LessonDocSources, VersePart } from './lessonDoc'

export const WHOLE_LESSON = 'About the whole lesson'

/** The students' page or the answer sheet. The students' page is made from a copy of the lesson without answers and notes. */
export function buildHandoutDoc(original: Lesson, sheet: HandoutSheet, src: LessonDocSources): LessonDoc {
  const answers = sheet === 'answers'
  const lesson = answers ? original : forStudents(original)
  const choices = lessonHandout(lesson)
  const blocks: LessonBlock[] = []
  const blanked: string[] = []
  let number = 0

  const questions = (list: HandoutQuestion[]) => {
    for (const q of list) {
      const text = q.text.trim()
      if (!text) continue
      number++
      if (answers) blocks.push({ kind: 'answer', number, text, answer: q.answer.trim() })
      else blocks.push({ kind: 'question', number, text, lines: q.lines })
    }
  }
  /** A verse cut at its blanks. */
  const parts = (handout: StepHandout | undefined, key: string, text: string): VersePart[] => {
    const out: VersePart[] = []
    let at = 0
    for (const w of handout?.whole ? [] : blanksIn(handout, { key, text })) {
      if (w.start > at) out.push(text.slice(at, w.start))
      out.push(answers ? { filled: w.word } : { blank: true })
      blanked.push(w.word)
      at = w.end
    }
    if (at < text.length) out.push(text.slice(at))
    return out
  }

  for (const step of lesson.steps) {
    const isMap = step.kind === 'map'
    // A map left out still has its questions, under its name.
    if (isMap && !choices.maps && !step.handout?.questions.length) continue
    blocks.push({ kind: 'heading', level: 1, text: stepLabel(step, src.index, src.maps) })
    if (step.kind === 'map') {
      const map = findMap(step.name, src.maps)
      const picture = map && choices.maps ? src.picture(map, step.view) : null
      if (map && picture) blocks.push({ kind: 'picture', picture }, { kind: 'credit', text: map.credit })
      else if (choices.maps) blocks.push({ kind: 'missing' })
    } else {
      const parsed = parseReferences(step.text, src.index)
      if (parsed.errors.length > 0 || parsed.groups.length === 0) blocks.push({ kind: 'missing' })
      else {
        for (const g of parsed.groups) {
          if (parsed.groups.length > 1) blocks.push({ kind: 'heading', level: 2, text: g.label })
          const spansChapters = g.startChapter !== g.endChapter
          blocks.push({
            kind: 'gapped',
            verses: src.getVerses(g).map(v => ({
              number: spansChapters ? `${v.chapter}:${v.verse}` : `${v.verse}`,
              parts: parts(step.handout, `${v.bookId}.${v.chapter}.${v.verse}`, v.text),
            })),
          })
        }
      }
    }
    questions(step.handout?.questions ?? [])
  }
  if (choices.questions.some(q => q.text.trim())) {
    blocks.push({ kind: 'heading', level: 1, text: WHOLE_LESSON })
    questions(choices.questions)
  }

  const top: LessonBlock[] = []
  if (answers) top.push({ kind: 'subtitle', text: 'Answer sheet' })
  else {
    if (choices.nameDate) top.push({ kind: 'nameDate' })
    if (choices.wordList && blanked.length > 0) {
      const { words, repeated } = wordList(blanked)
      top.push({ kind: 'words', heading: repeated ? 'Words to use (some more than once)' : 'Words to use', words })
    }
  }
  return { title: lesson.title, blocks: [...top, ...blocks] }
}
```

`src/main/lessonExport/exportHandout.ts`:

```ts
import type { HandoutRequest, LessonExportResult } from '../../shared/lessonExport'
import { safeFileName } from '../lessonFiles'
import { saveDocument, type LessonExportDeps } from './exportLesson'
import { buildHandoutDoc } from './handoutDoc'

/** Asks where to save the students' page or the answer sheet, writes it (whole or not at all), then opens it if asked. */
export const exportHandout = (request: HandoutRequest, deps: LessonExportDeps): Promise<LessonExportResult> =>
  saveDocument(
    `${safeFileName(request.lesson.title)} - ${request.sheet === 'answers' ? 'answers' : 'handout'}`,
    request,
    () => buildHandoutDoc(request.lesson, request.sheet, deps.sources),
    deps,
  )
```

Changes:

```diff
--- a/src/shared/lessonExport.ts
+++ b/src/shared/lessonExport.ts
@@ -18,4 +18,14 @@
 }
 
+/** The students' page, or the teacher's sheet with the answers. */
+export type HandoutSheet = 'students' | 'answers'
+
+export interface HandoutRequest {
+  lesson: Lesson
+  sheet: HandoutSheet
+  format: LessonExportFormat
+  open: boolean
+}
+
 /** openError: why Windows could not open the saved file; null when it opened or was not asked to. */
 export type LessonExportResult =
@@ -38,4 +48,11 @@
 }
 
+/** Checks a handout request sent by the window; null when it is not a lesson with at least one step. */
+export function normalizeHandoutRequest(raw: unknown): HandoutRequest | null {
+  const r = normalizeLessonExportRequest(raw)
+  if (!r) return null
+  return { lesson: r.lesson, sheet: (raw as Record<string, unknown>).sheet === 'answers' ? 'answers' : 'students', format: r.format, open: r.open }
+}
+
 export interface PixelRect {
   x: number
```

```diff
--- a/src/main/lessonExport/lessonDoc.ts
+++ b/src/main/lessonExport/lessonDoc.ts
@@ -12,4 +12,7 @@
 }
 
+/** Part of a handout's verse: text, a blank, or on the answer sheet the word that fills it. */
+export type VersePart = string | { blank: true } | { filled: string }
+
 /** One piece of an exported lesson, in reading order. Both writers draw the same blocks. */
 export type LessonBlock =
@@ -20,4 +23,11 @@
   | { kind: 'note'; text: string }
   | { kind: 'missing' }
+  // Only in handouts:
+  | { kind: 'subtitle'; text: string }
+  | { kind: 'nameDate' }
+  | { kind: 'words'; heading: string; words: string[] }
+  | { kind: 'gapped'; verses: { number: string; parts: VersePart[] }[] }
+  | { kind: 'question'; number: number; text: string; lines: number }
+  | { kind: 'answer'; number: number; text: string; answer: string }
 
 export interface LessonDoc {
@@ -35,4 +45,9 @@
 }
 
+/** Every blank is this long, so its length tells nothing about the word. */
+export const BLANK = '_'.repeat(14)
+export const NAME_LINE = `Name ${'_'.repeat(34)}   Date ${'_'.repeat(16)}`
+export const hasBlanks = (parts: VersePart[]) => parts.some(p => typeof p !== 'string' && 'blank' in p)
+
 /** What a step that cannot be shown says in the document. */
 export const NOT_FOUND = '(not found)'
```

```diff
--- a/src/main/lessonExport/exportLesson.ts
+++ b/src/main/lessonExport/exportLesson.ts
@@ -3,5 +3,5 @@
 import type { LessonExportFormat, LessonExportRequest, LessonExportResult } from '../../shared/lessonExport'
 import { safeFileName } from '../lessonFiles'
-import { buildLessonDoc, type LessonDocSources } from './lessonDoc'
+import { buildLessonDoc, type LessonDoc, type LessonDocSources } from './lessonDoc'
 import { lessonDocx } from './lessonDocx'
 import { lessonPdf } from './lessonPdf'
@@ -16,10 +16,18 @@
 
 /** Asks where to save, writes the lesson there (whole or not at all), then opens it if asked. */
-export async function exportLesson(request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult> {
-  const outPath = await deps.askPath(`${safeFileName(request.lesson.title)}.${request.format}`, request.format)
+export const exportLesson = (request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult> =>
+  saveDocument(safeFileName(request.lesson.title), request, () => buildLessonDoc(request.lesson, request.includeNotes, deps.sources), deps)
+
+export async function saveDocument(
+  name: string,
+  request: { format: LessonExportFormat; open: boolean },
+  build: () => LessonDoc,
+  deps: LessonExportDeps,
+): Promise<LessonExportResult> {
+  const outPath = await deps.askPath(`${name}.${request.format}`, request.format)
   if (!outPath) return { kind: 'canceled' }
   const part = `${outPath}.part`
   try {
-    const doc = buildLessonDoc(request.lesson, request.includeNotes, deps.sources)
+    const doc = build()
     const bytes = request.format === 'pdf' ? await lessonPdf(doc) : await lessonDocx(doc)
     await writeFile(part, bytes)
```

```diff
--- a/src/main/lessonExport/lessonPdf.ts
+++ b/src/main/lessonExport/lessonPdf.ts
@@ -2,9 +2,11 @@
 import PDFDocument from 'pdfkit'
 import { PAGE } from '../../shared/exportLayout'
-import { NOT_FOUND, type LessonDoc } from './lessonDoc'
+import { BLANK, hasBlanks, NAME_LINE, NOT_FOUND, type LessonDoc } from './lessonDoc'
 
 const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin
 const TEXT_HEIGHT = PAGE.height - 2 * PAGE.margin
 const BOTTOM = PAGE.height - PAGE.margin
+/** Between the lines to write an answer on. */
+const WRITING_PITCH = 24
 
 /** The lesson as a PDF on Letter pages, in the Times fonts every PDF reader has. */
@@ -15,4 +17,9 @@
     pdf.font(font).fontSize(size).fillColor(color).text(text, { width: TEXT_WIDTH })
 
+  /** Starts a new page when this much does not fit on this one. */
+  const keep = (height: number) => {
+    if (pdf.y + height > BOTTOM) pdf.addPage()
+  }
+
   para('Times-Bold', 20, doc.title)
   for (const b of doc.blocks) {
@@ -21,4 +28,6 @@
     switch (b.kind) {
       case 'heading':
+        // With at least the first lines of what it is over.
+        keep(b.level === 1 ? 70 : 50)
         para('Times-Bold', b.level === 1 ? 14 : 12, b.text)
         break
@@ -48,4 +57,45 @@
         para('Times-Italic', 11, NOT_FOUND)
         break
+      case 'subtitle':
+        para('Times-Italic', 14, b.text)
+        break
+      case 'nameDate':
+        para('Times-Roman', 12, NAME_LINE)
+        break
+      case 'words':
+        pdf.font('Times-Bold').fontSize(12).fillColor('black').text(`${b.heading}: `, { width: TEXT_WIDTH, continued: true })
+        pdf.font('Times-Roman').text(b.words.join('  ·  '), { lineGap: 4 })
+        break
+      case 'gapped':
+        for (const v of b.verses) {
+          // Room to write in the blanks.
+          const lineGap = hasBlanks(v.parts) ? 9 : 2
+          pdf.font('Times-Bold').fontSize(8).fillColor('black').text(`${v.number} `, { width: TEXT_WIDTH, continued: true, lineGap })
+          v.parts.forEach((p, i) => {
+            const continued = i < v.parts.length - 1
+            if (typeof p !== 'string' && 'filled' in p) pdf.font('Times-Bold').fontSize(12).text(p.filled, { continued, underline: true })
+            else pdf.font('Times-Roman').fontSize(12).text(typeof p === 'string' ? p : BLANK, { continued, underline: false })
+          })
+        }
+        break
+      case 'question': {
+        const text = `${b.number}. ${b.text}`
+        keep(pdf.font('Times-Roman').fontSize(12).heightOfString(text, { width: TEXT_WIDTH }) + (b.lines > 0 ? WRITING_PITCH : 0))
+        para('Times-Roman', 12, text)
+        for (let i = 0; i < b.lines; i++) {
+          keep(WRITING_PITCH)
+          pdf.y += WRITING_PITCH
+          pdf.moveTo(PAGE.margin, pdf.y).lineTo(PAGE.width - PAGE.margin, pdf.y).lineWidth(0.5).stroke('#555555')
+        }
+        if (b.lines > 0) pdf.y += 6
+        break
+      }
+      case 'answer': {
+        const text = `${b.number}. ${b.text}`
+        keep(pdf.font('Times-Roman').fontSize(12).heightOfString(text, { width: TEXT_WIDTH }) + 16)
+        para('Times-Roman', 12, text)
+        if (b.answer) para('Times-Bold', 12, b.answer)
+        break
+      }
     }
   }
```

```diff
--- a/src/main/lessonExport/lessonDocx.ts
+++ b/src/main/lessonExport/lessonDocx.ts
@@ -1,4 +1,4 @@
-import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx'
-import { NOT_FOUND, type LessonDoc } from './lessonDoc'
+import { Document, HeadingLevel, ImageRun, LeaderType, Packer, Paragraph, Tab, TabStopType, TextRun, UnderlineType } from 'docx'
+import { BLANK, hasBlanks, NAME_LINE, NOT_FOUND, type LessonDoc, type VersePart } from './lessonDoc'
 
 /** Pixels at 96 per inch: the text width and height of a Letter page with 1-inch margins. */
@@ -8,4 +8,20 @@
 const italic = (text: string, size?: number) => new Paragraph({ children: [new TextRun({ text, italics: true, size })] })
 
+/** 12 point, in half points: easier to read and write in than Word's usual size. */
+const plain = (text: string, bold = false) => new TextRun({ text, size: 24, bold })
+
+/** A line to write on: underscores up to the right margin (6.5 inches, in twentieths of a point). */
+const writingLine = (last: boolean) =>
+  new Paragraph({
+    spacing: { before: 200, after: last ? 200 : 0 },
+    tabStops: [{ type: TabStopType.RIGHT, position: 9360, leader: LeaderType.UNDERSCORE }],
+    children: [new TextRun({ children: [new Tab()] })],
+  })
+
+const versePart = (p: VersePart) => {
+  if (typeof p === 'string') return plain(p)
+  return 'filled' in p ? new TextRun({ text: p.filled, size: 24, bold: true, underline: { type: UnderlineType.SINGLE } }) : plain(BLANK)
+}
+
 /** The lesson as a Word document with real headings, so it can be edited. */
 export async function lessonDocx(doc: LessonDoc): Promise<Buffer> {
@@ -14,5 +30,5 @@
     switch (b.kind) {
       case 'heading':
-        children.push(new Paragraph({ text: b.text, heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2 }))
+        children.push(new Paragraph({ text: b.text, heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, keepNext: true }))
         break
       case 'verses':
@@ -36,4 +52,34 @@
         children.push(italic(NOT_FOUND))
         break
+      case 'subtitle':
+        children.push(italic(b.text, 28))
+        break
+      case 'nameDate':
+        children.push(new Paragraph({ spacing: { before: 120, after: 240 }, children: [plain(NAME_LINE)] }))
+        break
+      case 'words':
+        children.push(
+          new Paragraph({ spacing: { after: 120 }, children: [plain(`${b.heading}: `, true), plain(b.words.join('  ·  '))] }),
+        )
+        break
+      case 'gapped':
+        for (const v of b.verses) {
+          children.push(
+            new Paragraph({
+              // Room to write in the blanks: one and a half lines.
+              spacing: hasBlanks(v.parts) ? { line: 360 } : undefined,
+              children: [new TextRun({ text: `${v.number} `, bold: true, superScript: true }), ...v.parts.map(versePart)],
+            }),
+          )
+        }
+        break
+      case 'question':
+        children.push(new Paragraph({ keepNext: b.lines > 0, keepLines: true, spacing: { before: 200 }, children: [plain(`${b.number}. ${b.text}`)] }))
+        for (let i = 0; i < b.lines; i++) children.push(writingLine(i === b.lines - 1))
+        break
+      case 'answer':
+        children.push(new Paragraph({ keepNext: b.answer !== '', keepLines: true, spacing: { before: 200 }, children: [plain(`${b.number}. ${b.text}`)] }))
+        if (b.answer) children.push(new Paragraph({ children: [plain(b.answer, true)] }))
+        break
     }
   }
```

- [ ] **Step 4:** Run it with `tests/main/lessonDoc.test.ts`, `lessonDocx.test.ts`, `lessonPdf.test.ts` and `exportLesson.test.ts`, which are unchanged — expect PASS. `npm run typecheck`.
- [ ] **Step 5:** Commit: `feat(handouts): the students' page and the answer sheet, in Word and PDF`.

---

### Task 3: The Handout window

**Files:** Create `src/renderer/src/control/{useHandout.ts,HandoutWindow.tsx,handout.css}`; modify `src/shared/{ipc,api}.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/renderer/src/control/{useLesson.ts,LessonList.tsx,ControlScreen.tsx}`, `tests/helpers/fakeControlApi.ts`, `tests/renderer/LessonList.test.tsx`; test `tests/renderer/HandoutStudy.test.tsx`.

**Interfaces**
- Consumes: Tasks 1 and 2.
- Produces: `ControlApi.exportHandout(request: HandoutRequest)`, `LessonControl.change(fn)`, the **Handout…** button.

- [ ] **Step 1: Write the failing tests** `tests/renderer/HandoutStudy.test.tsx`

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson, Lesson } from '../../src/shared/lesson'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

// Every verse of the fake Bible is "God so loved".
const LESSON: Lesson = {
  title: 'Love',
  opening: '',
  steps: [
    { kind: 'passage', text: 'John 3:16-18', note: 'SECRET note' },
    { kind: 'passage', text: 'Rom 5:8', note: '' },
  ],
}
const open = async (more: Partial<ControlApi> = {}, lesson = LESSON) => {
  const api = await openStudyWindow({ getLesson: async () => ({ lesson, path: null, dirty: false }), ...more })
  if (!button('Handout…')) await click(find('section[aria-label="Lists"] .section__head button'))
  if (!button('Handout…')) await click(button('Lesson'))
  await click(button('Handout…'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => (api.setLesson.mock.calls as unknown as [KeptLesson][]).at(-1)![0]
const word = (verse: string, at: number) => find(`.handout-word[data-verse="${verse}"][data-at="${at}"]`)!
const blanked = () => all('.handout-word.is-blank').map(w => `${w.dataset.verse} ${w.textContent}`)
const named = (label: string) => all('button, input, select').find(e => e.getAttribute('aria-label') === label)! as HTMLInputElement
const fill = (el: HTMLInputElement | HTMLSelectElement, value: string) =>
  settle(() => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
const tick = (label: string) => click(all('.handout label').find(l => l.textContent!.trim() === label)!.querySelector('input'))
const page = () => find('.handout__page')!.textContent!

describe('the handout window', () => {
  it('blanks the clicked word and brings it back; the lesson keeps it and is unsaved', async () => {
    const api = await open()
    await click(word('43.3.16', 3))
    expect(blanked()).toEqual(['43.3.16 loved'])
    expect(page()).toContain('Words to use: loved')
    expect(kept(api)).toMatchObject({ dirty: true, lesson: { steps: [{ handout: { blanks: [{ verse: '43.3.16', at: 3, word: 'loved' }] } }, {}] } })
    await click(word('43.3.16', 3))
    expect(blanked()).toEqual([])
    expect(kept(api).lesson).toEqual(LESSON)
  })
  it('does the same from the keyboard', async () => {
    await open()
    word('43.3.16', 1).focus()
    await press('ArrowRight', {}, document.activeElement!)
    await press('ArrowRight', {}, document.activeElement!)
    await press(' ', {}, document.activeElement!)
    expect(blanked()).toEqual(['43.3.16 loved'])
  })
  it('suggests, clears, leaves whole and undoes', async () => {
    await open()
    await click(button('Suggest blanks'))
    const suggested = blanked()
    expect(suggested.length).toBeGreaterThan(0)
    await click(button('Suggest blanks'))
    expect([blanked(), find('.handout [role="status"]')!.textContent]).toEqual([suggested, 'There are already that many blanks.'])
    await click(named('Leave whole: John 3:16-18'))
    expect(page()).not.toContain('Words to use')
    await click(button('Undo'))
    await click(named('Clear blanks: John 3:16-18'))
    expect(blanked()).toEqual([])
    await click(button('Undo'))
    await click(button('Undo'))
    expect([blanked(), button('Undo')!.hasAttribute('disabled')]).toEqual([[], true])
  })
  it('takes questions under a passage and at the end, numbered through; empty ones go when it closes', async () => {
    const api = await open()
    await click(named('Add question: John 3:16-18'))
    await fill(named('Question 1'), 'Who')
    await fill(named('Question 1'), 'Who loved?')
    await fill(named('Answer 1'), 'God')
    await press('Enter', {}, named('Question 1'))
    expect(document.activeElement).toBe(named('Question 2'))
    await click(named('Add question: About the whole lesson'))
    await fill(named('Question 3'), 'And you?')
    await fill(named('Lines for question 3'), '4')
    await click(named('Move question 1 down'))
    expect([named('Question 1').value, named('Question 2').value]).toEqual(['', 'Who loved?'])
    await click(button('Close'))
    expect(find('.handout')).toBeNull()
    expect(kept(api).lesson.steps[0].handout!.questions).toEqual([{ text: 'Who loved?', lines: 2, answer: 'God' }])
    expect(kept(api).lesson.handout!.questions).toEqual([{ text: 'And you?', lines: 4, answer: '' }])
  })
  it('undoes typing in one box as one change', async () => {
    await open()
    await click(named('Add question: Romans 5:8'))
    for (const t of ['W', 'Wh', 'Why?']) await fill(named('Question 1'), t)
    await click(button('Undo'))
    expect(named('Question 1').value).toBe('')
  })
  it('saves either sheet with the choices, and the answer sheet only when there is something on it', async () => {
    const exportHandout = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Love - handout.pdf', openError: null }))
    await open({ exportHandout })
    expect(button('Save answer sheet…')!.hasAttribute('disabled')).toBe(true)
    await click(word('45.5.8', 1))
    await tick('Word list')
    await fill(named('Format'), 'pdf')
    await tick('Open it when saved')
    await click(button('Save handout…'))
    expect(find('.handout [role="status"]')!.textContent).toBe('Saved: Love - handout.pdf')
    await click(button('Save answer sheet…'))
    expect(exportHandout.mock.calls.map(c => (c as unknown[])[0])).toMatchObject([
      { sheet: 'students', format: 'pdf', open: false, lesson: { handout: { wordList: false } } },
      { sheet: 'answers', format: 'pdf', open: false },
    ])
  })
  it('asks first when a step cannot be shown', async () => {
    const api = await open({}, { ...LESSON, steps: [...LESSON.steps, { kind: 'passage', text: 'jn 99:1', note: '' }] })
    expect(page()).toContain('(not found)')
    await click(button('Save handout…'))
    expect(api.exportHandout).not.toHaveBeenCalled()
    await click(button('Save anyway'))
    expect(api.exportHandout).toHaveBeenCalledTimes(1)
  })
  it('says when the verses cannot be loaded, and tries again', async () => {
    let works = false
    const { fakeGroups } = await import('../helpers/fakeControlApi')
    await open({ loadGroups: async g => (works ? fakeGroups(g) : Promise.reject(new Error('no'))) })
    expect(page()).toContain("Couldn't load the verses.")
    works = true
    await click(button('Retry'))
    await settle()
    expect(word('43.3.16', 1).textContent).toBe('God')
  })
  it('shows no private note, and its keys reach neither the study window nor the display', async () => {
    const api = await open()
    expect(page()).not.toContain('SECRET')
    const before = title()
    for (const k of ['n', 'b', 'PageDown', 'F5', '?']) await press(k, {}, word('43.3.16', 1))
    await press('Escape')
    expect(find('.handout')).toBeNull()
    expect(title()).toBe(before)
    expect(api.present).not.toHaveBeenCalled()
  })
})
```

```diff
--- a/tests/renderer/LessonList.test.tsx
+++ b/tests/renderer/LessonList.test.tsx
@@ -43,4 +43,5 @@
     onSaveAs: vi.fn(),
     onExport: vi.fn(),
+    onHandout: vi.fn(),
     onAnswer: vi.fn(),
     ...over,
@@ -203,4 +204,13 @@
   })
 
+  it('has Handout… after Export…, greyed out when the lesson has no steps', async () => {
+    const p = props()
+    await mount(p)
+    await settle(() => button('Handout…')!.click())
+    expect(p.onHandout).toHaveBeenCalled()
+    await mount(props({ kept: { ...KEPT, lesson: { ...KEPT.lesson, steps: [] } } }))
+    expect(button('Handout…')!.disabled).toBe(true)
+  })
+
   it('has Export… after Save As…, greyed out with no lesson or no steps', async () => {
     const p = props()
```

```diff
--- a/tests/helpers/fakeControlApi.ts
+++ b/tests/helpers/fakeControlApi.ts
@@ -8,4 +8,5 @@
 import type { SearchHit } from '../../src/shared/search'
 import type { KeptLesson, LessonFileResult, SaveLessonResult } from '../../src/shared/lesson'
+import type { HandoutRequest, LessonExportResult } from '../../src/shared/lessonExport'
 import type { MapEntry } from '../../src/shared/maps'
 import { sortNotes, type BringInResult, type VerseNote } from '../../src/shared/notes'
@@ -123,4 +124,5 @@
     saveLessonFile: vi.fn(async (): Promise<SaveLessonResult> => ({ kind: 'canceled' })),
     exportLesson: vi.fn(async () => ({ kind: 'canceled' as const })),
+    exportHandout: vi.fn(async (_: HandoutRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
     listFonts: vi.fn(async () => ['Georgia', 'Arial']),
     getDisplayInfo: vi.fn(async () => ({ width: 1920, height: 1080, secondMonitor: true, monitors: [], chosenMonitorId: null, activeMonitorId: null })),
```

- [ ] **Step 2:** Run both — expect FAIL.
- [ ] **Step 3: Write the code**

`src/renderer/src/control/useHandout.ts`:

```ts
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lesson } from '../../../shared/lesson'
import { parseReferences } from '../../../shared/parser'
import type { BibleIndex, DisplayGroup, RefGroup } from '../../../shared/types'

export const UNDO_MAX = 20

export interface HandoutControl {
  /** Each step's passages; null for a map or a step that cannot be shown. */
  passages: 'loading' | 'error' | (DisplayGroup[] | null)[]
  retry(): void
  /** Changes the lesson. Changes with the same `typing` one after another are undone together. */
  change(change: (lesson: Lesson) => Lesson, typing?: string): void
  canUndo: boolean
  undo(): void
}

/** The handout window's verses, and its changes to the lesson with Undo. */
export function useHandout(lesson: Lesson, onChange: (change: (lesson: Lesson) => Lesson) => void, index: BibleIndex): HandoutControl {
  const [passages, setPassages] = useState<HandoutControl['passages']>('loading')
  const [attempt, setAttempt] = useState(0)
  const past = useRef<Lesson[]>([])
  const lastTyping = useRef<string | undefined>(undefined)
  const [canUndo, setCanUndo] = useState(false)

  const texts = lesson.steps.map(s => (s.kind === 'passage' ? s.text : null))
  const groups = useMemo(
    () =>
      texts.map((text): RefGroup[] | null => {
        const parsed = text === null ? null : parseReferences(text, index)
        return parsed && parsed.errors.length === 0 && parsed.groups.length > 0 ? parsed.groups : null
      }),
    [JSON.stringify(texts), index],
  )
  useEffect(() => {
    let live = true
    setPassages('loading')
    window.bible.control.loadGroups(groups.flatMap(g => g ?? [])).then(
      loaded => {
        if (!live) return
        let at = 0
        setPassages(groups.map(g => (g ? loaded.slice(at, (at += g.length)) : null)))
      },
      () => live && setPassages('error'),
    )
    return () => {
      live = false
    }
  }, [groups, attempt])

  return {
    passages,
    retry: () => setAttempt(n => n + 1),
    change: (change, typing) => {
      if (change(lesson) === lesson) return
      if (!typing || typing !== lastTyping.current) past.current = [...past.current, lesson].slice(-UNDO_MAX)
      lastTyping.current = typing
      setCanUndo(true)
      onChange(change)
    },
    canUndo,
    undo: () => {
      const before = past.current.pop()
      lastTyping.current = undefined
      setCanUndo(past.current.length > 0)
      if (before) onChange(() => before)
    },
  }
}
```

`src/renderer/src/control/HandoutWindow.tsx`:

```tsx
import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import {
  blanksIn, changeQuestions, changeStep, changeWhole, dropEmptyQuestions, lessonHandout, LINES_MAX, newQuestion, QUESTIONS_MAX,
  suggestBlanks, toggleBlank, verseWords, wordList, type Amount, type HandoutQuestion, type LessonHandout, type StepHandout, type VerseText,
} from '../../../shared/handout'
import type { Lesson } from '../../../shared/lesson'
import { findMap, stepLabel } from '../../../shared/lessonCheck'
import type { HandoutSheet, LessonExportFormat, LessonExportResult } from '../../../shared/lessonExport'
import { mapUrl, type MapEntry } from '../../../shared/maps'
import type { BibleIndex, DisplayGroup } from '../../../shared/types'
import { useHandout } from './useHandout'
import './handout.css'

export interface HandoutFilePrefs {
  format: LessonExportFormat
  open: boolean
}

interface Props {
  lesson: Lesson
  onChange(change: (lesson: Lesson) => Lesson): void
  index: BibleIndex
  maps: MapEntry[]
  /** Steps marked ⚠: they appear as "not found". */
  problemCount: number
  files: HandoutFilePrefs
  onFiles(files: HandoutFilePrefs): void
  onSave(sheet: HandoutSheet): Promise<LessonExportResult>
  onClose(): void
}

const NO_QUESTIONS: HandoutQuestion[] = []
const versesOf = (groups: DisplayGroup[]): VerseText[] =>
  groups.flatMap(g => g.verses.map(v => ({ key: `${v.bookId}.${v.chapter}.${v.verse}`, text: v.text })))

/** A passage whose words can be clicked. Drawn again only when its own part of the handout changes. */
const Passage = memo(function Passage({ step, groups, handout }: { step: number; groups: DisplayGroup[]; handout: StepHandout | undefined }) {
  let first = true
  return (
    <div className={handout?.whole ? 'handout-verses is-whole' : 'handout-verses'}>
      {groups.map((g, gi) => {
        const spansChapters = g.verses[0]?.chapter !== g.verses.at(-1)?.chapter
        return (
          <div key={gi}>
            {groups.length > 1 && <h4>{g.label}</h4>}
            {g.verses.map(v => {
              const key = `${v.bookId}.${v.chapter}.${v.verse}`
              const blanked = new Set(blanksIn(handout, { key, text: v.text }).map(w => w.at))
              const parts: ReactNode[] = []
              let at = 0
              for (const w of verseWords(v.text)) {
                parts.push(v.text.slice(at, w.start))
                parts.push(
                  <span
                    key={w.at}
                    role="button"
                    // Tab stops once in each passage; the arrow keys go on from there.
                    tabIndex={first ? 0 : -1}
                    className={blanked.has(w.at) ? 'handout-word is-blank' : 'handout-word'}
                    aria-pressed={blanked.has(w.at)}
                    data-step={step}
                    data-verse={key}
                    data-at={w.at}
                  >
                    {w.word}
                  </span>,
                )
                first = false
                at = w.end
              }
              parts.push(v.text.slice(at))
              return (
                <p key={key}>
                  <sup>{spansChapters ? `${v.chapter}:${v.verse}` : v.verse}</sup> {parts}
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
})

interface QuestionsProps {
  questions: HandoutQuestion[]
  /** The number of the first one. */
  from: number
  /** Says what they are about, for the buttons' names. */
  about: string
  onChange(change: (q: HandoutQuestion[]) => HandoutQuestion[], typing?: string): void
}

function Questions({ questions, from, about, onChange }: QuestionsProps) {
  const [fresh, setFresh] = useState<number | null>(null)
  const set = (i: number, patch: Partial<HandoutQuestion>, field?: string) =>
    onChange(all => all.map((q, j) => (j === i ? { ...q, ...patch } : q)), field && `${about}/${i}/${field}`)
  const insert = (at: number) => {
    if (questions.length >= QUESTIONS_MAX) return
    setFresh(at)
    onChange(all => [...all.slice(0, at), newQuestion(), ...all.slice(at)])
  }
  const swap = (i: number, j: number) =>
    onChange(all => all.map((q, k) => (k === i ? all[j] : k === j ? all[i] : q)))
  const onEnter = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    insert(i + 1)
  }
  return (
    <div className="handout-questions">
      {questions.map((q, i) => {
        const n = from + i
        return (
          <div key={i} className="handout-question">
            <div className="handout-question__row">
              <span>{n}.</span>
              <input
                type="text"
                aria-label={`Question ${n}`}
                placeholder="Your question"
                maxLength={500}
                autoFocus={fresh === i}
                value={q.text}
                onChange={e => set(i, { text: e.target.value }, 'text')}
                onKeyDown={onEnter(i)}
              />
              <label>
                Lines{' '}
                <select aria-label={`Lines for question ${n}`} value={q.lines} onChange={e => set(i, { lines: Number(e.target.value) })}>
                  {Array.from({ length: LINES_MAX + 1 }, (_, k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn" title="Move up" aria-label={`Move question ${n} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}>
                ↑
              </button>
              <button
                type="button"
                className="btn"
                title="Move down"
                aria-label={`Move question ${n} down`}
                disabled={i === questions.length - 1}
                onClick={() => swap(i, i + 1)}
              >
                ↓
              </button>
              <button type="button" className="btn" title="Delete" aria-label={`Delete question ${n}`} onClick={() => onChange(all => all.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
            <input
              type="text"
              className="handout-question__answer"
              aria-label={`Answer ${n}`}
              placeholder="Answer (only on your answer sheet)"
              maxLength={1000}
              value={q.answer}
              onChange={e => set(i, { answer: e.target.value }, 'answer')}
              onKeyDown={onEnter(i)}
            />
          </div>
        )
      })}
      <button type="button" className="link-btn" aria-label={`Add question: ${about}`} disabled={questions.length >= QUESTIONS_MAX} onClick={() => insert(questions.length)}>
        + Add question
      </button>
    </div>
  )
}

/** Makes a handout from the open lesson: words to blank, questions, and the two files. */
export function HandoutWindow({ lesson, onChange, index, maps, problemCount, files, onFiles, onSave, onClose }: Props) {
  const { passages, retry, change, canUndo, undo } = useHandout(lesson, onChange, index)
  const [amount, setAmount] = useState<Amount>('some')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState<HandoutSheet | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const choices = lessonHandout(lesson)

  const close = () => {
    if (busy) return
    if (dropEmptyQuestions(lesson) !== lesson) onChange(dropEmptyQuestions)
    onClose()
  }
  // Runs before the study window's own key handler, so Esc can never clear the display from here.
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      latest.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const verses = lesson.steps.map((_, i) => {
    const groups = typeof passages === 'string' ? null : passages[i]
    return groups ? versesOf(groups) : null
  })
  const blanked = lesson.steps.flatMap((s, i) => (s.handout?.whole ? [] : (verses[i] ?? []).flatMap(v => blanksIn(s.handout, v).map(w => w.word))))
  const list = wordList(blanked)
  const allQuestions = [...lesson.steps.flatMap(s => s.handout?.questions ?? []), ...choices.questions]
  const hasAnswers = blanked.length > 0 || allQuestions.some(q => q.text.trim() && q.answer.trim())

  const toggle = (el: HTMLElement) => {
    const { step, verse, at } = el.dataset
    change(l => toggleBlank(l, Number(step), { verse: verse!, at: Number(at), word: el.textContent! }))
  }
  const wordAt = (e: { target: EventTarget }) => (e.target as Element).closest<HTMLElement>('.handout-word')
  const onPageClick = (e: MouseEvent) => {
    const el = wordAt(e)
    if (el) toggle(el)
  }
  const onPageKey = (e: KeyboardEvent) => {
    const el = wordAt(e)
    if (!el) return
    if (e.key === ' ' || e.key === 'Enter') toggle(el)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const words = [...pageRef.current!.querySelectorAll<HTMLElement>('.handout-word')]
      words[words.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1)]?.focus()
    } else return
    e.preventDefault()
  }

  const suggest = () => {
    const found = lesson.steps.map((s, i) => suggestBlanks(verses[i] ?? [], s.handout, amount))
    const n = found.reduce((sum, b) => sum + b.length, 0)
    setStatus(n === 0 ? 'There are already that many blanks.' : `Added ${n} ${n === 1 ? 'blank' : 'blanks'}.`)
    if (n === 0) return
    change(l => found.reduce((out, blanks, i) => (blanks.length ? changeStep(out, i, h => ({ ...h, blanks: [...h.blanks, ...blanks] })) : out), l))
  }

  const save = async (sheet: HandoutSheet) => {
    setAsking(null)
    setBusy(true)
    setStatus(null)
    try {
      const r = await onSave(sheet)
      if (r.kind === 'saved') setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      else if (r.kind === 'error') setStatus(`Could not save: ${r.message}`)
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  const choice = (key: 'wordList' | 'nameDate' | 'maps', label: string) => (
    <label>
      <input type="checkbox" checked={choices[key]} onChange={e => change(l => changeWhole(l, (h): LessonHandout => ({ ...h, [key]: e.target.checked })))} />{' '}
      {label}
    </label>
  )

  let number = 1
  const questions = (step: number | null, all: HandoutQuestion[], about: string) => {
    const from = number
    number += all.length
    return <Questions questions={all} from={from} about={about} onChange={(c, typing) => change(l => changeQuestions(l, step, c), typing)} />
  }

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Handout">
      <div className="handout">
        <div className="handout__bar">
          <h2>Handout</h2>
          <button type="button" className="btn" disabled={typeof passages === 'string'} onClick={suggest}>
            Suggest blanks
          </button>
          <select aria-label="How many blanks" value={amount} onChange={e => setAmount(e.target.value as Amount)}>
            <option value="few">Few</option>
            <option value="some">Some</option>
            <option value="many">Many</option>
          </select>
          <button type="button" className="btn" disabled={!canUndo} onClick={undo}>
            Undo
          </button>
          {choice('wordList', 'Word list')}
          {choice('nameDate', 'Name and date lines')}
          {choice('maps', 'Maps')}
          <button type="button" className="btn handout__close" disabled={busy} onClick={close}>
            Close
          </button>
        </div>
        <div className="handout__scroll">
          <div className="handout__page" ref={pageRef} onClick={onPageClick} onKeyDown={onPageKey}>
            <h1>{lesson.title}</h1>
            <p className="muted">Click a word to leave it blank. Click it again to bring it back.</p>
            {choices.nameDate && <p>Name ______________________ Date ____________</p>}
            {choices.wordList && list.words.length > 0 && (
              <p className="handout__words">
                <strong>{list.repeated ? 'Words to use (some more than once)' : 'Words to use'}:</strong> {list.words.join(' · ')}
              </p>
            )}
            {passages === 'error' && (
              <p className="error-text" role="alert">
                Couldn&apos;t load the verses.{' '}
                <button type="button" className="link-btn" onClick={retry}>
                  Retry
                </button>
              </p>
            )}
            {lesson.steps.map((s, i) => {
              const label = stepLabel(s, index, maps)
              const map = s.kind === 'map' ? findMap(s.name, maps) : null
              const groups = typeof passages === 'string' ? null : passages[i]
              return (
                <section key={i} aria-label={label}>
                  <h3>{label}</h3>
                  {s.kind === 'map' ? (
                    map ? (
                      choices.maps ? (
                        <img className="handout__map" src={mapUrl(map.id)} alt={map.title} draggable={false} />
                      ) : (
                        <p className="muted">The map is left out.</p>
                      )
                    ) : (
                      <p className="muted">(not found)</p>
                    )
                  ) : groups ? (
                    <>
                      <Passage step={i} groups={groups} handout={s.handout} />
                      <div className="handout__tools">
                        <button
                          type="button"
                          className="link-btn"
                          aria-label={`Clear blanks: ${label}`}
                          disabled={!s.handout?.blanks.length}
                          onClick={() => change(l => changeStep(l, i, h => ({ ...h, blanks: [] })))}
                        >
                          Clear blanks
                        </button>
                        <label>
                          <input
                            type="checkbox"
                            aria-label={`Leave whole: ${label}`}
                            checked={s.handout?.whole ?? false}
                            onChange={e => change(l => changeStep(l, i, h => ({ ...h, whole: e.target.checked })))}
                          />{' '}
                          Leave whole
                        </label>
                      </div>
                    </>
                  ) : (
                    <p className="muted">{passages === 'loading' ? 'Loading…' : passages === 'error' ? '' : '(not found)'}</p>
                  )}
                  {questions(i, s.handout?.questions ?? NO_QUESTIONS, label)}
                </section>
              )
            })}
            <section aria-label="About the whole lesson">
              <h3>About the whole lesson</h3>
              {questions(null, choices.questions, 'About the whole lesson')}
            </section>
          </div>
        </div>
        <div className="handout__bar">
          {asking ? (
            <>
              <span>
                {problemCount === 1 ? '1 step' : `${problemCount} steps`} can&apos;t be shown (⚠) and will appear as &quot;not found&quot;. Save anyway?
              </span>
              <button type="button" className="btn" autoFocus onClick={() => void save(asking)}>
                Save anyway
              </button>
              <button type="button" className="btn" onClick={() => setAsking(null)}>
                Back
              </button>
            </>
          ) : (
            <>
              <select aria-label="Format" value={files.format} onChange={e => onFiles({ ...files, format: e.target.value as LessonExportFormat })}>
                <option value="docx">Word (.docx)</option>
                <option value="pdf">PDF</option>
              </select>
              <label>
                <input type="checkbox" checked={files.open} onChange={e => onFiles({ ...files, open: e.target.checked })} /> Open it when saved
              </label>
              <button type="button" className="btn btn--primary" disabled={busy} onClick={() => (problemCount > 0 ? setAsking('students') : void save('students'))}>
                Save handout…
              </button>
              <button type="button" className="btn" disabled={busy || !hasAnswers} onClick={() => (problemCount > 0 ? setAsking('answers') : void save('answers'))}>
                Save answer sheet…
              </button>
            </>
          )}
          {status && (
            <span className="muted" role="status">
              {status}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
```

`src/renderer/src/control/handout.css`:

```css
.handout {
  display: flex;
  flex-direction: column;
  width: min(980px, 96vw);
  height: 94vh;
  background: var(--panel);
  border-radius: 8px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
}
.handout__bar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding: 10px 16px;
}
.handout__bar h2 {
  margin: 0;
  font-size: 16px;
}
.handout__close {
  margin-left: auto;
}
.handout__scroll {
  flex: 1;
  min-height: 0;
  padding: 16px;
  overflow-y: auto;
  border: solid var(--border);
  border-width: 1px 0;
  background: var(--bg);
}
.handout__page {
  max-width: 760px;
  margin: 0 auto;
  padding: 24px 36px;
  background: var(--panel);
  border: 1px solid var(--border);
}
.handout__page h1 {
  margin: 0 0 6px;
  font-size: 22px;
}
.handout__page h3 {
  margin: 20px 0 6px;
  font-size: 16px;
}
.handout__page h4 {
  margin: 8px 0 4px;
}
.handout__words {
  padding: 8px 10px;
  border: 1px solid var(--border);
}
.handout-verses {
  font: 17px/1.6 Georgia, serif;
}
.handout-verses p {
  margin: 0 0 4px;
}
.handout-word {
  border-radius: 3px;
  cursor: pointer;
}
.handout-word:hover {
  background: var(--hover);
}
.handout-word.is-blank {
  background: var(--current);
  text-decoration: underline 2px;
  text-underline-offset: 3px;
}
/* Printed without its blanks for now. */
.is-whole .handout-word.is-blank {
  background: none;
  text-decoration-style: dotted;
}
.handout__tools {
  display: flex;
  gap: 16px;
  margin: 4px 0;
  font-size: 13px;
}
.handout__map {
  display: block;
  max-width: 100%;
  max-height: 260px;
}
.handout-question {
  margin: 8px 0;
}
.handout-question__row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.handout-question input[type='text'] {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  font: inherit;
}
.handout-question__answer {
  box-sizing: border-box;
  width: 100%;
  margin-top: 4px;
}
```

Changes:

```diff
--- a/src/shared/ipc.ts
+++ b/src/shared/ipc.ts
@@ -54,4 +54,5 @@
   saveLessonFile: 'lesson:save-file',
   exportLesson: 'lesson:export',
+  exportHandout: 'lesson:handout',
   removeRecent: 'recent:remove',
   clearRecent: 'recent:clear',
```

```diff
--- a/src/shared/api.ts
+++ b/src/shared/api.ts
@@ -6,5 +6,5 @@
 import type { ExportProgress, ExportRequest } from './exportSelection'
 import type { KeptLesson, LessonFileResult, SaveLessonResult } from './lesson'
-import type { LessonExportRequest, LessonExportResult } from './lessonExport'
+import type { HandoutRequest, LessonExportRequest, LessonExportResult } from './lessonExport'
 import type { MapEntry } from './maps'
 import type { BringInResult, VerseNote } from './notes'
@@ -117,4 +117,6 @@
   /** Asks where to save, writes the lesson as Word or PDF, and opens it if asked. */
   exportLesson(request: LessonExportRequest): Promise<LessonExportResult>
+  /** Saves a lesson's student handout, or its answer sheet. */
+  exportHandout(request: HandoutRequest): Promise<LessonExportResult>
   listFonts(): Promise<string[]>
   getDisplayInfo(): Promise<DisplayInfo>
```

```diff
--- a/src/preload/index.ts
+++ b/src/preload/index.ts
@@ -68,4 +68,5 @@
     saveLessonFile: (path, title, text) => ipcRenderer.invoke(IPC.saveLessonFile, path, title, text),
     exportLesson: request => ipcRenderer.invoke(IPC.exportLesson, request),
+    exportHandout: request => ipcRenderer.invoke(IPC.exportHandout, request),
     listFonts: () => ipcRenderer.invoke(IPC.listFonts),
     getDisplayInfo: () => ipcRenderer.invoke(IPC.getDisplayInfo),
```

```diff
--- a/src/main/ipc.ts
+++ b/src/main/ipc.ts
@@ -12,5 +12,5 @@
 import { isPopoutPanel, openFlags, type PopoutPanel } from '../shared/popouts'
 import { normalizeKeptLesson } from '../shared/lesson'
-import { normalizeLessonExportRequest, type LessonExportResult } from '../shared/lessonExport'
+import { normalizeHandoutRequest, normalizeLessonExportRequest, type LessonExportResult } from '../shared/lessonExport'
 import { roundTime, withVerseFixes } from '../shared/verseStarts'
 import type { MapEntry } from '../shared/maps'
@@ -33,5 +33,6 @@
 import { listFonts } from './fonts'
 import { loadGroups } from './loadGroups'
-import { exportLesson } from './lessonExport/exportLesson'
+import { exportHandout } from './lessonExport/exportHandout'
+import { exportLesson, type LessonExportDeps } from './lessonExport/exportLesson'
 import { loadMapPicture } from './lessonExport/mapPicture'
 import { openLink } from './openLink'
@@ -95,27 +96,32 @@
     return writeLessonFile(pick.filePath, body)
   })
+  const documentDeps = (title: string): LessonExportDeps => ({
+    sources: {
+      index: createIndex(ctx.bible.verseCounts()),
+      getVerses: span => ctx.bible.getVerses(span),
+      maps: ctx.maps,
+      picture: (map, view) => loadMapPicture(ctx.mapsDir, map, view),
+    },
+    askPath: async (suggestedName, format) => {
+      const options: Electron.SaveDialogOptions = {
+        title,
+        defaultPath: suggestedName,
+        filters: [format === 'pdf' ? { name: 'PDF files', extensions: ['pdf'] } : { name: 'Word documents', extensions: ['docx'] }],
+      }
+      const parent = ctx.getControl()
+      const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
+      return pick.canceled || !pick.filePath ? null : pick.filePath
+    },
+    // Only the file just written: the window never names a path to open.
+    openPath: path => shell.openPath(path),
+  })
+  const noSteps: LessonExportResult = { kind: 'error', message: 'This lesson has no steps to export.' }
   ipcMain.handle(IPC.exportLesson, async (_e, raw: unknown): Promise<LessonExportResult> => {
     const request = normalizeLessonExportRequest(raw)
-    if (!request) return { kind: 'error', message: 'This lesson has no steps to export.' }
-    return exportLesson(request, {
-      sources: {
-        index: createIndex(ctx.bible.verseCounts()),
-        getVerses: span => ctx.bible.getVerses(span),
-        maps: ctx.maps,
-        picture: (map, view) => loadMapPicture(ctx.mapsDir, map, view),
-      },
-      askPath: async (suggestedName, format) => {
-        const options: Electron.SaveDialogOptions = {
-          title: 'Export lesson',
-          defaultPath: suggestedName,
-          filters: [format === 'pdf' ? { name: 'PDF files', extensions: ['pdf'] } : { name: 'Word documents', extensions: ['docx'] }],
-        }
-        const parent = ctx.getControl()
-        const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
-        return pick.canceled || !pick.filePath ? null : pick.filePath
-      },
-      // Only the file just written: the window never names a path to open.
-      openPath: path => shell.openPath(path),
-    })
+    return request ? exportLesson(request, documentDeps('Export lesson')) : noSteps
+  })
+  ipcMain.handle(IPC.exportHandout, async (_e, raw: unknown): Promise<LessonExportResult> => {
+    const request = normalizeHandoutRequest(raw)
+    return request ? exportHandout(request, documentDeps(request.sheet === 'answers' ? 'Save answer sheet' : 'Save handout')) : noSteps
   })
 
```

```diff
--- a/src/renderer/src/control/useLesson.ts
+++ b/src/renderer/src/control/useLesson.ts
@@ -17,4 +17,6 @@
   setNote(index: number | null, note: string): void
   rename(title: string): void
+  /** Any other change, such as to the handout. */
+  change(change: (lesson: Lesson) => Lesson): void
   markSaved(path: string): void
   /** A plain click returns the step to go to; Ctrl/Shift+click only select and return null. */
@@ -99,4 +101,5 @@
       if (t) edit(lesson => ({ ...lesson, title: t }))
     },
+    change: edit,
     markSaved: path => {
       const k = live.current.kept
```

```diff
--- a/src/renderer/src/control/LessonList.tsx
+++ b/src/renderer/src/control/LessonList.tsx
@@ -23,4 +23,5 @@
   onSaveAs(): void
   onExport(): void
+  onHandout(): void
   onAnswer(answer: 'save' | 'discard' | 'cancel'): void
 }
@@ -151,4 +152,7 @@
             Export…
           </button>
+          <button type="button" className="btn" disabled={steps.length === 0} onClick={p.onHandout}>
+            Handout…
+          </button>
         </div>
       )}
```

```diff
--- a/src/renderer/src/control/ControlScreen.tsx
+++ b/src/renderer/src/control/ControlScreen.tsx
@@ -45,4 +45,5 @@
 import { useLinks } from './useLinks'
 import { keyToAction } from './keys'
+import { HandoutWindow } from './HandoutWindow'
 import { LessonExportDialog } from './LessonExportDialog'
 import { LessonList } from './LessonList'
@@ -175,4 +176,6 @@
   const [lessonExportOpen, setLessonExportOpen] = useState(false)
   const [lessonExportPrefs, setLessonExportPrefs] = useState(DEFAULT_LESSON_EXPORT_PREFS)
+  const [handoutOpen, setHandoutOpen] = useState(false)
+  const [handoutFiles, setHandoutFiles] = useState({ format: DEFAULT_LESSON_EXPORT_PREFS.format, open: DEFAULT_LESSON_EXPORT_PREFS.open })
   const [styleOpen, setStyleOpen] = useState(false)
   const [settingsOpen, setSettingsOpen] = useState(false)
@@ -868,5 +871,5 @@
   const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
   const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
-  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || styleOpen || audioOpen || settingsOpen
+  const dialogOpen = exportOpen || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || styleOpen || audioOpen || settingsOpen
   // Esc first drops dragged words (and their toolbar); only the next Esc clears.
   const dropWords = () => {
@@ -1025,4 +1028,5 @@
             onSaveAs={() => void lessonFiles.saveAs()}
             onExport={() => setLessonExportOpen(true)}
+            onHandout={() => setHandoutOpen(true)}
             onAnswer={lessonFiles.answer}
           />
@@ -1409,4 +1413,17 @@
           />
         )}
+        {handoutOpen && lesson.kept && index && (
+          <HandoutWindow
+            lesson={lesson.kept.lesson}
+            onChange={lesson.change}
+            index={index}
+            maps={maps ?? []}
+            problemCount={lessonProblems.filter(Boolean).length}
+            files={handoutFiles}
+            onFiles={setHandoutFiles}
+            onSave={sheet => api().exportHandout({ lesson: withCatalogTitles(lesson.kept!.lesson, maps ?? []), sheet, ...handoutFiles })}
+            onClose={() => setHandoutOpen(false)}
+          />
+        )}
         {settingsOpen && (
           <SettingsDialog
```

- [ ] **Step 4:** `npm test` beside `npm run typecheck` — expect all PASS.
- [ ] **Step 5:** Commit: `feat(handouts): the Handout window`.

---

### Task 4: The real app

**Files:** Create `e2e/handouts.spec.ts`.

- [ ] **Step 1: Write the test**

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as standIns from './support/standIns'

/* Student handouts, driving the real app built by `npm run e2e`, with real verses and real files. */

const ROOT = resolve(__dirname, '..')
let app: ElectronApplication
let page: Page
let work: string
const launch = async () => {
  app = await _electron.launch({ args: ['-r', './e2e/support/ownDocuments.cjs', '.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}
const button = (name: string) => page.getByRole('button', { name, exact: true })
const handout = () => page.getByRole('dialog', { name: 'Handout' })
const word = (verse: string, at: number) => handout().locator(`.handout-word[data-verse="${verse}"][data-at="${at}"]`)
const blanked = () => handout().locator('.handout-word.is-blank').allTextContents()
const lesson = () => join(work, 'Born again.txt')
const openHandout = async () => {
  const lists = page.locator('section[aria-label="Lists"]')
  if (!(await button('Handout…').isVisible())) await lists.locator('.section__head button').first().click()
  await button('Handout…').click()
  await expect(handout()).toBeVisible()
}
const wordText = (path: string) => strFromU8(unzipSync(new Uint8Array(readFileSync(path)))['word/document.xml']).replace(/<[^>]+>/g, '')

test.describe.configure({ mode: 'serial', timeout: 25_000 })
test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  writeFileSync(lesson(), 'Lesson: Born again\r\n> SECRET opening\r\nJohn 3:14-18\r\n> SECRET note\r\nPsalms 23\r\n')
  await launch()
  await standIns.stubOpenPath(app)
})
test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('words are blanked by hand and by suggestion, and questions are added', async () => {
  await page.locator('section[aria-label="Lists"] .section__head button').first().click()
  await standIns.stubDialogs(app, { open: lesson() })
  await button('Open…').click()
  await openHandout()
  await word('43.3.16', 4).click()
  await expect.poll(blanked).toEqual(['loved'])
  await handout().getByRole('button', { name: 'Suggest blanks' }).click()
  await expect.poll(async () => (await blanked()).length).toBeGreaterThan(10)
  expect(await blanked()).toContain('loved')
  await handout().getByRole('button', { name: 'Add question: John 3:14-18' }).click()
  await page.keyboard.type('Who can have everlasting life?')
  await handout().getByLabel('Answer 1').fill('SECRETANSWER')
  await expect(handout()).not.toContainText('SECRET opening')
  await page.screenshot({ path: test.info().outputPath('window.png') })
})

test('the two files are saved apart, and only the answer sheet has the answers', async () => {
  const students = join(work, 'students.docx')
  const answers = join(work, 'answers.docx')
  await standIns.stubDialogs(app, { save: students })
  await button('Save handout…').click()
  await expect(handout().getByRole('status')).toHaveText('Saved: students.docx')
  expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe('Born again - handout.docx')
  await standIns.stubDialogs(app, { save: answers })
  await button('Save answer sheet…').click()
  await expect(handout().getByRole('status')).toHaveText('Saved: answers.docx')
  expect((await standIns.dialogsAsked(app))[0].defaultPath).toBe('Born again - answers.docx')
  expect(await standIns.openedPaths(app)).toEqual([students, answers])
  expect(wordText(students)).toContain('For God so ______________ the world')
  expect(wordText(students)).toContain('1. Who can have everlasting life?')
  expect(wordText(students)).not.toContain('SECRET')
  expect(wordText(answers)).toContain('For God so loved the world')
  expect(wordText(answers)).toContain('SECRETANSWER')
  expect(wordText(answers)).not.toContain('SECRET note')
})

test('it is saved with the lesson and is there after a restart', async () => {
  const before = await blanked()
  await page.keyboard.press('Escape')
  await expect(handout()).toHaveCount(0)
  await button('Save').click()
  await expect.poll(() => readFileSync(lesson(), 'utf8')).toContain('#handout question 2 Who can have everlasting life?')
  expect(readFileSync(lesson(), 'utf8')).toContain('#handout blank 43.3.16 4 loved')
  await app.close()
  await launch()
  await openHandout()
  await expect.poll(blanked).toEqual(before)
  await expect(handout().getByLabel('Question 1')).toHaveValue('Who can have everlasting life?')
})
```

- [ ] **Step 2:** `npx electron-vite build && npx playwright test e2e/handouts.spec.ts --reporter=line` — expect 3 passed. The features exist by now, so a failure is a bug to track down (superpowers:systematic-debugging).
- [ ] **Step 3: Prove a test can fail.** In `forStudents` keep the answers (`plain` returns `questions`) and make `buildHandoutDoc` write them for students: `tests/main/handoutDoc.test.ts` must FAIL. Put both back.
- [ ] **Step 4:** Look at the picture of the window, in light and dark. Then save both sheets as Word and PDF for a lesson with a map, open the Word files in Word, and look at every page.
- [ ] **Step 5:** Commit: `test(handouts): handouts in the real app`.

---

### Task 5: Help and the full checks

**Files:** Modify `src/renderer/src/control/HelpPanel.tsx`, `tests/renderer/HelpPanel.test.tsx`, `README.md`, `src/shared/releaseNotes.ts`.

- [ ] **Step 1: Write the failing test** in `HelpPanel.test.tsx`:

```tsx
  it('explains student handouts', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Student handouts', 'Suggest blanks', 'Leave whole', 'Save answer sheet…']) expect(out).toContain(text)
  })
```

- [ ] **Step 2: Write the help**, before `<h3>Search</h3>`:

```tsx
        <h3>Student handouts</h3>
        <p>
          <strong>Handout…</strong> in the Lesson tab makes a page to print for the class from the open lesson: its verses with
          blanks to fill in, and your own questions.
        </p>
        <ul>
          <li>
            Click a word to leave it blank, and click it again to bring it back. <strong>Suggest blanks</strong> picks some for
            you (Few, Some or Many) and never takes yours away. <strong>Leave whole</strong> prints a passage without blanks.
          </li>
          <li>
            <strong>Add question</strong> under a passage, a map or the whole lesson. Choose how many lines it gets to write on.
            An answer you type is only on your answer sheet.
          </li>
          <li>
            <strong>Word list</strong> prints the missing words in mixed-up order. Turn it off for a harder handout.
          </li>
          <li>
            <strong>Save handout…</strong> saves the students&apos; page and <strong>Save answer sheet…</strong> yours, each as
            its own Word or PDF file. Your notes are on neither.
          </li>
          <li>
            The blanks and questions are part of the lesson: <strong>Save</strong> the lesson to keep them. A version before
            0.1.35 can open that lesson, but leaves them out if it saves it.
          </li>
        </ul>
```

In the Lessons part, "Saving from the app does not keep # lines or blank lines." becomes "Saving from the app keeps only the
handout's own <code>#handout</code> lines, no other # lines or blank lines."

- [ ] **Step 3: README**, at the end of the Lessons item:

```markdown
 **Handout…** makes a page to print for the class from the lesson, with blanks to fill in (click the words, or **Suggest blanks**), your questions and a word list, and a separate answer sheet, as Word or PDF. They are kept in the lesson file as `#handout` lines.
```

- [ ] **Step 4: Release notes**, at the top of `RELEASE_NOTES` (`date` is the day the installer is built):

```ts
  {
    version: '0.1.35',
    date: '2026-12-26',
    changes: [
      'Student handouts: from a lesson, make a page to print with blanks to fill in, your own questions and a word list. Click the words to leave out, or let the app suggest some.',
      'The answer sheet is saved as a separate file. Both can be Word or PDF, and the blanks and questions are kept with the lesson.',
    ],
  },
```

- [ ] **Step 5: Full checks.** Side by side: `npm run typecheck`, `npm test`, `npx electron-vite build`. Then, each with its own `--output` folder and `--reporter=line`: side by side `lessons`, `verse-audio`, and `handouts study-order dictionary notes copy-paste commentary empty-screen find-verse-times videos`; afterwards `popouts` alone. Everything passes.
- [ ] **Step 6:** Commit: `docs(handouts): help, README and release notes`.
- [ ] **Step 7:** Start the app for the user on a test profile and let them try it before any installer is built or anything is pushed.
