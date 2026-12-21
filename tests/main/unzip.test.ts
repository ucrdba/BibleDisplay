import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { unzip } from '../../src/main/audio/unzip'
import { makeZip } from '../helpers/makeZip'

const dir = () => mkdtempSync(join(tmpdir(), 'unzip-'))
const zipOf = (entries: Parameters<typeof makeZip>[0]) => {
  const d = dir()
  writeFileSync(join(d, 'a.zip'), makeZip(entries))
  return join(d, 'a.zip')
}

describe('unzip', () => {
  it('writes stored and deflated files, and folders', async () => {
    const big = 'in the beginning '.repeat(5000)
    const out = join(dir(), 'out')
    const n = await unzip(zipOf([{ name: 'model/' }, { name: 'model/a.txt', data: 'abc' }, { name: 'b.txt', data: big, deflate: true }]), out)
    expect(n).toBe(2)
    expect(readFileSync(join(out, 'model', 'a.txt'), 'utf8')).toBe('abc')
    expect(readFileSync(join(out, 'b.txt'), 'utf8')).toBe(big)
  })

  it('refuses names that would land outside the folder', async () => {
    for (const name of ['../evil.txt', 'a/../../evil.txt', '/abs.txt', 'C:/x.txt', 'a\\..\\..\\evil.txt']) {
      const out = join(dir(), 'out')
      await expect(unzip(zipOf([{ name, data: 'x' }]), out)).rejects.toThrow(/unsafe/)
      expect(existsSync(join(out, '..', 'evil.txt'))).toBe(false)
    }
  })

  it('refuses a file that is not a zip', async () => {
    const d = dir()
    writeFileSync(join(d, 'not.zip'), 'hello')
    await expect(unzip(join(d, 'not.zip'), join(d, 'out'))).rejects.toThrow(/not a zip/)
  })
})
