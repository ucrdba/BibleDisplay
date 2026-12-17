import { describe, expect, it } from 'vitest'
import { decodeTextFile, IMPORT_MAX_BYTES } from '../../src/shared/importList'

describe('IMPORT_MAX_BYTES', () => {
  it('is 1 MB', () => {
    expect(IMPORT_MAX_BYTES).toBe(1_048_576)
  })
})

describe('decodeTextFile', () => {
  const TEXT = 'jn 3:16\r\nps 23'
  const EXPECTED = ['jn 3:16', 'ps 23']

  it('decodes UTF-8 without a BOM', () => {
    const buf = Buffer.from(TEXT, 'utf8')
    expect(decodeTextFile(buf).split('\r\n')).toEqual(EXPECTED)
  })

  it('decodes UTF-8 with a BOM', () => {
    const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(TEXT, 'utf8')])
    expect(decodeTextFile(buf).split('\r\n')).toEqual(EXPECTED)
  })

  it('decodes UTF-16LE with a BOM', () => {
    const buf = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(TEXT, 'utf16le')])
    expect(decodeTextFile(buf).split('\r\n')).toEqual(EXPECTED)
  })

  it('decodes UTF-16BE with a BOM', () => {
    const le = Buffer.from(TEXT, 'utf16le')
    const be = Buffer.alloc(le.length)
    for (let i = 0; i < le.length; i += 2) {
      be[i] = le[i + 1]
      be[i + 1] = le[i]
    }
    const buf = Buffer.concat([Buffer.from([0xfe, 0xff]), be])
    expect(decodeTextFile(buf).split('\r\n')).toEqual(EXPECTED)
  })
})
