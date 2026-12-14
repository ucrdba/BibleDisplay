import { buffer } from 'node:stream/consumers'
import { describe, expect, it } from 'vitest'
import { PdfWriter } from '../../src/main/export/pdfWriter'
import { sectionText } from '../../src/main/export/textWriter'
import { layoutPages, type LayoutSection } from '../../src/shared/exportLayout'
import type { BibleVerse } from '../../src/shared/types'
import { pdfText } from '../helpers/pdfText'

const v = (chapter: number, verse: number, text: string, redLetter: BibleVerse['redLetter'] = []): BibleVerse => ({
  bookId: 43,
  chapter,
  verse,
  text,
  redLetter,
})
const JOHN: LayoutSection = {
  kind: 'book',
  title: 'John',
  bookId: 43,
  verses: [v(1, 1, 'In the beginning'), v(1, 2, 'The same'), v(2, 1, 'Woman, what', [{ start: 0, end: 11 }])],
}
const PASSAGE: LayoutSection = { kind: 'passage', title: 'John 1:2-2:1', bookId: 43, verses: JOHN.verses.slice(1) }

async function pdfOf(sections: LayoutSection[]): Promise<Buffer> {
  const writer = new PdfWriter('KJV John', 'standard', false)
  const done = buffer(writer.doc)
  for (const page of layoutPages(sections, 'standard', false, writer.measure)) writer.addPage(page)
  writer.end()
  return done
}

describe('PdfWriter', () => {
  it('draws the page heading, titles, verses and page number', async () => {
    const pdf = await pdfOf([JOHN])
    expect(pdfText(pdf)).toEqual([
      'JOHN 1–2',
      'John',
      'Chapter 1',
      '1',
      ' In the beginning',
      '2',
      ' The same',
      'Chapter 2',
      '1',
      ' Woman, what',
      '1',
    ])
    expect(pdf.toString('latin1').match(/\/Type \/Page\n/g)).toHaveLength(1)
  })

  it('uses red and adds bookmarks', async () => {
    const raw = (await pdfOf([JOHN, PASSAGE])).toString('latin1')
    expect(raw).toMatch(/0\.75\d* 0 0 scn/)
    for (const title of ['John', 'Chapter 1', 'Chapter 2', 'John 1:2-2:1']) {
      expect(raw).toContain(`/Title (${title})`)
    }
    expect(raw).toContain('(KJV John)')
    expect(raw).toMatch(/\/Dest \[\d+ 0 R \/XYZ 0 738 0\]/)
  })

  it('prints the apostrophe and dashes the Bible text uses', async () => {
    const pdf = await pdfOf([{ ...PASSAGE, verses: [v(1, 1, 'God’s word—yea')] }])
    expect(pdfText(pdf)).toContain(' God’s word—yea')
  })
})

describe('sectionText', () => {
  it('writes a book with a block for each chapter', () => {
    expect(sectionText(JOHN)).toBe(
      'John\r\n\r\nJohn 1\r\n1 In the beginning\r\n2 The same\r\n\r\nJohn 2\r\n1 Woman, what\r\n',
    )
  })

  it('writes a passage like "Save verse text…"', () => {
    expect(sectionText(PASSAGE)).toBe('John 1:2-2:1\r\n2 The same\r\n2:1 Woman, what\r\n')
  })
})
