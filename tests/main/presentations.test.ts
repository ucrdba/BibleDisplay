import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { convertPresentation, type RunPowerPoint } from '../../src/main/presentations'

const BYTES = new Uint8Array([80, 75, 3, 4])
/** A PowerPoint that leaves this behind. */
const leaves = (result: unknown, pdf = true): RunPowerPoint => async (_file, dir) => {
  if (pdf) writeFileSync(join(dir, 'slides.pdf'), 'PDF')
  writeFileSync(join(dir, 'result.json'), JSON.stringify(result))
}
const convert = (run: RunPowerPoint, name: unknown = 'Mercy.pptx') => convertPresentation(BYTES, name, run)

describe('convertPresentation', () => {
  it('gives the pages and the notes, and leaves no files behind', async () => {
    let seen = ''
    const r = await convert(async (file, dir) => {
      seen = file
      expect([...readFileSync(file)]).toEqual([...BYTES])
      await leaves({ slides: [{ number: 1, note: ' Wait.\rThen ask.\u000bAgain ' }, { number: 3, note: null }] })(file, dir)
    })
    expect(r).toEqual({ kind: 'ok', pdf: new Uint8Array(Buffer.from('PDF')), slides: [{ number: 1, note: 'Wait.\nThen ask.\nAgain' }, { number: 3, note: '' }] })
    expect(seen).toMatch(/\.pptx$/)
    expect(existsSync(dirname(seen))).toBe(false)
  })
  it.each([
    [{ error: 'missing' }, /PowerPoint is not on this computer.*PDF/],
    [{ error: 'failed', message: 'Reenter the password' }, /has a password/],
    [{ error: 'failed', message: '0x80CB4000' }, /could not open this file/],
    [{ slides: [] }, /no slides/],
  ])('says what went wrong: %j', async (result, message) => {
    expect(await convert(leaves(result, false))).toEqual({ kind: 'error', message: expect.stringMatching(message) })
  })
  it('says so when PowerPoint does not answer or leaves nothing', async () => {
    const error = { kind: 'error', message: expect.stringContaining('could not open this file') }
    expect(await convert(async () => Promise.reject(new Error('timed out')))).toEqual(error)
    expect(await convert(async () => {})).toEqual(error)
  })
  it('refuses other files without starting PowerPoint', async () => {
    const run = async () => {
      throw new Error('started')
    }
    for (const bad of ['a.exe', 'a.pptm', 5]) expect(await convert(run, bad)).toMatchObject({ kind: 'error', message: expect.stringContaining('not a PowerPoint') })
  })
  it('does one at a time', async () => {
    const log: string[] = []
    const run: RunPowerPoint = async (file, dir) => {
      log.push('start')
      await new Promise(r => setTimeout(r, 10))
      log.push('end')
      await leaves({ slides: [{ number: 1, note: '' }] })(file, dir)
    }
    await Promise.all([convert(run), convert(run)])
    expect(log).toEqual(['start', 'end', 'start', 'end'])
  })
})
