import { createWriteStream } from 'node:fs'
import { finished } from 'node:stream/promises'
import { once } from 'node:events'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { createIndex } from '../../shared/bibleIndex'
import { bookById } from '../../shared/books'
import { layoutPages, type LayoutSection } from '../../shared/exportLayout'
import { countVerses, suggestedFileName, type ExportProgress, type ExportRequest } from '../../shared/exportSelection'
import { BibleDb } from '../bibleDb'
import { PdfWriter } from './pdfWriter'
import { sectionText } from './textWriter'

export interface RunExportOptions {
  dbPath: string
  request: ExportRequest
  outPath: string
  onProgress(progress: ExportProgress): void
  isCanceled(): boolean
}

/** Reads one book or passage at a time, so the whole Bible is never in memory at once. */
export function* readSections(bible: BibleDb, request: ExportRequest): Generator<LayoutSection> {
  const { selection } = request
  if (selection.kind === 'passages') {
    for (const p of selection.passages) {
      yield { kind: 'passage', title: p.label, bookId: p.bookId, verses: bible.getVerses(p) }
    }
    return
  }
  for (const bookId of selection.bookIds) {
    const { name, chapters } = bookById(bookId)
    const verses = bible.getVerses({ bookId, startChapter: 1, startVerse: 1, endChapter: chapters, endVerse: 999 })
    yield { kind: 'book', title: name, bookId, verses }
  }
}

/** Writes the export to outPath. Resolves false when canceled; the caller deletes the unfinished file. */
export async function runExport({ dbPath, request, outPath, onProgress, isCanceled }: RunExportOptions): Promise<boolean> {
  const bible = BibleDb.open(dbPath)
  const out = createWriteStream(outPath, { flags: 'wx' })
  const closed = finished(out)
  closed.catch(() => {}) // reported by the awaits below
  let pdf: PdfWriter | null = null
  try {
    await once(out, 'open')
    const total = countVerses(request.selection, createIndex(bible.verseCounts()))
    // Lets cancel messages in, and waits for the disk when it falls behind.
    const pause = async () => {
      if (out.errored) throw out.errored
      await (out.writableNeedDrain ? Promise.race([once(out, 'drain'), closed]) : nextTurn())
    }
    const sections = readSections(bible, request)
    if (request.format === 'text') {
      let done = 0
      for (const section of sections) {
        if (isCanceled()) return false
        out.write((done > 0 ? '\r\n' : '') + sectionText(section))
        done += section.verses.length
        onProgress({ done, total })
        await pause()
      }
      out.end()
    } else {
      pdf = new PdfWriter(suggestedFileName(request).replace(/\.pdf$/, ''), request.size)
      pdf.doc.pipe(out)
      for (const page of layoutPages(sections, request.size, request.strongs, pdf.measure)) {
        if (isCanceled()) return false
        pdf.addPage(page)
        onProgress({ done: page.versesDone, total })
        await pause()
      }
      pdf.end()
    }
    await closed
    return true
  } finally {
    bible.close()
    if (!out.closed) {
      pdf?.doc.unpipe(out)
      // Writes still waiting fail when the file is closed; that is expected here, so only "close" matters.
      out.on('error', () => {})
      out.destroy()
      await new Promise<void>(resolve => out.once('close', () => resolve()))
    }
  }
}
