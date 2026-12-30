import type { Lesson, LessonStep } from './lesson'
import type { MapEntry } from './maps'
import { parseReferences } from './parser'
import { slideLabel } from './slides'
import type { BibleIndex } from './types'

/** Any dash (hyphen, en dash, em dash and the like) as a plain hyphen, without spaces around it. */
const squash = (s: string) =>
  s.trim().replace(/\s+/g, ' ').replace(/ ?[\u002d\u2010-\u2015\u2212] ?/g, '-').toLowerCase()

/** The catalog map with this title, ignoring capitals, repeated spaces and which kind of dash is used. */
export function findMap(name: string, catalog: MapEntry[]): MapEntry | null {
  const key = squash(name)
  return catalog.find(m => squash(m.title) === key) ?? null
}

/** Why a step cannot be shown, or null. Passages get the verse box's own messages. */
export function stepProblem(step: LessonStep, index: BibleIndex, catalog: MapEntry[]): string | null {
  if (step.kind === 'slide') return null
  if (step.kind === 'map') return findMap(step.name, catalog) ? null : `Map not found: "${step.name}"`
  const result = parseReferences(step.text, index)
  return result.errors.map(e => e.message).join('; ') || null
}

/** How the Lesson tab names a step. */
export function stepLabel(step: LessonStep, index: BibleIndex | null, catalog: MapEntry[]): string {
  if (step.kind === 'slide') return slideLabel(step)
  if (step.kind === 'map') return findMap(step.name, catalog)?.title ?? step.name
  if (!index) return step.text
  const result = parseReferences(step.text, index)
  return result.errors.length === 0 && result.groups.length > 0 ? result.groups.map(g => g.label).join(', ') : step.text
}

/** The lesson with each found map under its catalog title, as Save writes it. */
export function withCatalogTitles(lesson: Lesson, catalog: MapEntry[]): Lesson {
  return {
    ...lesson,
    steps: lesson.steps.map(s => (s.kind === 'map' ? { ...s, name: findMap(s.name, catalog)?.title ?? s.name } : s)),
  }
}
