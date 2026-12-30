import { blanksIn, forStudents, lessonHandout, wordList, type HandoutQuestion, type StepHandout } from '../../shared/handout'
import type { HandoutSheet } from '../../shared/lessonExport'
import type { Lesson } from '../../shared/lesson'
import { findMap, stepLabel } from '../../shared/lessonCheck'
import { parseReferences } from '../../shared/parser'
import { slideBlocks, slideTitle } from './lessonDoc'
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
    if (step.kind === 'slide' && !choices.slides && !step.handout?.questions.length) continue
    blocks.push({ kind: 'heading', level: 1, text: step.kind === 'slide' ? slideTitle(step) : stepLabel(step, src.index, src.maps) })
    if (step.kind === 'slide') {
      if (choices.slides) blocks.push(...slideBlocks(step, src, true))
    } else if (step.kind === 'map') {
      const map = findMap(step.name, src.maps)
      const picture = map && choices.maps ? src.picture(map, step.view) : null
      if (map && picture) blocks.push({ kind: 'picture', picture, small: true }, { kind: 'credit', text: map.credit })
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
