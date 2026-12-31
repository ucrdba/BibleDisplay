import { BrowserWindow } from 'electron'
import type { LessonExportResult } from '../shared/lessonExport'
import { saveFile, type SaveFileDeps } from './lessonExport/exportLesson'

const FOOTER =
  '<div style="width:100%;font:8pt Segoe UI,Arial,sans-serif;color:#444;text-align:center">' +
  '<span class="pageNumber"></span> of <span class="totalPages"></span></div>'

/** Lays a page out as Letter paper, numbered, with its headings as bookmarks. No script in it runs. */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    return await win.webContents.printToPDF({
      pageSize: 'Letter',
      margins: { top: 0.75, bottom: 0.75, left: 0.8, right: 0.8 },
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: FOOTER,
      generateTaggedPDF: true,
      generateDocumentOutline: true,
    })
  } finally {
    win.destroy()
  }
}

/** Asks where to save Help, writes it there and opens it. */
export async function saveHelpPdf(
  html: unknown,
  version: string,
  deps: SaveFileDeps,
  toPdf: (html: string) => Promise<Buffer> = htmlToPdf,
): Promise<LessonExportResult> {
  if (typeof html !== 'string' || html === '') return { kind: 'error', message: 'There is nothing to save.' }
  const result = await saveFile(`Bible Display Help ${version}`, { format: 'pdf', open: true }, () => toPdf(html), deps)
  if (result.kind === 'error' && /^(EPERM|EBUSY|EACCES)\b/.test(result.message))
    return {
      kind: 'error',
      message: 'Windows would not let the file be written there. If the old PDF is open, close it and try again, or save under another name.',
    }
  return result
}
