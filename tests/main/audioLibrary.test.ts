import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AudioLibrary, loadLibrivoxData, type LibrivoxData } from '../../src/main/audio/audioLibrary'
import { fingerprintSync } from '../../src/main/audio/fingerprint'
import { DEFAULT_AUDIO_PREFS } from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

/** Folders whose reads wait until their gate opens, to run two rescans side by side; `reached` hears of each wait. */
const gates = vi.hoisted(() => new Map<string, Promise<void>>())
const reached = vi.hoisted(() => ({ fn: (_folder: string) => {} }))
vi.mock('node:fs/promises', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs/promises')>()
  const wait = async (path: string) => {
    for (const [folder, gate] of gates) {
      if (!path.startsWith(folder)) continue
      reached.fn(folder)
      await gate
    }
  }
  return {
    ...real,
    readdir: (async (path: string, o?: never) => (await wait(path), real.readdir(path, o))) as typeof real.readdir,
    stat: (async (path: string) => (await wait(path), real.stat(path))) as typeof real.stat,
  }
})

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

  it('keeps both voices from the same look at the folders when two overlap', async () => {
    const ownA = dir()
    writeFileSync(join(ownA, 'Acts 09.mp3'), 'x')
    const lvA = dir()
    writeFileSync(join(lvA, 'bible_102_kjv_64kb.mp3'), '1234')
    const ownB = dir()
    let openA!: () => void
    let openB!: () => void
    gates.set(lvA, new Promise(r => (openA = r)))
    gates.set(ownB, new Promise(r => (openB = r)))
    try {
      const lib = new AudioLibrary(DATA)
      const atLvA = new Promise<void>(r => (reached.fn = f => f === lvA && r()))
      const first = lib.rescan(ownA, lvA)
      // The first pass has read its own folder and is waiting on the LibriVox one.
      await atLvA
      const second = lib.rescan(ownB, dir())
      openB()
      await second
      openA()
      await first
      expect(lib.summary().own.count).toBe(1)
      expect(lib.summary().librivox.count).toBe(1)
    } finally {
      gates.clear()
      reached.fn = () => {}
    }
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
      verseStarts: null,
      fixKey: null,
      fixedVerses: [],
    })
    expect(lib.chapterAudio(ref('Acts', 10), prefs)).toEqual({
      source: 'librivox',
      filling: true,
      voice: 'LibriVox (no Scourby for Acts)',
      parts: [
        { url: 'bible-audio://librivox/bible_102_kjv_64kb.mp3', start: 50, end: 90 },
        { url: 'bible-audio://librivox/bible_103_kjv_64kb.mp3', start: 3, end: 30 },
      ],
      verseStarts: null,
      fixKey: null,
      fixedVerses: [],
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

  const ACTS = BOOKS.find(b => b.osis === 'Acts')!.id
  const THREE_VERSES = { [ACTS]: Array(28).fill(3) }

  it('gives LibriVox verse starts that fit the chapter, with a key for corrections', async () => {
    const lv = dir()
    writeFileSync(join(lv, 'bible_102_kjv_64kb.mp3'), 'xxxx')
    writeFileSync(join(lv, 'bible_103_kjv_64kb.mp3'), 'xxxxxx')
    const verses = { source: 'librivox-10501', chapters: { 'Acts 9': [0.5, 7, 20], 'Acts 11': [1, 2] } }
    const lib = new AudioLibrary({ ...DATA, verses }, THREE_VERSES)
    await lib.rescan(null, lv)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'librivox' as const }
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toMatchObject({ verseStarts: [0.5, 7, 20], fixKey: 'librivox|Acts 9', fixedVerses: [] })
    // Two starts for three verses, and no starts at all.
    expect(lib.chapterAudio(ref('Acts', 11), prefs)).toMatchObject({ verseStarts: null, fixKey: null })
    expect(lib.chapterAudio(ref('Acts', 10), prefs)).toMatchObject({ verseStarts: null, fixKey: null })
  })

  it('gives own verse starts only while the recording is the one they were made for', async () => {
    const own = dir()
    writeFileSync(join(own, 'Acts 09.mp3'), 'abc')
    const fingerprint = fingerprintSync(join(own, 'Acts 09.mp3'))
    writeFileSync(
      join(own, OWN_VERSE_FILE),
      JSON.stringify({ version: 2, files: { 'Acts 09.mp3': { size: 3, fingerprint, verses: [0.5, 4, 8] } } }),
    )
    const lib = new AudioLibrary(DATA, THREE_VERSES)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const }
    await lib.rescan(own, dir())
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toMatchObject({ verseStarts: [0.5, 4, 8], fixKey: 'own|Acts 09.mp3|3' })
    expect(lib.summary().own.withTimes).toBe(1)
    writeFileSync(join(own, 'Acts 09.mp3'), 'abcd')
    await lib.rescan(own, dir())
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toMatchObject({ verseStarts: null, fixKey: null })
    expect(lib.summary().own.withTimes).toBe(0)
  })
})

describe('loadLibrivoxData', () => {
  it('reads the list and the timings', () => {
    const d = dir()
    writeFileSync(join(d, 'librivox-files.json'), JSON.stringify(DATA.list))
    writeFileSync(join(d, 'librivox-timings.json'), JSON.stringify(DATA.timings))
    expect(loadLibrivoxData(d)).toEqual({ ...DATA, verses: null })
  })

  it('has no LibriVox audio when the files are missing', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(loadLibrivoxData(dir())).toEqual({ list: { item: '', files: [] }, timings: null, verses: null })
    quiet.mockRestore()
  })
})
