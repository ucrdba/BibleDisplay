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
  /** The lesson's slides. */
  slides: boolean
  questions: HandoutQuestion[]
}

export const NO_STEP_HANDOUT: StepHandout = { blanks: [], whole: false, questions: [] }
export const DEFAULT_LESSON_HANDOUT: LessonHandout = { wordList: true, nameDate: true, maps: true, slides: false, questions: [] }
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
export function worth(text: string, w: VerseWord): number {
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
const isDefault = (h: LessonHandout) => h.wordList && h.nameDate && h.maps && !h.slides && h.questions.length === 0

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
  const h = { wordList: r.wordList !== false, nameDate: r.nameDate !== false, maps: r.maps !== false, slides: r.slides === true, questions: normalizeQuestions(r.questions) }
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
  h ? [`${LINE} options words=${onOff(h.wordList)} name=${onOff(h.nameDate)} maps=${onOff(h.maps)}${h.slides ? ' slides=on' : ''}`, ...questionLines(h.questions)] : []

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
    const { words, name, maps, slides } = this.options
    return normalizeLessonHandout({ wordList: words, nameDate: name, maps, slides, questions: this.questions })
  }
}
