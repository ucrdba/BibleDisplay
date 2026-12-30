import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { exportLesson, type LessonExportDeps } from '../../src/main/lessonExport/exportLesson'
import type { LessonExportRequest } from '../../src/shared/lessonExport'
import { fakeIndex } from '../helpers/fakeIndex'

const REQUEST: LessonExportRequest = {
  lesson: { title: 'Ruth: chapter 1?', opening: '', steps: [{ kind: 'passage', text: 'jn 3:16', note: 'Hi' }] },
  format: 'pdf',
  includeNotes: true,
  open: true,
}

function deps(outPath: string | null, openResult = ''): LessonExportDeps {
  return {
    sources: {
      index: fakeIndex,
      getVerses: () => [{ bookId: 43, chapter: 3, verse: 16, text: 'For God so loved the world', redLetter: [] }],
      maps: [],
      picture: () => null,

      slidePicture: () => null,
    },
    askPath: vi.fn(async () => outPath),
    openPath: vi.fn(async () => openResult),
  }
}

const dir = () => mkdtempSync(join(tmpdir(), 'lesson-export-'))

describe('exportLesson', () => {
  it('suggests the title as a file name, writes the file and opens only that file', async () => {
    const out = join(dir(), 'Ruth.pdf')
    const d = deps(out)
    const r = await exportLesson(REQUEST, d)
    expect(d.askPath).toHaveBeenCalledWith('Ruth chapter 1.pdf', 'pdf')
    expect(r).toEqual({ kind: 'saved', fileName: 'Ruth.pdf', openError: null })
    expect(readFileSync(out).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(d.openPath).toHaveBeenCalledTimes(1)
    expect(d.openPath).toHaveBeenCalledWith(out)
  })

  it('writes Word files too', async () => {
    const out = join(dir(), 'Ruth.docx')
    const d = deps(out)
    await exportLesson({ ...REQUEST, format: 'docx' }, d)
    expect(d.askPath).toHaveBeenCalledWith('Ruth chapter 1.docx', 'docx')
    expect(readFileSync(out).subarray(0, 2).toString('latin1')).toBe('PK')
  })

  it('does not open a file whose name does not end in the format, and says why', async () => {
    const out = join(dir(), 'x.bat')
    const d = deps(out)
    const r = await exportLesson(REQUEST, d)
    expect(r).toEqual({ kind: 'saved', fileName: 'x.bat', openError: 'the file name does not end in .pdf' })
    expect(existsSync(out)).toBe(true)
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('still opens a file whose extension is in capitals', async () => {
    const out = join(dir(), 'RUTH.PDF')
    const d = deps(out)
    await exportLesson(REQUEST, d)
    expect(d.openPath).toHaveBeenCalledWith(out)
  })

  it('does not open the file when not asked to', async () => {
    const d = deps(join(dir(), 'Ruth.pdf'))
    await exportLesson({ ...REQUEST, open: false }, d)
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('reports that Windows could not open the file, and keeps the file', async () => {
    const out = join(dir(), 'Ruth.pdf')
    const r = await exportLesson(REQUEST, deps(out, 'No application is associated'))
    expect(r).toEqual({ kind: 'saved', fileName: 'Ruth.pdf', openError: 'No application is associated' })
    expect(existsSync(out)).toBe(true)
  })

  it('does nothing when the save dialog is cancelled', async () => {
    const d = deps(null)
    expect(await exportLesson(REQUEST, d)).toEqual({ kind: 'canceled' })
    expect(d.openPath).not.toHaveBeenCalled()
  })

  it('leaves no half-written file and keeps the old one when the file cannot be written', async () => {
    const folder = dir()
    const out = join(folder, 'Ruth.pdf')
    // A folder where the file should go makes the final rename fail.
    const blocked = join(folder, 'blocked.pdf')
    writeFileSync(out, 'old')
    mkdirSync(blocked)
    const r = await exportLesson(REQUEST, deps(blocked))
    expect(r.kind).toBe('error')
    expect(readdirSync(folder).sort()).toEqual(['Ruth.pdf', 'blocked.pdf'])
    expect(readFileSync(out, 'utf8')).toBe('old')
  })
})
