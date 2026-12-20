import { mkdtempSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readOwnVerses } from '../../src/main/audio/ownVerses'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

const folder = () => mkdtempSync(join(tmpdir(), 'own-verses-'))

describe('readOwnVerses', () => {
  it('gives the starts of each recording the file was made for, with its size', async () => {
    const f = folder()
    writeFileSync(join(f, 'John 03.mp3'), 'abc')
    writeFileSync(join(f, 'Jude.mp3'), 'abcd')
    const modified = (n: string) => statSync(join(f, n)).mtime.toISOString()
    writeFileSync(
      join(f, OWN_VERSE_FILE),
      JSON.stringify({
        version: 1,
        files: {
          'John 03.mp3': { size: 3, modified: modified('John 03.mp3'), verses: [0.5, 4] },
          'Jude.mp3': { size: 99, modified: modified('Jude.mp3'), verses: [0.5, 4] },
        },
      }),
    )
    const files = new Map([['John 3', 'John 03.mp3'], ['Jude 1', 'Jude.mp3'], ['Gen 1', 'Genesis 01.mp3']])
    expect(await readOwnVerses(f, files)).toEqual(new Map([['John 3', { starts: [0.5, 4], size: 3 }]]))
  })

  it('gives nothing when there is no file, or it is damaged', async () => {
    const f = folder()
    expect((await readOwnVerses(f, new Map([['John 3', 'John 03.mp3']]))).size).toBe(0)
    writeFileSync(join(f, OWN_VERSE_FILE), '{')
    expect((await readOwnVerses(f, new Map([['John 3', 'John 03.mp3']]))).size).toBe(0)
  })
})
