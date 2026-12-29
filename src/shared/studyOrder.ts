import type { PopoutPanel } from './popouts'

/** The Study column's sections in their usual order. */
export const STUDY_SECTIONS = ['display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'topics'] as const satisfies readonly PopoutPanel[]
export type StudySection = (typeof STUDY_SECTIONS)[number]

/** Reads a saved order. Sections it does not have (new in this version) go at the bottom. */
export function normalizeStudyOrder(raw: unknown): StudySection[] {
  const saved = (Array.isArray(raw) ? raw : []).filter((x): x is StudySection => (STUDY_SECTIONS as readonly unknown[]).includes(x))
  return [...new Set([...saved, ...STUDY_SECTIONS])]
}

/** Puts a section just before or after another. */
export function moveSection(order: StudySection[], moving: StudySection, target: StudySection, side: 'before' | 'after'): StudySection[] {
  if (moving === target) return order
  const out = order.filter(p => p !== moving)
  out.splice(out.indexOf(target) + (side === 'after' ? 1 : 0), 0, moving)
  return out
}

/** Moves a section past the next one that is in the column (`shown`, in order); null at the end. */
export function stepSection(order: StudySection[], shown: StudySection[], moving: StudySection, dir: 1 | -1): StudySection[] | null {
  const next = shown[shown.indexOf(moving) + dir]
  return next ? moveSection(order, moving, next, dir === 1 ? 'after' : 'before') : null
}
