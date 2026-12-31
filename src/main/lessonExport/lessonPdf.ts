import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import { BLANK, hasBlanks, LARGE_PICTURE, NAME_LINE, NOT_FOUND, SMALL_PICTURE, WORD_GAP, type LessonDoc, type MapPicture } from './lessonDoc'

const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin
const TEXT_HEIGHT = PAGE.height - 2 * PAGE.margin
const BOTTOM = PAGE.height - PAGE.margin
/** Between the lines to write an answer on. */
const WRITING_PITCH = 24

/** The lesson as a PDF on Letter pages, in the Times fonts every PDF reader has. */
export async function lessonPdf(doc: LessonDoc, compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: PAGE.margin, compress, info: { Title: doc.title } })
  const done = buffer(pdf)
  const para = (font: string, size: number, text: string, color = 'black') =>
    pdf.font(font).fontSize(size).fillColor(color).text(text, { width: TEXT_WIDTH })

  /** Starts a new page when this much does not fit on this one. */
  const keep = (height: number) => {
    if (pdf.y + height > BOTTOM) pdf.addPage()
  }

  const pictureScale = ({ picture, small }: { picture: MapPicture; small?: true }) =>
    Math.min(TEXT_WIDTH / picture.width, (TEXT_HEIGHT * (small ? SMALL_PICTURE : LARGE_PICTURE)) / picture.height)

  para('Times-Bold', 20, doc.title)
  for (const [i, b] of doc.blocks.entries()) {
    if (b.kind === 'credit' && !b.text.trim()) continue
    pdf.moveDown(0.5)
    switch (b.kind) {
      case 'heading': {
        // With at least the first lines of what it is over, or its picture with the credit (and a small one's first question).
        const next = doc.blocks[i + 1]
        keep(next?.kind === 'picture' ? (next.small ? 110 : 50) + next.picture.height * pictureScale(next) : b.level === 1 ? 70 : 50)
        para('Times-Bold', b.level === 1 ? 14 : 12, b.text)
        break
      }
      case 'verses':
        for (const v of b.verses) {
          pdf.font('Times-Bold').fontSize(8).fillColor('black').text(`${v.number} `, { width: TEXT_WIDTH, continued: true })
          pdf.font('Times-Roman').fontSize(11).text(v.text)
        }
        break
      case 'picture': {
        const { width, height } = b.picture
        const scale = pictureScale(b)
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
      case 'points':
        for (const p of b.points) {
          if (!b.bullets) para('Times-Roman', 12, p)
          else {
            keep(16)
            pdf.font('Times-Roman').fontSize(12).fillColor('black').text('•', PAGE.margin, pdf.y, { width: 12 })
            pdf.moveUp().text(p, PAGE.margin + 14, pdf.y, { width: TEXT_WIDTH - 14 })
            pdf.x = PAGE.margin
          }
        }
        break
      case 'missing':
        para('Times-Italic', 11, NOT_FOUND)
        break
      case 'subtitle':
        para('Times-Italic', 14, b.text)
        break
      case 'nameDate':
        para('Times-Roman', 12, NAME_LINE)
        break
      case 'words':
        pdf.font('Times-Bold').fontSize(12).fillColor('black').text(`${b.heading}: `, { width: TEXT_WIDTH, continued: true })
        pdf.font('Times-Roman').text(b.words.join(WORD_GAP), { lineGap: 4 })
        break
      case 'gapped':
        for (const v of b.verses) {
          // Room to write in the blanks.
          const lineGap = hasBlanks(v.parts) ? 9 : 2
          pdf.font('Times-Bold').fontSize(8).fillColor('black').text(`${v.number} `, { width: TEXT_WIDTH, continued: true, lineGap })
          v.parts.forEach((p, i) => {
            const continued = i < v.parts.length - 1
            if (typeof p !== 'string' && 'filled' in p) pdf.font('Times-Bold').fontSize(12).text(p.filled, { continued, underline: true })
            else pdf.font('Times-Roman').fontSize(12).text(typeof p === 'string' ? p : BLANK, { continued, underline: false })
          })
        }
        break
      case 'question': {
        const text = `${b.number}. ${b.text}`
        keep(pdf.font('Times-Roman').fontSize(12).heightOfString(text, { width: TEXT_WIDTH }) + (b.lines > 0 ? WRITING_PITCH : 0))
        para('Times-Roman', 12, text)
        for (let i = 0; i < b.lines; i++) {
          keep(WRITING_PITCH)
          pdf.y += WRITING_PITCH
          pdf.moveTo(PAGE.margin, pdf.y).lineTo(PAGE.width - PAGE.margin, pdf.y).lineWidth(0.5).stroke('#555555')
        }
        if (b.lines > 0) pdf.y += 6
        break
      }
      case 'answer': {
        const text = `${b.number}. ${b.text}`
        keep(pdf.font('Times-Roman').fontSize(12).heightOfString(text, { width: TEXT_WIDTH }) + 16)
        para('Times-Roman', 12, text)
        if (b.answer) para('Times-Bold', 12, b.answer)
        break
      }
    }
  }
  pdf.end()
  return done
}
