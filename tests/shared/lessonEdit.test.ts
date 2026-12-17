import { describe, expect, it } from 'vitest'
import { IMPORT_LIMIT } from '../../src/shared/importList'
import type { Lesson, LessonStep } from '../../src/shared/lesson'
import { addStep, emptyLesson, moveStep, nextStep, removeSteps, setNote } from '../../src/shared/lessonEdit'

const p = (text: string): LessonStep => ({ kind: 'passage', text, note: '' })
const lessonOf = (...texts: string[]): Lesson => ({ title: 'T', opening: '', steps: texts.map(p) })
const texts = (l: Lesson) => l.steps.map(s => (s.kind === 'passage' ? s.text : s.name))

describe('emptyLesson', () => {
  it('is an untitled lesson with no steps', () => {
    expect(emptyLesson()).toEqual({ title: 'Untitled lesson', opening: '', steps: [] })
  })
})

describe('addStep', () => {
  it('adds after the current step', () => {
    const r = addStep(lessonOf('a', 'b', 'c'), p('new'), 0)
    expect(texts(r.lesson)).toEqual(['a', 'new', 'b', 'c'])
    expect(r.at).toBe(1)
  })

  it('adds at the end with no current step', () => {
    const r = addStep(lessonOf('a', 'b'), p('new'), null)
    expect(texts(r.lesson)).toEqual(['a', 'b', 'new'])
    expect(r.at).toBe(2)
  })

  it('adds nothing to a full lesson', () => {
    const full = lessonOf(...Array.from({ length: IMPORT_LIMIT }, (_, i) => `s${i}`))
    const r = addStep(full, p('new'), null)
    expect(r.at).toBe(-1)
    expect(r.lesson).toBe(full)
  })
})

describe('removeSteps', () => {
  it('keeps the current step, counting what was removed before it', () => {
    const r = removeSteps(lessonOf('a', 'b', 'c', 'd'), [0, 3], 2)
    expect(texts(r.lesson)).toEqual(['b', 'c'])
    expect(r.current).toBe(1)
  })

  it('has no current step when it was removed', () => {
    expect(removeSteps(lessonOf('a', 'b'), [1], 1).current).toBeNull()
  })
})

describe('moveStep', () => {
  it('moves a step, and the current step moves with it', () => {
    const r = moveStep(lessonOf('a', 'b', 'c', 'd'), 0, 2, 0)
    expect(texts(r.lesson)).toEqual(['b', 'c', 'a', 'd'])
    expect(r.current).toBe(2)
  })

  it('shifts the current step when another step passes it', () => {
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 0, 2, 1).current).toBe(0)
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 3, 0, 1).current).toBe(2)
    expect(moveStep(lessonOf('a', 'b', 'c', 'd'), 3, 2, 0).current).toBe(0)
  })

  it('ignores a move out of range', () => {
    const l = lessonOf('a', 'b')
    expect(moveStep(l, 0, 5, null).lesson).toBe(l)
  })
})

describe('setNote', () => {
  it('sets a step note, trimmed, and an empty note removes it', () => {
    const l = setNote(lessonOf('a', 'b'), 1, '  Ask a question.  ')
    expect(l.steps[1].note).toBe('Ask a question.')
    expect(setNote(l, 1, '   ').steps[1].note).toBe('')
  })

  it('sets the opening note with null', () => {
    expect(setNote(lessonOf('a'), null, 'Bring maps').opening).toBe('Bring maps')
  })
})

describe('nextStep', () => {
  it('goes to step 1 first, then on, and stops at the ends', () => {
    expect(nextStep(3, null, 1)).toBe(0)
    expect(nextStep(3, null, -1)).toBeNull()
    expect(nextStep(3, 0, 1)).toBe(1)
    expect(nextStep(3, 2, 1)).toBeNull()
    expect(nextStep(3, 0, -1)).toBeNull()
    expect(nextStep(3, 2, -1)).toBe(1)
    expect(nextStep(0, null, 1)).toBeNull()
  })
})
