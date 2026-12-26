import { AlignmentType, Document, HeadingLevel, NoBreakHyphen, Packer, Paragraph, SectionType, TabStopType, TextRun } from 'docx'
import type { PlanSection } from '../../shared/readingPlan'

/** In twentieths of a point: a Letter page with 0.75-inch margins. */
const PAGE = { size: { width: 12240, height: 15840 }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } }
const WHEN = 280
const TEXT = 1000
/** Half points. */
const SIZE = 19

/** A line breaks only between passages, never inside "2 Chronicles 1-3". */
const unbroken = (passages: string[]) =>
  passages
    .map(p => p.replaceAll(' ', '\u00a0'))
    .join(', ')
    .split('-')
    .flatMap((part, i) => (i === 0 ? [part] : [new NoBreakHyphen(), part]))

/** The same page as the PDF, as a Word document that can be edited. */
export async function planDocx(title: string, sections: PlanSection[]): Promise<Buffer> {
  const children = sections.flatMap(({ heading, rows }) => [
    new Paragraph({ text: heading, heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 120, after: 40 } }),
    ...rows.map(
      ({ when, passages }) =>
        new Paragraph({
          keepLines: true,
          spacing: { after: 40 },
          indent: { left: TEXT, hanging: TEXT },
          tabStops: [
            { type: TabStopType.LEFT, position: WHEN },
            { type: TabStopType.LEFT, position: TEXT },
          ],
          children: [new TextRun({ text: '☐', font: 'Segoe UI Symbol', size: SIZE - 3 }), new TextRun({ text: `\t${when}\t`, size: SIZE }), new TextRun({ children: unbroken(passages), size: SIZE })],
        }),
    ),
  ])
  return Packer.toBuffer(
    new Document({
      title,
      sections: [
        {
          properties: { page: PAGE },
          children: [new Paragraph({ text: title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { after: 120 } })],
        },
        { properties: { type: SectionType.CONTINUOUS, page: PAGE, column: { count: 3, space: 300 } }, children },
      ],
    }),
  )
}
