import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AudioLibrary, loadLibrivoxData, type LibrivoxData } from '../../src/main/audio/audioLibrary'
import { DEFAULT_AUDIO_PREFS } from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'

const ref = (osis: string, chapter: number) => ({ bookId: BOOKS.find(b => b.osis === osis)!.id, chapter })
const dir = () => mkdtempSync(join(tmpdir(), 'lib-'))

/** Two LibriVox files: Acts 9 and the first half of Acts 10, then the second half and Acts 11. */
const DATA: LibrivoxData = {
  list: {
    item: 'x',
    files: [
      { name: 'bible_102_kjv_64kb.mp3', size: 4, title: '', chapters: ['Acts 9', 'Acts 10'] },
      { name: 'bible_103_kjv_64kb.mp3', size: 6, title: '', chapters: ['Acts 10', 'Acts 11'] },
    ],
  },
  timings: {
    source: 'librivox-10501',
    chapters: {
      'Acts 9': [{ file: 'bible_102_kjv_64kb.mp3', start: 1, end: 50 }],
      'Acts 10': [
        { file: 'bible_102_kjv_64kb.mp3', start: 50, end: 90 },
        { file: 'bible_103_kjv_64kb.mp3', start: 3, end: 30 },
      ],
      'Acts 11': [{ file: 'bible_103_kjv_64kb.mp3', start: 30, end: 80 }],
    },
  },
}

describe('AudioLibrary', () => {
  it('finds own recordings and lists what it could not place', async () => {
    const own = dir()
    for (const n of ['Acts 09.mp3', 'Acts 9.mp3', 'notes.mp3', 'cover.jpg']) writeFileSync(join(own, n), 'x')
    mkdirSync(join(own, 'Acts 10.mp3'))
    const lib = new AudioLibrary(DATA)
    await lib.rescan(own, dir())
    const { own: found } = lib.summary()
    expect(found.count).toBe(1)
    expect(found.summary).toMatch(/^1 chapter found\. Missing: Genesis, .*Acts \(27 chapters\), .*Revelation$/)
    expect(found.unmatched).toEqual(['notes.mp3'])
    expect(found.duplicates).toEqual(['Acts 9.mp3'])
  })

  it('counts a LibriVox chapter only when all its files are there with the right size', async () => {
    const lv = dir()
    writeFileSync(join(lv, 'bible_102_kjv_64kb.mp3'), '1234')
    writeFileSync(join(lv, 'bible_103_kjv_64kb.mp3'), 'short')
    const lib = new AudioLibrary(DATA)
    await lib.rescan(null, lv)
    expect(lib.summary().librivox).toEqual({ count: 1, ready: false, totalBytes: 10 })
    writeFileSync(join(lv, 'bible_103_kjv_64kb.mp3'), '123456')
    await lib.rescan(null, lv)
    expect(lib.summary().librivox.count).toBe(3)
  })

  it('says what plays for a chapter, filling gaps from the other voice', async () => {
    const own = dir()
    writeFileSync(join(own, 'Acts 09.mp3'), 'x')
    const lv = dir()
    writeFileSync(join(lv, 'bible_102_kjv_64kb.mp3'), '1234')
    writeFileSync(join(lv, 'bible_103_kjv_64kb.mp3'), '123456')
    const lib = new AudioLibrary(DATA)
    await lib.rescan(own, lv)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const, ownName: 'Scourby' }
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toEqual({
      source: 'own',
      filling: false,
      voice: 'Scourby',
      parts: [{ url: 'bible-audio://own/Acts%2009.mp3', start: 0, end: null }],
    })
    expect(lib.chapterAudio(ref('Acts', 10), prefs)).toEqual({
      source: 'librivox',
      filling: true,
      voice: 'LibriVox (no Scourby for Acts)',
      parts: [
        { url: 'bible-audio://librivox/bible_102_kjv_64kb.mp3', start: 50, end: 90 },
        { url: 'bible-audio://librivox/bible_103_kjv_64kb.mp3', start: 3, end: 30 },
      ],
    })
    expect(lib.chapterAudio(ref('Gen', 1), prefs)).toBeNull()
  })

  it('treats a missing folder as empty', async () => {
    const lib = new AudioLibrary(DATA)
    await lib.rescan(join(dir(), 'gone'), join(dir(), 'gone'))
    expect(lib.summary().own.count).toBe(0)
    expect(lib.summary().librivox.count).toBe(0)
  })

  it('plays no LibriVox chapter without a timing table', async () => {
    const lv = dir()
    writeFileSync(join(lv, 'bible_102_kjv_64kb.mp3'), '1234')
    writeFileSync(join(lv, 'bible_103_kjv_64kb.mp3'), '123456')
    const lib = new AudioLibrary({ ...DATA, timings: null })
    await lib.rescan(null, lv)
    expect(lib.summary().librivox.count).toBe(0)
  })
})

describe('loadLibrivoxData', () => {
  it('reads the list and the timings', () => {
    const d = dir()
    writeFileSync(join(d, 'librivox-files.json'), JSON.stringify(DATA.list))
    writeFileSync(join(d, 'librivox-timings.json'), JSON.stringify(DATA.timings))
    expect(loadLibrivoxData(d)).toEqual(DATA)
  })

  it('has no LibriVox audio when the files are missing', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(loadLibrivoxData(dir())).toEqual({ list: { item: '', files: [] }, timings: null })
    quiet.mockRestore()
  })
})
