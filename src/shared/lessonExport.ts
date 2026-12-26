import { normalizeKeptLesson, type Lesson } from './lesson'
import type { MapView } from './maps'

export type LessonExportFormat = 'docx' | 'pdf'

/** The Export lesson dialog's choices. */
export interface LessonExportPrefs {
  format: LessonExportFormat
  includeNotes: boolean
  /** Open the file in Word or the PDF reader once it is saved. */
  open: boolean
}

export const DEFAULT_LESSON_EXPORT_PREFS: LessonExportPrefs = { format: 'docx', includeNotes: true, open: true }

export interface LessonExportRequest extends LessonExportPrefs {
  lesson: Lesson
}

/** The students' page, or the teacher's sheet with the answers. */
export type HandoutSheet = 'students' | 'answers'

export interface HandoutRequest {
  lesson: Lesson
  sheet: HandoutSheet
  format: LessonExportFormat
  open: boolean
}

/** openError: why Windows could not open the saved file; null when it opened or was not asked to. */
export type LessonExportResult =
  | { kind: 'saved'; fileName: string; openError: string | null }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** Checks a request sent by the window; null when it is not a lesson with at least one step. */
export function normalizeLessonExportRequest(raw: unknown): LessonExportRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const kept = normalizeKeptLesson({ lesson: r.lesson })
  if (!kept || kept.lesson.steps.length === 0) return null
  return {
    lesson: kept.lesson,
    format: r.format === 'pdf' ? 'pdf' : 'docx',
    includeNotes: r.includeNotes !== false,
    open: r.open !== false,
  }
}

/** Checks a handout request sent by the window; null when it is not a lesson with at least one step. */
export function normalizeHandoutRequest(raw: unknown): HandoutRequest | null {
  const r = normalizeLessonExportRequest(raw)
  if (!r) return null
  return { lesson: r.lesson, sheet: (raw as Record<string, unknown>).sheet === 'answers' ? 'answers' : 'students', format: r.format, open: r.open }
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

/** Exported map pictures are shrunk to this width at most. */
export const MAX_PICTURE_WIDTH = 1600

/** The part of a width × height picture that a saved map view shows, in whole pixels, kept inside the picture. */
export function cropRect(view: MapView | null, width: number, height: number): PixelRect {
  if (!view) return { x: 0, y: 0, width, height }
  const w = Math.max(1, Math.min(width, Math.round(view.w * width)))
  const h = Math.max(1, Math.min(height, Math.round(view.h * height)))
  const x = Math.min(Math.max(0, Math.round((view.cx - view.w / 2) * width)), width - w)
  const y = Math.min(Math.max(0, Math.round((view.cy - view.h / 2) * height)), height - h)
  return { x, y, width: w, height: h }
}
