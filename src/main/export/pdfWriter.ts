import PDFDocument from 'pdfkit'
import { BLACK, PAGE, PAGE_STYLES, type FontName, type LaidOutPage, type Measure } from '../../shared/exportLayout'
import type { ExportSize } from '../../shared/exportSelection'

// These fonts are part of every PDF reader, so nothing is embedded. They cover ASCII, ’, – and —.
const FONTS: Record<FontName, string> = { roman: 'Times-Roman', bold: 'Times-Bold' }

export class PdfWriter {
  readonly doc: PDFKit.PDFDocument
  private readonly widths = new Map<string, number>()
  private parent: PDFKit.PDFOutline | null = null

  constructor(title: string, private readonly size: ExportSize, compress = true) {
    this.doc = new PDFDocument({
      size: [PAGE.width, PAGE.height],
      margin: 0,
      autoFirstPage: false,
      compress,
      info: { Title: title },
    })
  }

  readonly measure: Measure = (text, font, size) => {
    // Words repeat constantly, so remembering their widths saves most of the work. Joined lines rarely repeat.
    const key = text.length <= 20 ? `${font}|${size}|${text}` : null
    const known = key === null ? undefined : this.widths.get(key)
    if (known !== undefined) return known
    const width = this.doc.font(FONTS[font]).fontSize(size).widthOfString(text)
    if (key !== null) this.widths.set(key, width)
    return width
  }

  private centered(text: string, baseline: number): void {
    const { pageText } = PAGE_STYLES[this.size]
    const x = (PAGE.width - this.measure(text, 'roman', pageText)) / 2
    this.draw(text, x, baseline, 'roman', pageText, BLACK)
  }

  private draw(text: string, x: number, y: number, font: FontName, size: number, color: string): void {
    this.doc.font(FONTS[font]).fontSize(size).fillColor(color).text(text, x, y, { lineBreak: false, baseline: 'alphabetic' })
  }

  addPage(page: LaidOutPage): void {
    this.doc.addPage()
    for (const b of page.bookmarks) {
      // Goes to the heading without changing the reader's zoom. PDFKit measures "left" from the right edge.
      // (@types/pdfkit only lists "expanded", hence the type.)
      const target: object = { top: b.y, left: PAGE.width, zoom: 0, fit: false }
      if (b.level === 0) this.parent = this.doc.outline.addItem(b.title, target)
      else this.parent?.addItem(b.title, target)
    }
    this.centered(page.heading, PAGE.margin - 14)
    for (const r of page.runs) this.draw(r.text, r.x, r.y, r.font, r.size, r.color)
    this.centered(`${page.number}`, PAGE.height - PAGE.margin + 26)
  }

  end(): void {
    this.doc.end()
  }
}
