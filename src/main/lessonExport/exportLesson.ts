import { rename, rm, writeFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import type { LessonExportFormat, LessonExportRequest, LessonExportResult } from '../../shared/lessonExport'
import { safeFileName } from '../lessonFiles'
import { buildLessonDoc, type LessonDoc, type LessonDocSources } from './lessonDoc'
import { lessonDocx } from './lessonDocx'
import { lessonPdf } from './lessonPdf'

export interface SaveFileDeps {
  /** The save dialog: the chosen path, or null when cancelled. */
  askPath(suggestedName: string, format: LessonExportFormat): Promise<string | null>
  /** Opens a file in its usual program: '' when it opened, otherwise why not (as shell.openPath answers). */
  openPath(path: string): Promise<string>
}

export interface LessonExportDeps extends SaveFileDeps {
  sources: LessonDocSources
}

/** Asks where to save, writes the lesson there (whole or not at all), then opens it if asked. */
export const exportLesson = (request: LessonExportRequest, deps: LessonExportDeps): Promise<LessonExportResult> =>
  saveDocument(safeFileName(request.lesson.title), request, () => buildLessonDoc(request.lesson, request.includeNotes, deps.sources), deps)

export const saveDocument = (name: string, request: SaveFileRequest, build: () => LessonDoc, deps: SaveFileDeps): Promise<LessonExportResult> =>
  saveFile(name, request, async () => (request.format === 'pdf' ? lessonPdf(build()) : lessonDocx(build())), deps)

interface SaveFileRequest {
  format: LessonExportFormat
  open: boolean
}

export async function saveFile(
  name: string,
  request: SaveFileRequest,
  write: () => Promise<Buffer>,
  deps: SaveFileDeps,
): Promise<LessonExportResult> {
  const outPath = await deps.askPath(`${name}.${request.format}`, request.format)
  if (!outPath) return { kind: 'canceled' }
  const part = `${outPath}.part`
  try {
    await writeFile(part, await write())
    await rename(part, outPath)
  } catch (e) {
    await rm(part, { force: true })
    return { kind: 'error', message: (e as Error).message }
  }
  let openError: string | null = null
  if (request.open) {
    // Only a file of the kind we wrote is opened: a name like x.bat would run a program.
    if (extname(outPath).toLowerCase() === '.' + request.format) openError = (await deps.openPath(outPath)) || null
    else openError = `the file name does not end in .${request.format}`
  }
  return { kind: 'saved', fileName: basename(outPath), openError }
}
