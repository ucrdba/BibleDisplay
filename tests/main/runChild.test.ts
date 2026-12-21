import { describe, expect, it } from 'vitest'
import { runChild } from '../../src/main/audio/runChild'

// The tests run under Electron with ELECTRON_RUN_AS_NODE=1, which the child inherits, so this runs as Node.
const node = process.execPath
const opts = (patch = {}) => ({ cwd: process.cwd(), timeoutMs: 10_000, signal: new AbortController().signal, ...patch })

describe('runChild', () => {
  it('is ok when the program exits with 0, and gives its last error output otherwise', async () => {
    expect(await runChild(node, ['-e', 'process.exit(0)'], opts())).toEqual({ ok: true, message: '' })
    const r = await runChild(node, ['-e', 'console.error("bad file"); process.exit(3)'], opts())
    expect(r.ok).toBe(false)
    expect(r.message).toContain('bad file')
  })

  it('stops a program that runs too long, or when asked', async () => {
    expect(await runChild(node, ['-e', 'setTimeout(() => {}, 60000)'], opts({ timeoutMs: 300 }))).toEqual({ ok: false, message: 'It took too long.' })
    const ac = new AbortController()
    const r = runChild(node, ['-e', 'setTimeout(() => {}, 60000)'], opts({ signal: ac.signal }))
    setTimeout(() => ac.abort(), 200)
    expect(await r).toEqual({ ok: false, message: 'Stopped.' })
  })
})
