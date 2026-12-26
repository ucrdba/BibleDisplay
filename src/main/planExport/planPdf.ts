import { buffer } from 'node:stream/consumers'
import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'
import type { PlanSection } from '../../shared/readingPlan'

const COLUMNS = 3
const COLUMN = (PAGE.width - 2 * PAGE.margin - (COLUMNS - 1) * PAGE.gutter) / COLUMNS
const BOTTOM = PAGE.height - PAGE.margin
const SIZE = 9.5
const BOX = 7
/** From the column's edge to the date, and to the passages. */
const WHEN = 12
const TEXT = 47
const LINE = 11
const GAP = 3

/** The plan on Letter pages in three columns, a box to tick beside every reading. */
export async function planPdf(title: string, sections: PlanSection[], compress = true): Promise<Buffer> {
  const pdf = new PDFDocument({ size: [PAGE.width, PAGE.height], margin: PAGE.margin, compress, info: { Title: title } })
  const done = buffer(pdf)
  pdf.font('Times-Bold').fontSize(18).text(title, { align: 'center' })
  let top = pdf.y + 10
  let column = 0
  let y = top
  const x = () => PAGE.margin + column * (COLUMN + PAGE.gutter)
  /** Goes to the next column, or page, when this much does not fit below. */
  const keep = (height: number) => {
    if (y + height <= BOTTOM) return
    if (++column === COLUMNS) {
      pdf.addPage()
      column = 0
      top = PAGE.margin
    }
    y = top
  }
  /** A line breaks only between passages, never inside "2 Chronicles 1-3". */
  const linesOf = (passages: string[]) => {
    pdf.font('Times-Roman').fontSize(SIZE)
    const lines: string[] = []
    passages.forEach((p, i) => {
      const text = i < passages.length - 1 ? `${p},` : p
      const longer = `${lines.at(-1)} ${text}`
      if (i > 0 && pdf.widthOfString(longer) <= COLUMN - TEXT) lines[lines.length - 1] = longer
      else lines.push(text)
    })
    return lines
  }
  const heightOf = (lines: string[]) => lines.length * LINE + GAP

  for (const { heading, rows } of sections) {
    // Never alone at the foot of a column.
    keep(22 + heightOf(linesOf(rows[0].passages)))
    if (y > top) y += 6
    pdf.font('Times-Bold').fontSize(11).text(heading, x(), y, { width: COLUMN, lineBreak: false })
    y += 16
    for (const { when, passages } of rows) {
      const lines = linesOf(passages)
      const height = heightOf(lines)
      keep(height)
      pdf.rect(x(), y + 0.5, BOX, BOX).lineWidth(0.6).stroke('black')
      pdf.font('Times-Roman').fontSize(SIZE)
      pdf.text(when, x() + WHEN, y, { width: TEXT - WHEN, lineBreak: false })
      lines.forEach((line, i) => pdf.text(line, x() + TEXT, y + i * LINE, { lineBreak: false }))
      y += height
    }
  }
  pdf.end()
  return done
}
