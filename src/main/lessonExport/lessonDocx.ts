import { Document, HeadingLevel, ImageRun, LeaderType, Packer, Paragraph, Tab, TabStopType, TextRun, UnderlineType } from 'docx'
import { BLANK, hasBlanks, LARGE_PICTURE, NAME_LINE, NOT_FOUND, SMALL_PICTURE, WORD_GAP, type LessonDoc, type VersePart } from './lessonDoc'

/** Pixels at 96 per inch: the text width and height of a Letter page with 1-inch margins. */
const MAX_WIDTH = 624
const MAX_HEIGHT = 864

const italic = (text: string, size?: number, keepNext?: boolean) => new Paragraph({ keepNext, children: [new TextRun({ text, italics: true, size })] })

/** 12 point, in half points: easier to read and write in than Word's usual size. */
const plain = (text: string, bold = false) => new TextRun({ text, size: 24, bold })

/** A line to write on: underscores up to the right margin (6.5 inches, in twentieths of a point). */
const writingLine = (last: boolean) =>
  new Paragraph({
    spacing: { before: 200, after: last ? 200 : 0 },
    tabStops: [{ type: TabStopType.RIGHT, position: 9360, leader: LeaderType.UNDERSCORE }],
    children: [new TextRun({ children: [new Tab()] })],
  })

const versePart = (p: VersePart) => {
  if (typeof p === 'string') return plain(p)
  return 'filled' in p ? new TextRun({ text: p.filled, size: 24, bold: true, underline: { type: UnderlineType.SINGLE } }) : plain(BLANK)
}

/** The lesson as a Word document with real headings, so it can be edited. */
export async function lessonDocx(doc: LessonDoc): Promise<Buffer> {
  const children: Paragraph[] = [new Paragraph({ text: doc.title, heading: HeadingLevel.TITLE })]
  for (const [i, b] of doc.blocks.entries()) {
    switch (b.kind) {
      case 'heading':
        children.push(new Paragraph({ text: b.text, heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, keepNext: true }))
        break
      case 'verses':
        for (const v of b.verses) {
          children.push(new Paragraph({ children: [new TextRun({ text: `${v.number} `, bold: true, superScript: true }), new TextRun(v.text)] }))
        }
        break
      case 'picture': {
        const scale = Math.min(MAX_WIDTH / b.picture.width, (MAX_HEIGHT * (b.small ? SMALL_PICTURE : LARGE_PICTURE)) / b.picture.height)
        const transformation = { width: Math.round(b.picture.width * scale), height: Math.round(b.picture.height * scale) }
        children.push(new Paragraph({ keepNext: b.small, children: [new ImageRun({ type: 'jpg', data: b.picture.jpeg, transformation })] }))
        break
      }
      case 'credit':
        if (b.text.trim()) {
          // Under a small picture it holds on to the question about the map.
          const above = doc.blocks[i - 1]
          children.push(italic(b.text, 16, above?.kind === 'picture' && above.small))
        }
        break
      case 'note':
        for (const line of b.text.split(/\r?\n/)) children.push(italic(line))
        break
      case 'points':
        for (const p of b.points) children.push(new Paragraph({ children: [plain(p)], ...(b.bullets && { bullet: { level: 0 } }) }))
        break
      case 'missing':
        children.push(italic(NOT_FOUND))
        break
      case 'subtitle':
        children.push(italic(b.text, 28))
        break
      case 'nameDate':
        children.push(new Paragraph({ spacing: { before: 120, after: 240 }, children: [plain(NAME_LINE)] }))
        break
      case 'words':
        children.push(
          new Paragraph({ spacing: { after: 120 }, children: [plain(`${b.heading}: `, true), plain(b.words.join(WORD_GAP))] }),
        )
        break
      case 'gapped':
        for (const v of b.verses) {
          children.push(
            new Paragraph({
              // Room to write in the blanks: one and a half lines.
              spacing: hasBlanks(v.parts) ? { line: 360 } : undefined,
              children: [new TextRun({ text: `${v.number} `, bold: true, superScript: true }), ...v.parts.map(versePart)],
            }),
          )
        }
        break
      case 'question':
        children.push(new Paragraph({ keepNext: b.lines > 0, keepLines: true, spacing: { before: 200 }, children: [plain(`${b.number}. ${b.text}`)] }))
        for (let i = 0; i < b.lines; i++) children.push(writingLine(i === b.lines - 1))
        break
      case 'answer':
        children.push(new Paragraph({ keepNext: b.answer !== '', keepLines: true, spacing: { before: 200 }, children: [plain(`${b.number}. ${b.text}`)] }))
        if (b.answer) children.push(new Paragraph({ children: [plain(b.answer, true)] }))
        break
    }
  }
  return Packer.toBuffer(new Document({ title: doc.title, sections: [{ properties: { page: { size: { width: 12240, height: 15840 } } }, children }] }))
}
