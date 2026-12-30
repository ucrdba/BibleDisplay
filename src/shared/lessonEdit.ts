import { IMPORT_LIMIT } from './importList'
import { UNTITLED, type Lesson, type LessonStep } from './lesson'

export const emptyLesson = (): Lesson => ({ title: UNTITLED, opening: '', steps: [] })

/** Adds a step after the current one, or at the end; `at` is where it went, -1 when the lesson is full. */
export function addStep(lesson: Lesson, step: LessonStep, current: number | null): { lesson: Lesson; at: number } {
  if (lesson.steps.length >= IMPORT_LIMIT) return { lesson, at: -1 }
  const at = current === null ? lesson.steps.length : Math.min(current + 1, lesson.steps.length)
  const steps = [...lesson.steps.slice(0, at), step, ...lesson.steps.slice(at)]
  return { lesson: { ...lesson, steps }, at }
}

/** Adds several steps, in order; none when they do not all fit. `at` is where the first went, -1 for none. */
export function addSteps(lesson: Lesson, added: LessonStep[], current: number | null): { lesson: Lesson; at: number } {
  if (added.length === 0 || lesson.steps.length + added.length > IMPORT_LIMIT) return { lesson, at: -1 }
  const at = current === null ? lesson.steps.length : Math.min(current + 1, lesson.steps.length)
  return { lesson: { ...lesson, steps: [...lesson.steps.slice(0, at), ...added, ...lesson.steps.slice(at)] }, at }
}

export function removeSteps(lesson: Lesson, indices: number[], current: number | null): { lesson: Lesson; current: number | null } {
  const gone = new Set(indices)
  const steps = lesson.steps.filter((_, i) => !gone.has(i))
  if (current === null || gone.has(current)) return { lesson: { ...lesson, steps }, current: null }
  const before = indices.filter(i => i < current).length
  return { lesson: { ...lesson, steps }, current: current - before }
}

export function moveStep(lesson: Lesson, from: number, to: number, current: number | null): { lesson: Lesson; current: number | null } {
  const n = lesson.steps.length
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return { lesson, current }
  const steps = [...lesson.steps]
  const [moved] = steps.splice(from, 1)
  steps.splice(to, 0, moved)
  let next = current
  if (current === from) next = to
  else if (current !== null && from < current && to >= current) next = current - 1
  else if (current !== null && from > current && to <= current) next = current + 1
  return { lesson: { ...lesson, steps }, current: next }
}

/** Sets a step's note, or the opening note with null. An empty note removes it. */
export function setNote(lesson: Lesson, index: number | null, note: string): Lesson {
  const text = note.trim()
  if (index === null) return { ...lesson, opening: text }
  return { ...lesson, steps: lesson.steps.map((s, i) => (i === index ? { ...s, note: text } : s)) }
}
