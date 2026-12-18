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

  it('has one image for each picture', async () => {
    const pdf = await lessonPdf(DOC, false)
    expect(pdf.toString('latin1').match(/\/Subtype \/Image/g)).toHaveLength(1)
  })
})
