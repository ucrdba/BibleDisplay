import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { serveFile } from '../../src/main/serveFile'

describe('serveFile', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'serve-')), 'a.mp4')
  writeFileSync(file, '0123456789')

  it('sends the given type and extra headers, and honours a range', async () => {
    const r = await serveFile(file, 'bytes=2-4', 'video/mp4', { 'Access-Control-Allow-Origin': '*' })
    expect(r.status).toBe(206)
    expect(r.headers.get('Content-Type')).toBe('video/mp4')
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(r.headers.get('Content-Range')).toBe('bytes 2-4/10')
    expect(await r.text()).toBe('234')
  })

  it('answers 404 for a missing file', async () => {
    expect((await serveFile(join(tmpdir(), 'missing.mp4'), null, 'video/mp4')).status).toBe(404)
  })
})
