import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { assertShowable, workFolder } from '../../videos/tool/workFolder'

let root = ''
afterEach(() => {
  if (root !== '') rmSync(root, { recursive: true, force: true })
  root = ''
})

describe('work folders shown on screen', () => {
  it('refuses a path holding the Windows user name, whatever its case', () => {
    expect(() => assertShowable('C:\\Users\\Zed\\Documents\\x', 'zed')).toThrow(/user name/)
    expect(() => assertShowable('C:\\Users\\ZED\\x', 'Zed')).toThrow(/user name/)
    expect(assertShowable('D:\\Source\\repos\\BibleDisplay\\videos', 'Zed')).toBe('D:\\Source\\repos\\BibleDisplay\\videos')
  })

  it('makes a fresh, empty folder under videos/recordings', () => {
    root = mkdtempSync(join(tmpdir(), 'wf-'))
    const first = workFolder(root, ['_work', '11'], 'Zed Q')
    expect(first).toBe(join(root, 'videos', 'recordings', '_work', '11'))
    writeFileSync(join(first, 'old.txt'), 'x')
    const again = workFolder(root, ['_work', '11'], 'Zed Q')
    expect(existsSync(again)).toBe(true)
    expect(readdirSync(again)).toEqual([])
  })

  it('refuses to make a folder whose path holds the user name', () => {
    root = mkdtempSync(join(tmpdir(), 'wf-'))
    expect(() => workFolder(join(root, 'Zed Q'), ['_work', '11'], 'zed q')).toThrow(/user name/)
    expect(existsSync(join(root, 'Zed Q'))).toBe(false)
  })
})
