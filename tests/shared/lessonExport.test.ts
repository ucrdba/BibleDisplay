import { describe, expect, it } from 'vitest'
import { cropRect, DEFAULT_LESSON_EXPORT_PREFS, normalizeLessonExportRequest } from '../../src/shared/lessonExport'

const LESSON = { title: 'Ruth', opening: 'Hi', steps: [{ kind: 'passage', text: 'ruth 1:16', note: 'Read slowly' }] }

describe('normalizeLessonExportRequest', () => {
  it('keeps a good request', () => {
    expect(normalizeLessonExportRequest({ lesson: LESSON, format: 'pdf', includeNotes: false, open: false })).toEqual({
      lesson: LESSON,
      format: 'pdf',
      includeNotes: false,
      open: false,
    })
  })

  it('uses the defaults for missing or odd choices', () => {
    const r = normalizeLessonExportRequest({ lesson: LESSON, format: 'exe', includeNotes: 'yes' })
    expect(r).toMatchObject({ format: 'docx', includeNotes: true, open: true })
    expect(DEFAULT_LESSON_EXPORT_PREFS).toEqual({ format: 'docx', includeNotes: true, open: true })
  })

  it('refuses anything that is not a lesson with steps', () => {
    expect(normalizeLessonExportRequest(null)).toBeNull()
    expect(normalizeLessonExportRequest({ format: 'pdf' })).toBeNull()
    expect(normalizeLessonExportRequest({ lesson: { ...LESSON, steps: [] } })).toBeNull()
  })

  it('drops anything extra, such as a path', () => {
    const r = normalizeLessonExportRequest({ lesson: LESSON, format: 'pdf', path: 'C:\\Windows\\x.exe' })
    expect(Object.keys(r!).sort()).toEqual(['format', 'includeNotes', 'lesson', 'open'])
  })
})

describe('cropRect', () => {
  it('is the whole picture when there is no view', () => {
    expect(cropRect(null, 1000, 800)).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })

  it('turns a view (fractions of the map) into whole pixels', () => {
    expect(cropRect({ cx: 0.5, cy: 0.25, w: 0.5, h: 0.25 }, 1000, 800)).toEqual({ x: 250, y: 100, width: 500, height: 200 })
  })

  it('keeps the rectangle inside the picture', () => {
    expect(cropRect({ cx: 0.95, cy: 0.02, w: 0.2, h: 0.1 }, 1000, 800)).toEqual({ x: 800, y: 0, width: 200, height: 80 })
    expect(cropRect({ cx: 0.5, cy: 0.5, w: 2, h: 2 }, 1000, 800)).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
  })
})
