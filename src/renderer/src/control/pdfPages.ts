import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { PICTURE_SIDE } from '../../../shared/slides'
import { packCanvas } from './slidePictures'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Where the build puts the reader's decoders for JPEG 2000 and JBIG2 pictures (see electron.vite.config.ts). */
const DECODERS = new URL('assets/pdf/', document.baseURI).href

/** The reader's own fonts and character tables come from the program's folder, never the internet. */
class PdfFiles {
  async fetch({ filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const data = await window.bible.control.getPdfFile(filename)
    if (!data) throw new Error(`Not found: ${filename}`)
    return data
  }
}

/** Something to tell the user. (Known by its name: this file is loaded only when a PDF is opened.) */
export class PdfProblem extends Error {
  override name = 'PdfProblem'
}

export interface PdfPages {
  count: number
  /** Page n, from 1, as a picture for the store. */
  page(n: number): Promise<Uint8Array>
  close(): void
}

/** Opens a PDF. Throws a PdfProblem whose message can be shown. */
export async function openPdf(data: Uint8Array): Promise<PdfPages> {
  const task = pdfjs.getDocument({ data, BinaryDataFactory: PdfFiles, useWorkerFetch: false, useWasm: false, wasmUrl: DECODERS, enableXfa: false })
  let doc: pdfjs.PDFDocumentProxy
  try {
    doc = await task.promise
  } catch (e) {
    void task.destroy()
    throw new PdfProblem(
      (e as Error).name === 'PasswordException' ? 'This PDF has a password. Save a copy without one, then try again.' : 'This file could not be read as a PDF.',
    )
  }
  return {
    count: doc.numPages,
    page: async n => {
      const page = await doc.getPage(n)
      const usual = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: PICTURE_SIDE / Math.max(usual.width, usual.height) })
      const canvas = new OffscreenCanvas(Math.round(viewport.width), Math.round(viewport.height))
      await page.render({ canvas: null, canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D, viewport }).promise
      page.cleanup()
      return packCanvas(canvas)
    },
    close: () => void task.destroy(),
  }
}
