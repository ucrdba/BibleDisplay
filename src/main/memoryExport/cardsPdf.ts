import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import { breakLines, CARD, LINE, MARGIN, REFERENCE, WIDE, type SizedCard } from './cards'

/** Cards to cut out, on Letter pages. */
export async function cardsPdf(rows: SizedCard[][], compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: 0, compress, info: { Title: 'Memory verses' } })
  const done = buffer(pdf)
  let y = MARGIN
  for (const row of rows) {
    const { height } = row[0]
    if (y > MARGIN && y + height > PAGE.height - MARGIN) {
      pdf.addPage()
      y = MARGIN
    }
    row.forEach((card, i) => {
      const x = MARGIN + i * CARD.width
      const width = card.wide ? WIDE.width : CARD.width
      pdf.rect(x, y, width, height).lineWidth(0.5).dash(3, { space: 3 }).stroke('#888888').undash()
      const lines = breakLines(pdf, card.text, card.size, width - 2 * CARD.padX)
      const line = card.size * LINE
      let at = y + (height - lines.length * line - REFERENCE.height) / 2
      pdf.fillColor('black')
      for (const text of lines) {
        pdf.text(text, x + CARD.padX, at, { width: width - 2 * CARD.padX, align: 'center', lineBreak: false })
        at += line
      }
      pdf.font('Times-Bold').fontSize(REFERENCE.size).text(card.reference, x + CARD.padX, at + 7, { width: width - 2 * CARD.padX, align: 'center', lineBreak: false })
    })
    y += height
  }
  pdf.end()
  return done
}
