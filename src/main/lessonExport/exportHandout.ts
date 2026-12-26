import type { HandoutRequest, LessonExportResult } from '../../shared/lessonExport'
import { safeFileName } from '../lessonFiles'
import { saveDocument, type LessonExportDeps } from './exportLesson'
import { buildHandoutDoc } from './handoutDoc'

/** Asks where to save the students' page or the answer sheet, writes it (whole or not at all), then opens it if asked. */
export const exportHandout = (request: HandoutRequest, deps: LessonExportDeps): Promise<LessonExportResult> =>
  saveDocument(
    `${safeFileName(request.lesson.title)} - ${request.sheet === 'answers' ? 'answers' : 'handout'}`,
    request,
    () => buildHandoutDoc(request.lesson, request.sheet, deps.sources),
    deps,
  )
