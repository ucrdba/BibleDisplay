import { AlignmentType, BorderStyle, Document, HeightRule, LineRuleType, Packer, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from 'docx'
import { PAGE } from '../../shared/exportLayout'
import { CARD, LINE, MARGIN, REFERENCE, WIDE, type SizedCard } from './cards'

/** Points to twentieths of a point. */
const tw = (points: number) => Math.round(points * 20)
const CUT = { style: BorderStyle.DASHED, size: 4, color: '888888' }
const BORDERS = { top: CUT, bottom: CUT, left: CUT, right: CUT }
const NONE = { style: BorderStyle.NONE, size: 0, color: 'auto' }
const FONT = 'Times New Roman'

const cell = (card: SizedCard) =>
  new TableCell({
    columnSpan: card.wide ? 2 : 1,
    width: { size: tw(card.wide ? WIDE.width : CARD.width), type: WidthType.DXA },
    borders: BORDERS,
    // Room above and below is left to the centering, so a line that breaks differently in Word still fits.
    margins: { top: 0, bottom: 0, left: tw(CARD.padX), right: tw(CARD.padX) },
    verticalAlign: VerticalAlign.CENTER,
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: tw(card.size * LINE), lineRule: LineRuleType.EXACT },
        children: [new TextRun({ text: card.text, font: FONT, size: card.size * 2 })],
      }),
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100 }, children: [new TextRun({ text: card.reference, bold: true, font: FONT, size: REFERENCE.size * 2 })] }),
    ],
  })

/** The same cards as the PDF, as a Word table that can be edited. */
export async function cardsDocx(rows: SizedCard[][]): Promise<Buffer> {
  const table = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: tw(WIDE.width), type: WidthType.DXA },
    // Only the cards have lines around them, not the space beside an odd one.
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    columnWidths: [tw(CARD.width), tw(CARD.width)],
    rows: rows.map(
      row =>
        new TableRow({
          cantSplit: true,
          height: { value: tw(row[0].height), rule: row[0].wide ? HeightRule.ATLEAST : HeightRule.EXACT },
          children: [
            ...row.map(cell),
            ...(row.length === 1 && !row[0].wide
              ? [new TableCell({ width: { size: tw(CARD.width), type: WidthType.DXA }, borders: { top: NONE, bottom: NONE, right: NONE, left: CUT }, children: [new Paragraph('')] })]
              : []),
          ],
        }),
    ),
  })
  return Packer.toBuffer(
    new Document({
      title: 'Memory verses',
      sections: [
        {
          properties: { page: { size: { width: tw(PAGE.width), height: tw(PAGE.height) }, margin: { top: tw(MARGIN), bottom: tw(MARGIN), left: tw(MARGIN), right: tw(MARGIN), header: 0, footer: 0 } } },
          // Word needs a paragraph after a table: one point high, so it never starts a page of its own.
          children: [table, new Paragraph({ spacing: { line: 20, lineRule: LineRuleType.EXACT }, children: [new TextRun({ text: '', size: 2 })] })],
        },
      ],
    }),
  )
}
