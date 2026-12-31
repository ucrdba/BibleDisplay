import { describe, expect, it } from 'vitest'
import type { LessonDoc } from '../../src/main/lessonExport/lessonDoc'
import { lessonPdf } from '../../src/main/lessonExport/lessonPdf'
import { pdfText } from '../helpers/pdfText'

const TINY_JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
)

const DOC: LessonDoc = {
  title: 'Shepherds',
  blocks: [
    { kind: 'note', text: 'Pray first.' },
    { kind: 'heading', level: 1, text: 'Psalms 23:1-2' },
    { kind: 'verses', verses: [{ number: '1', text: 'The LORD is my shepherd; I shall not want.' }] },
    { kind: 'heading', level: 1, text: 'Palestine in the time of Christ' },
    { kind: 'picture', picture: { jpeg: TINY_JPEG, width: 1, height: 1 } },
    { kind: 'credit', text: 'Map: G. A. Smith' },
    { kind: 'heading', level: 1, text: 'jn 99:1' },
    { kind: 'missing' },
  ],
}

describe('lessonPdf', () => {
  it('writes a PDF with the title, headings, verses, notes, credit and not found', async () => {
    const pdf = await lessonPdf(DOC, false)
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    const text = pdfText(pdf).join('|')
    for (const s of ['Shepherds', 'Pray first.', 'Psalms 23:1-2', 'The LORD is my shepherd; I shall not want.', 'Map: G. A. Smith', '(not found)']) {
      expect(text).toContain(s)
    }
  })

  // Letter pages hold about 50 of these lines, so the heading comes at every height of a page.
  it.each([[1600, 900], [3000, 2250], [900, 3000]])('keeps a heading on the page of its picture (%i by %i)', async (width, height) => {
    for (let lines = 0; lines <= 50; lines += 2) {
      const verses = Array.from({ length: lines }, (_, i) => ({ number: String(i + 1), text: 'Filler.' }))
      const pdf = await lessonPdf(
        {
          title: 'Shepherds',
          blocks: [
            ...(lines > 0 ? [{ kind: 'verses' as const, verses }] : []),
            { kind: 'heading', level: 1, text: 'Over the picture' },
            { kind: 'picture', picture: { jpeg: TINY_JPEG, width, height } },
            { kind: 'credit', text: 'Map: G. A. Smith' },
          ],
        },
        false,
      )
      const pages = pdf.toString('latin1').split('endstream').map(p => ({ text: pdfText(Buffer.from(p, 'latin1')).join('|'), picture: / Do\b/.test(p) }))
      expect(pages.filter(p => p.picture).map(p => [p.text.includes('Over the picture'), p.text.includes('Map: G. A. Smith')]), `${lines} lines`).toEqual([[true, true]])
      // The title is not left alone either.
      if (lines === 0) expect(pages.find(p => p.picture)!.text).toContain('Shepherds')
    }
  })

  it('has one image for each picture', async () => {
    const pdf = await lessonPdf(DOC, false)
    expect(pdf.toString('latin1').match(/\/Subtype \/Image/g)).toHaveLength(1)
  })
})
