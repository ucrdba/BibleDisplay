import PDFDocument from 'pdfkit'
import { PAGE } from '../../shared/exportLayout'

export interface Card {
  text: string
  reference: string
}
/** A card with the size of its text. A wide one takes the whole width of the page. */
export interface SizedCard extends Card {
  size: number
  wide: boolean
  height: number
}

/** In points. Four rows leave a little room on the page, which Word needs for the paragraph after the table. */
export const MARGIN = 36
export const CARD = { width: (PAGE.width - 2 * MARGIN) / 2, height: 176, padX: 16, padY: 16 }
export const WIDE = { width: PAGE.width - 2 * MARGIN, size: 11 }
export const LINE = 1.2
export const REFERENCE = { size: 11, height: 20 }
const LARGEST = 15
const SMALLEST = 9

/** The lines the text breaks into; the pages are drawn from these. */
export function breakLines(pdf: PDFKit.PDFDocument, text: string, size: number, width: number): string[] {
  pdf.font('Times-Roman').fontSize(size)
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = `${lines.at(-1)} ${word}`
    if (lines.length > 0 && pdf.widthOfString(longer) <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** The largest text that fits an ordinary card, or a wide card as tall as it needs. */
export function sizeCard(pdf: PDFKit.PDFDocument, card: Card): SizedCard {
  const room = CARD.height - 2 * CARD.padY - REFERENCE.height
  for (let size = LARGEST; size >= SMALLEST; size--) {
    const lines = breakLines(pdf, card.text, size, CARD.width - 2 * CARD.padX).length
    if (lines * size * LINE <= room) return { ...card, size, wide: false, height: CARD.height }
  }
  const lines = breakLines(pdf, card.text, WIDE.size, WIDE.width - 2 * CARD.padX).length
  return { ...card, size: WIDE.size, wide: true, height: Math.max(CARD.height, lines * WIDE.size * LINE + REFERENCE.height + 2 * CARD.padY) }
}

/** The cards row by row, in order: two ordinary ones, or a wide one. */
export function cardRows(cards: Card[]): SizedCard[][] {
  const pdf = new PDFDocument({ autoFirstPage: false })
  const rows: SizedCard[][] = []
  for (const card of cards.map(c => sizeCard(pdf, c))) {
    const last = rows.at(-1)
    if (!card.wide && last?.length === 1 && !last[0].wide) last.push(card)
    else rows.push([card])
  }
  return rows
}
