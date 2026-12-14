import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BibleDb } from '../../src/main/bibleDb'
import { PdfWriter } from '../../src/main/export/pdfWriter'
import { readSections, runExport } from '../../src/main/export/runExport'
import { GRAY, layoutPages, PAGE, PAGE_STYLES } from '../../src/shared/exportLayout'
import { BOOK_SETS, type ExportRequest } from '../../src/shared/exportSelection'

const DB = join(process.cwd(), 'resources', 'bible.db')

describe.skipIf(!existsSync(DB))('exporting the whole Bible', () => {
  it.each([
    ['standard', false],
    ['standard', true],
    ['large', false],
  ] as const)(
    "prints every verse in order, inside the margins (%s, Strong's: %s)",
    (size, strongs) => {
      const request: ExportRequest = {
        selection: { kind: 'books', bookIds: BOOK_SETS[0].bookIds },
        format: 'pdf',
        size,
        strongs,
      }
      const { heading, title } = PAGE_STYLES[size]
      const { measure } = new PdfWriter('test', size)
      const bible = BibleDb.open(DB)
      const printed: string[] = []
      let widest = 0
      let versesDone = 0
      for (const page of layoutPages(readSections(bible, request), size, strongs, measure)) {
        versesDone = page.versesDone
        for (const r of page.runs) {
          widest = Math.max(widest, r.x + measure(r.text, r.font, r.size))
          if (r.size !== heading && r.size !== title && r.color !== GRAY) printed.push(r.text)
        }
      }
      const expected = bible.allVerses().map(([, , verse, text]) => `${verse}${text}`)
      bible.close()
      expect(versesDone).toBe(31102)
      // Compared as a boolean: a failure would otherwise print the whole Bible.
      const squash = (parts: string[]) => parts.join('').replace(/\s+/g, '')
      expect(squash(printed) === squash(expected)).toBe(true)
      expect(widest).toBeLessThanOrEqual(PAGE.width - PAGE.margin + 1)
    },
    60_000,
  )

  it('cancels partway, while the disk is still writing, and lets go of the file', async () => {
    const outPath = join(mkdtempSync(join(tmpdir(), 'export-')), 'out.tmp')
    for (const stopAt of [500, 2000, 5000]) {
      let done = 0
      const finished = await runExport({
        dbPath: DB,
        request: {
          selection: { kind: 'books', bookIds: BOOK_SETS[0].bookIds },
          format: 'pdf',
          size: 'large',
          strongs: true,
        },
        outPath,
        onProgress: p => (done = p.done),
        isCanceled: () => done > stopAt,
      })
      expect(finished).toBe(false)
      rmSync(outPath)
      expect(existsSync(outPath)).toBe(false)
    }
  }, 60_000)
})
