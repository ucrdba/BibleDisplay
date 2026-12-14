import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runExport } from '../../src/main/export/runExport'
import type { ExportProgress, ExportRequest } from '../../src/shared/exportSelection'
import { JOHN_3_16, makeFixtureBible } from '../helpers/fixtureBible'

const passage = { label: 'John 3:16-17', bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 17 }
const request = (format: 'pdf' | 'text'): ExportRequest => ({
  selection: { kind: 'passages', passages: [passage, { ...passage, label: 'John 3:16', endVerse: 16 }] },
  format,
  size: 'standard',
  strongs: false,
})
const outFile = () => join(mkdtempSync(join(tmpdir(), 'export-')), 'out.tmp')

describe('runExport', () => {
  it('writes plain text with a blank line between passages', async () => {
    const outPath = outFile()
    const progress: ExportProgress[] = []
    const done = await runExport({
      dbPath: makeFixtureBible(),
      request: request('text'),
      outPath,
      onProgress: p => progress.push(p),
      isCanceled: () => false,
    })
    expect(done).toBe(true)
    expect(readFileSync(outPath, 'utf8')).toBe(
      [
        'John 3:16-17',
        `16 ${JOHN_3_16}`,
        '17 For God sent not his Son into the world to condemn the world.',
        '',
        'John 3:16',
        `16 ${JOHN_3_16}`,
        '',
      ].join('\r\n'),
    )
    expect(progress).toEqual([
      { done: 2, total: 3 },
      { done: 3, total: 3 },
    ])
  })

  it('writes a complete PDF', async () => {
    const outPath = outFile()
    const options = { dbPath: makeFixtureBible(), request: request('pdf'), outPath, onProgress: () => {} }
    expect(await runExport({ ...options, isCanceled: () => false })).toBe(true)
    const pdf = readFileSync(outPath, 'latin1')
    expect(pdf.startsWith('%PDF-')).toBe(true)
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true)
  })

  it.each(['pdf', 'text'] as const)('stops when canceled and lets go of the file (%s)', async format => {
    const outPath = outFile()
    const options = { dbPath: makeFixtureBible(), request: request(format), outPath, onProgress: () => {} }
    expect(await runExport({ ...options, isCanceled: () => true })).toBe(false)
    rmSync(outPath)
    expect(existsSync(outPath)).toBe(false)
  })

  it('rejects when the file cannot be written', async () => {
    const outPath = join(outFile(), 'no such folder', 'out.tmp')
    const options = { dbPath: makeFixtureBible(), request: request('pdf'), outPath, onProgress: () => {} }
    await expect(runExport({ ...options, isCanceled: () => false })).rejects.toThrow(/ENOENT/)
  })
})
