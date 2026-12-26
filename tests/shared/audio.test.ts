import { describe, expect, it } from 'vitest'
import {
  audioUrl,
  chapterKey,
  coverageSummary,
  DEFAULT_AUDIO_PREFS,
  findBook,
  matchChapterFile,
  nextSpeed,
  normalizeAudioPrefs,
  parseChapterKey,
  pickSource,
  scanRecordings,
  voiceText,
} from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'

const ref = (osis: string, chapter: number) => ({ bookId: BOOKS.find(b => b.osis === osis)!.id, chapter })
const ALL_KEYS = BOOKS.flatMap(b => Array.from({ length: b.chapters }, (_, i) => `${b.osis} ${i + 1}`))

describe('chapter keys', () => {
  it('names a chapter by its OSIS book code', () => {
    expect(chapterKey(ref('Gen', 1))).toBe('Gen 1')
    expect(chapterKey(ref('3John', 1))).toBe('3John 1')
    expect(parseChapterKey('Acts 10')).toEqual(ref('Acts', 10))
    expect(parseChapterKey('Acts 29')).toBeNull()
    expect(parseChapterKey('Nope 1')).toBeNull()
  })
})

describe('findBook', () => {
  it('knows full names, codes, aliases and the usual variants', () => {
    for (const [text, osis] of [
      ['Genesis', 'Gen'], ['1 Chronicles', '1Chr'], ['Psalm', 'Ps'], ['Revelations', 'Rev'], ['Song of Songs', 'Song'],
      ['Canticles', 'Song'], ['Phillipians', 'Phil'], ['Philippians', 'Phil'], ['1 Cor', '1Cor'], ['gen', 'Gen'],
    ]) {
      expect(findBook(text)?.osis).toBe(osis)
    }
    expect(findBook('Hezekiah')).toBeNull()
  })
})

describe('matchChapterFile', () => {
  it('reads the Scourby names', () => {
    expect(matchChapterFile('Genesis 01.mp3')).toEqual(ref('Gen', 1))
    expect(matchChapterFile('1 Chronicles 29.mp3')).toEqual(ref('1Chr', 29))
    expect(matchChapterFile('Psalm 001.mp3')).toEqual(ref('Ps', 1))
    expect(matchChapterFile('Psalm 119.mp3')).toEqual(ref('Ps', 119))
    expect(matchChapterFile('Revelations 22.mp3')).toEqual(ref('Rev', 22))
    expect(matchChapterFile('Jude.mp3')).toEqual(ref('Jude', 1))
    expect(matchChapterFile('2 John.mp3')).toEqual(ref('2John', 1))
    expect(matchChapterFile('Obadiah.MP3')).toEqual(ref('Obad', 1))
  })

  it('reads other common styles', () => {
    expect(matchChapterFile('01-Genesis-01.mp3')).toEqual(ref('Gen', 1))
    expect(matchChapterFile('44_Acts_013.mp3')).toEqual(ref('Acts', 13))
    expect(matchChapterFile('Gen_1.mp3')).toEqual(ref('Gen', 1))
    expect(matchChapterFile('1 Cor 13.mp3')).toEqual(ref('1Cor', 13))
    expect(matchChapterFile('Song of Songs 2.mp3')).toEqual(ref('Song', 2))
  })

  it('refuses what is not a chapter recording', () => {
    for (const name of ['notes.mp3', 'Genesis 51.mp3', 'Genesis 0.mp3', 'Psalms.mp3', 'cover.jpg', 'Genesis 01.wav', '.mp3']) {
      expect(matchChapterFile(name)).toBeNull()
    }
  })
})

describe('scanRecordings', () => {
  it('maps chapters to files and lists the rest', () => {
    const scan = scanRecordings(['Genesis 01.mp3', 'Gen_1.mp3', 'notes.mp3', 'cover.jpg', 'Jude.mp3'])
    expect([...scan.files.entries()]).toEqual([
      ['Gen 1', 'Gen_1.mp3'],
      ['Jude 1', 'Jude.mp3'],
    ])
    expect(scan.duplicates).toEqual(['Genesis 01.mp3'])
    expect(scan.unmatched).toEqual(['notes.mp3'])
  })
})

describe('pickSource and voiceText', () => {
  const have = { own: new Set(['Gen 1']), librivox: new Set(['Gen 1', 'Acts 13']) }
  const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const, ownName: 'Scourby' }

  it('takes the preferred voice, then the other, then nothing', () => {
    expect(pickSource(ref('Gen', 1), 'own', have)).toEqual({ source: 'own', filling: false })
    expect(pickSource(ref('Acts', 13), 'own', have)).toEqual({ source: 'librivox', filling: true })
    expect(pickSource(ref('Acts', 14), 'own', have)).toBeNull()
    expect(pickSource(ref('Gen', 1), 'librivox', have)).toEqual({ source: 'librivox', filling: false })
  })

  it('says which voice reads, and when it is filling a gap', () => {
    expect(voiceText({ source: 'own', filling: false }, prefs, ref('Gen', 1))).toBe('Scourby')
    expect(voiceText({ source: 'librivox', filling: true }, prefs, ref('Acts', 13))).toBe('LibriVox (no Scourby for Acts)')
    expect(voiceText({ source: 'own', filling: true }, prefs, ref('Gen', 1))).toBe('Scourby (no LibriVox for Genesis)')
  })
})

describe('coverageSummary', () => {
  it('counts chapters and names what is missing', () => {
    expect(coverageSummary(new Set())).toBe('No chapters found.')
    expect(coverageSummary(new Set(ALL_KEYS))).toBe('All 1,189 chapters found.')
    expect(coverageSummary(new Set(ALL_KEYS.filter(k => !k.startsWith('Acts '))))).toBe('1,161 chapters found. Missing: Acts')
    const some = new Set(ALL_KEYS.filter(k => !k.startsWith('Acts ') && k !== 'Ps 3' && k !== 'Ps 4'))
    expect(coverageSummary(some)).toBe('1,159 chapters found. Missing: Psalms (2 chapters), Acts')
  })
})

describe('audio settings', () => {
  it('keeps good values and replaces bad ones', () => {
    expect(normalizeAudioPrefs(null)).toEqual(DEFAULT_AUDIO_PREFS)
    expect(DEFAULT_AUDIO_PREFS).toEqual({
      preferred: 'librivox', ownFolder: null, ownName: 'My recordings', librivoxFolder: null, speed: 1, volume: 100, autoContinue: false,
    })
    const good = { preferred: 'own', ownFolder: 'C:\\A', ownName: 'Scourby', librivoxFolder: 'D:\\B', speed: 1.25, volume: 40, autoContinue: true }
    expect(normalizeAudioPrefs(good)).toEqual(good)
    expect(
      normalizeAudioPrefs({ preferred: 'x', ownFolder: '  ', ownName: '   ', librivoxFolder: 7, speed: 2, autoContinue: 'yes' }),
    ).toEqual(DEFAULT_AUDIO_PREFS)
    expect(normalizeAudioPrefs({ ownName: 'x'.repeat(60) }).ownName).toHaveLength(40)
  })

  it('keeps the volume between 5 and 100 percent, so the app never opens silent', () => {
    const volume = (v: unknown) => normalizeAudioPrefs({ volume: v }).volume
    expect([0, -3, 5, 42.4, 100, 250].map(volume)).toEqual([5, 5, 5, 42, 100, 100])
    expect(['50', null, NaN, undefined].map(volume)).toEqual([100, 100, 100, 100])
  })

  it('keeps a folder only when it is a full path', () => {
    for (const f of ['C:\\Audio', 'd:/Audio', '\\\\server\\share', '/home/me/audio']) {
      expect(normalizeAudioPrefs({ ownFolder: f, librivoxFolder: f })).toMatchObject({ ownFolder: f, librivoxFolder: f })
    }
    for (const f of ['..\\..', 'Audio', '.\\x', 'C:Audio']) {
      expect(normalizeAudioPrefs({ ownFolder: f, librivoxFolder: f })).toMatchObject({ ownFolder: null, librivoxFolder: null })
    }
  })

  it('steps through the speeds', () => {
    expect([0.75, 1, 1.25, 1.5].map(s => nextSpeed(s as 1))).toEqual([1, 1.25, 1.5, 0.75])
  })
})

describe('audioUrl', () => {
  it('escapes the file name', () => {
    expect(audioUrl('own', 'Genesis 01.mp3')).toBe('bible-audio://own/Genesis%2001.mp3')
    expect(audioUrl('librivox', 'bible_001_kjv_64kb.mp3')).toBe('bible-audio://librivox/bible_001_kjv_64kb.mp3')
  })
})
