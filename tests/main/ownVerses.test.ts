import { mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fingerprintSync } from '../../src/main/audio/fingerprint'
import { readOwnVerses } from '../../src/main/audio/ownVerses'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

const folder = () => mkdtempSync(join(tmpdir(), 'own-verses-'))

describe('readOwnVerses', () => {
  it('gives the starts of each recording the file was made for, with its size', async () => {
    const f = folder()
    writeFileSync(join(f, 'John 03.mp3'), 'abc')
    writeFileSync(join(f, 'Jude.mp3'), 'abcd')
    const print = (n: string) => fingerprintSync(join(f, n))
    writeFileSync(
      join(f, OWN_VERSE_FILE),
      JSON.stringify({
        version: 2,
        files: {
          'John 03.mp3': { size: 3, fingerprint: print('John 03.mp3'), verses: [0.5, 4] },
          'Jude.mp3': { size: 99, fingerprint: print('Jude.mp3'), verses: [0.5, 4] },
        },
      }),
    )
    const files = new Map([['John 3', 'John 03.mp3'], ['Jude 1', 'Jude.mp3'], ['Gen 1', 'Genesis 01.mp3']])
    expect(await readOwnVerses(f, files)).toEqual(new Map([['John 3', { starts: [0.5, 4], size: 3 }]]))
  })

  it('fits a copy of the same recording with another date, but not a different recording of the same size', async () => {
    const f = folder()
    writeFileSync(join(f, 'John 03.mp3'), 'abc')
    writeFileSync(
      join(f, OWN_VERSE_FILE),
      JSON.stringify({ version: 2, files: { 'John 03.mp3': { size: 3, fingerprint: fingerprintSync(join(f, 'John 03.mp3')), verses: [0.5, 4] } } }),
    )
    const files = new Map([['John 3', 'John 03.mp3']])
    utimesSync(join(f, 'John 03.mp3'), new Date('2020-01-02T03:04:05Z'), new Date('2020-01-02T03:04:05Z'))
    expect((await readOwnVerses(f, files)).get('John 3')).toEqual({ starts: [0.5, 4], size: 3 })
    writeFileSync(join(f, 'John 03.mp3'), 'xyz')
    expect((await readOwnVerses(f, files)).size).toBe(0)
  })

  it('gives nothing when there is no file, or it is damaged', async () => {
    const f = folder()
    expect((await readOwnVerses(f, new Map([['John 3', 'John 03.mp3']]))).size).toBe(0)
    writeFileSync(join(f, OWN_VERSE_FILE), '{')
    expect((await readOwnVerses(f, new Map([['John 3', 'John 03.mp3']]))).size).toBe(0)
  })
  it('also reads the fallback file; an entry in the folder file wins', async () => {
    const f = folder()
    writeFileSync(join(f, 'John 03.mp3'), 'abc')
    writeFileSync(join(f, 'Jude.mp3'), 'abcd')
    const print = (n: string) => fingerprintSync(join(f, n))
    const fb = join(folder(), 'fb.json')
    writeFileSync(join(f, OWN_VERSE_FILE), JSON.stringify({ version: 2, files: { 'John 03.mp3': { size: 3, fingerprint: print('John 03.mp3'), verses: [0.5, 4] } } }))
    writeFileSync(fb, JSON.stringify({ version: 2, files: {
      'John 03.mp3': { size: 3, fingerprint: print('John 03.mp3'), verses: [0.7, 5] },
      'Jude.mp3': { size: 4, fingerprint: print('Jude.mp3'), verses: [0.2, 3] },
    } }))
    const files = new Map([['John 3', 'John 03.mp3'], ['Jude 1', 'Jude.mp3']])
    expect(await readOwnVerses(f, files, fb)).toEqual(new Map([['John 3', { starts: [0.5, 4], size: 3 }], ['Jude 1', { starts: [0.2, 3], size: 4 }]]))
  })
})
