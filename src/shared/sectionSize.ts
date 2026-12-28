import { POPOUT_PANELS, type PopoutPanel } from './popouts'

/** The sections whose text can be made larger. Display is a picture of the class's screen, so it is not one. */
export type SizedSection = Exclude<PopoutPanel, 'display'>
export const isSizedSection = (p: PopoutPanel): p is SizedSection => p !== 'display'

/** Each section's size in percent; one that is not here has the usual size. */
export type SectionSizes = Partial<Record<SizedSection, number>>

export const USUAL_SIZE = 100
export const SECTION_SIZE_MIN = 80
export const SECTION_SIZE_MAX = 200
const STEP = 10

const clamp = (n: number) => Math.min(SECTION_SIZE_MAX, Math.max(SECTION_SIZE_MIN, Math.round(n / STEP) * STEP))

export const stepSectionSize = (size: number, dir: 1 | -1) => clamp(size + dir * STEP)

export function normalizeSectionSizes(raw: unknown): SectionSizes {
  const saved = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const sizes: SectionSizes = {}
  for (const p of POPOUT_PANELS) {
    const size = saved[p]
    if (isSizedSection(p) && typeof size === 'number' && Number.isFinite(size) && clamp(size) !== USUAL_SIZE) sizes[p] = clamp(size)
  }
  return sizes
}
