import type { PopoutPanel } from './popouts'

/** The Find column's sections in their usual order. */
export const FIND_SECTIONS = ['browse', 'search', 'lists'] as const satisfies readonly PopoutPanel[]
export type FindSection = (typeof FIND_SECTIONS)[number]

/** The Study column's sections in their usual order. */
export const STUDY_SECTIONS = ['display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'topics'] as const satisfies readonly PopoutPanel[]
export type StudySection = (typeof STUDY_SECTIONS)[number]

/** Reads a saved order. Sections it does not have (new in this version) go at the bottom. */
function normalizeOrder<T extends PopoutPanel>(raw: unknown, usual: readonly T[]): T[] {
  const saved = (Array.isArray(raw) ? raw : []).filter((x): x is T => (usual as readonly unknown[]).includes(x))
  return [...new Set([...saved, ...usual])]
}
export const normalizeFindOrder = (raw: unknown): FindSection[] => normalizeOrder(raw, FIND_SECTIONS)
export const normalizeStudyOrder = (raw: unknown): StudySection[] => normalizeOrder(raw, STUDY_SECTIONS)

/** Puts a section just before or after another. */
export function moveSection<T extends PopoutPanel>(order: T[], moving: T, target: T, side: 'before' | 'after'): T[] {
  if (moving === target) return order
  const out = order.filter(p => p !== moving)
  out.splice(out.indexOf(target) + (side === 'after' ? 1 : 0), 0, moving)
  return out
}

/** Moves a section past the next one that is in the column (`shown`, in order); null at the end. */
export function stepSection<T extends PopoutPanel>(order: T[], shown: T[], moving: T, dir: 1 | -1): T[] | null {
  const next = shown[shown.indexOf(moving) + dir]
  return next ? moveSection(order, moving, next, dir === 1 ? 'after' : 'before') : null
}
