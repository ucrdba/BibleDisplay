import type { LessonExportResult } from '../../shared/lessonExport'
import { planSections, type PlanPrintRequest } from '../../shared/readingPlan'
import { saveFile, type SaveFileDeps } from '../lessonExport/exportLesson'
import { safeFileName } from '../lessonFiles'
import { planDocx } from './planDocx'
import { planPdf } from './planPdf'

/** Asks where to save the plan to print, writes it (whole or not at all), then opens it if asked. */
export const exportPlan = (request: PlanPrintRequest, deps: SaveFileDeps): Promise<LessonExportResult> =>
  saveFile(
    safeFileName(request.title),
    request,
    () => {
      const sections = planSections(request.plan, request.numbers)
      return request.format === 'pdf' ? planPdf(request.title, sections) : planDocx(request.title, sections)
    },
    deps,
  )
