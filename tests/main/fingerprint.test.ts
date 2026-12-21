import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fingerprint, fingerprintSync } from '../../src/main/audio/fingerprint'

const folder = () => mkdtempSync(join(tmpdir(), 'fingerprint-'))
const bytes = (n: number, seed: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 31 + seed) % 256))

describe('the recording fingerprint', () => {
  it('is the same for two copies of a recording with different dates', () => {
    const f = folder()
    const data = bytes(300_000, 1)
    writeFileSync(join(f, 'a.mp3'), data)
    writeFileSync(join(f, 'b.mp3'), data)
    utimesSync(join(f, 'b.mp3'), new Date('2019-05-06T07:08:09Z'), new Date('2019-05-06T07:08:09Z'))
    expect(fingerprintSync(join(f, 'a.mp3'))).toBe(fingerprintSync(join(f, 'b.mp3')))
  })

  it('differs when the start or the end of the recording differs', () => {
    const f = folder()
    const data = bytes(300_000, 1)
    writeFileSync(join(f, 'a.mp3'), data)
    const start = Buffer.from(data)
    start[10] ^= 0xff
    writeFileSync(join(f, 'start.mp3'), start)
    const end = Buffer.from(data)
    end[end.length - 10] ^= 0xff
    writeFileSync(join(f, 'end.mp3'), end)
    const a = fingerprintSync(join(f, 'a.mp3'))
    expect(fingerprintSync(join(f, 'start.mp3'))).not.toBe(a)
    expect(fingerprintSync(join(f, 'end.mp3'))).not.toBe(a)
  })

  it('works for a recording shorter than the parts it reads, and the app and the script agree', async () => {
    const f = folder()
    writeFileSync(join(f, 'short.mp3'), 'abc')
    writeFileSync(join(f, 'long.mp3'), bytes(300_000, 7))
    for (const n of ['short.mp3', 'long.mp3']) {
      expect(fingerprintSync(join(f, n))).toMatch(/^[0-9a-f]{40}$/)
      expect(await fingerprint(join(f, n))).toBe(fingerprintSync(join(f, n)))
    }
  })
})
