import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fallbackVerseFile, VerseTimesStore } from '../../src/main/audio/verseTimesStore'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

const dir = () => mkdtempSync(join(tmpdir(), 'vts-'))
const entry = (fingerprint: string) => ({ size: 3, fingerprint, verses: [0.5, 4] })
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

describe('fallbackVerseFile', () => {
  it('is one file per folder in the settings folder, whatever the case of the path', () => {
    const a = fallbackVerseFile('C:\\Users\\x\\AppData\\Roaming\\BibleDisplay', 'D:\\Audio\\Scourby')
    expect(a).toMatch(/BibleDisplay[\\/]verse-times[\\/][0-9a-f]{16}\.json$/)
    expect(fallbackVerseFile('C:\\Users\\x\\AppData\\Roaming\\BibleDisplay', 'd:\\audio\\scourby')).toBe(a)
    expect(fallbackVerseFile('C:\\Users\\x\\AppData\\Roaming\\BibleDisplay', 'D:\\Audio\\Other')).not.toBe(a)
  })
})

describe('VerseTimesStore', () => {
  it('adds to the folder file, keeping what is there, including entries written meanwhile', async () => {
    const folder = dir()
    writeFileSync(join(folder, OWN_VERSE_FILE), JSON.stringify({ version: 2, files: { 'Gen 01.mp3': entry('a') } }))
    const store = await VerseTimesStore.open(folder, join(dir(), 'fb.json'))
    expect(store.fits('Gen 01.mp3', 3, 'a')).toBe(true)
    expect(store.fits('Gen 01.mp3', 3, 'b')).toBe(false)
    writeFileSync(join(folder, OWN_VERSE_FILE), JSON.stringify({ version: 2, files: { 'Gen 01.mp3': entry('a'), 'Gen 02.mp3': entry('c') } }))
    store.add('John 03.mp3', entry('j'))
    await store.save()
    expect(read(join(folder, OWN_VERSE_FILE))).toEqual({
      version: 2,
      files: { 'Gen 01.mp3': entry('a'), 'Gen 02.mp3': entry('c'), 'John 03.mp3': entry('j') },
    })
    expect(store.usedFallback).toBe(false)
  })

  it('uses the fallback file when the folder cannot be written to, and reads entries from both', async () => {
    const parent = dir()
    const folder = join(parent, 'missing-folder')
    const fb = join(dir(), 'verse-times', 'x.json')
    const store = await VerseTimesStore.open(folder, fb)
    store.add('John 03.mp3', entry('j'))
    await store.save()
    expect(store.usedFallback).toBe(true)
    expect(read(fb)).toEqual({ version: 2, files: { 'John 03.mp3': entry('j') } })
    const again = await VerseTimesStore.open(folder, fb)
    expect(again.fits('John 03.mp3', 3, 'j')).toBe(true)
    expect(existsSync(folder)).toBe(false)
  })
})
