import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx'
import { NOT_FOUND, type LessonDoc } from './lessonDoc'

/** Pixels at 96 per inch: the text width and height of a Letter page with 1-inch margins. */
const MAX_WIDTH = 624
const MAX_HEIGHT = 864

const italic = (text: string, size?: number) => new Paragraph({ children: [new TextRun({ text, italics: true, size })] })

/** The lesson as a Word document with real headings, so it can be edited. */
export async function lessonDocx(doc: LessonDoc): Promise<Buffer> {
  const children: Paragraph[] = [new Paragraph({ text: doc.title, heading: HeadingLevel.TITLE })]
  for (const b of doc.blocks) {
    switch (b.kind) {
      case 'heading':
        children.push(new Paragraph({ text: b.text, heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2 }))
        break
      case 'verses':
        for (const v of b.verses) {
          children.push(new Paragraph({ children: [new TextRun({ text: `${v.number} `, bold: true, superScript: true }), new TextRun(v.text)] }))
        }
        break
      case 'picture': {
        const scale = Math.min(MAX_WIDTH / b.picture.width, MAX_HEIGHT / b.picture.height)
        const transformation = { width: Math.round(b.picture.width * scale), height: Math.round(b.picture.height * scale) }
        children.push(new Paragraph({ children: [new ImageRun({ type: 'jpg', data: b.picture.jpeg, transformation })] }))
        break
      }
      case 'credit':
        if (b.text.trim()) children.push(italic(b.text, 16))
        break
      case 'note':
        for (const line of b.text.split(/\r?\n/)) children.push(italic(line))
        break
      case 'missing':
        children.push(italic(NOT_FOUND))
        break
    }
  }
  return Packer.toBuffer(new Document({ title: doc.title, sections: [{ properties: { page: { size: { width: 12240, height: 15840 } } }, children }] }))
}
