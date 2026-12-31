import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readRecent } from '../../src/main/recentFile'
import { IMPORT_MAX_BYTES } from '../../src/shared/importList'

let dir: string
beforeAll(() => void (dir = mkdtempSync(join(tmpdir(), 'recent-file-'))))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('readRecent', () => {
  it('reads the text and gives the name', async () => {
    const path = join(dir, 'Romans.txt')
    writeFileSync(path, 'rom 5:8\r\n')
    expect(await readRecent(path)).toEqual({ kind: 'ok', fileName: 'Romans.txt', text: 'rom 5:8\r\n' })
  })

  it('answers with a message for a missing or a huge file', async () => {
    expect(await readRecent(join(dir, 'none.txt'))).toMatchObject({ kind: 'error' })
    const big = join(dir, 'big.txt')
    writeFileSync(big, 'x'.repeat(IMPORT_MAX_BYTES + 1))
    expect(await readRecent(big)).toEqual({ kind: 'error', message: 'That file is too large to be a verse list.' })
  })
})
