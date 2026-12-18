import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import { NOT_FOUND, type LessonDoc } from './lessonDoc'

const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin
const TEXT_HEIGHT = PAGE.height - 2 * PAGE.margin
const BOTTOM = PAGE.height - PAGE.margin

/** The lesson as a PDF on Letter pages, in the Times fonts every PDF reader has. */
export async function lessonPdf(doc: LessonDoc, compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: PAGE.margin, compress, info: { Title: doc.title } })
  const done = buffer(pdf)
  const para = (font: string, size: number, text: string, color = 'black') =>
    pdf.font(font).fontSize(size).fillColor(color).text(text, { width: TEXT_WIDTH })

  para('Times-Bold', 20, doc.title)
  for (const b of doc.blocks) {
    if (b.kind === 'credit' && !b.text.trim()) continue
    pdf.moveDown(0.5)
    switch (b.kind) {
      case 'heading':
        para('Times-Bold', b.level === 1 ? 14 : 12, b.text)
        break
      case 'verses':
        for (const v of b.verses) {
          pdf.font('Times-Bold').fontSize(8).fillColor('black').text(`${v.number} `, { width: TEXT_WIDTH, continued: true })
          pdf.font('Times-Roman').fontSize(11).text(v.text)
        }
        break
      case 'picture': {
        const { width, height } = b.picture
        const scale = Math.min(TEXT_WIDTH / width, TEXT_HEIGHT / height)
        const w = width * scale
        const h = height * scale
        if (pdf.y + h > BOTTOM) pdf.addPage()
        pdf.image(b.picture.jpeg, PAGE.margin, pdf.y, { width: w, height: h })
        pdf.y += h
        break
      }
      case 'credit':
        para('Times-Italic', 8, b.text)
        break
      case 'note':
        para('Times-Italic', 11, b.text, '#444444')
        break
      case 'missing':
        para('Times-Italic', 11, NOT_FOUND)
        break
    }
  }
  pdf.end()
  return done
}
