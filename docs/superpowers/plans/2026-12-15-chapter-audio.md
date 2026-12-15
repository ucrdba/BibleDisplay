# Chapter Audio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play the chapter in the reading pane from the free LibriVox KJV reading (downloaded once inside the app) or from the user's own chapter recordings, with a slim player bar under the reading pane.

**Architecture:** Pure rules live in `src/shared/audio.ts` (names, voices, settings), `src/shared/audioTimings.ts` (the LibriVox file list and chapter timing table, and their checks) and `src/shared/audioTrack.ts` (time inside a chapter made of file parts). The main process owns the audio settings, scans the two folders, downloads LibriVox files, and serves them through a `bible-audio://` scheme with Range support; it answers "what plays for this chapter" as a `ChapterAudio` (voice text and a list of `{url, start, end}` parts). The study window's `useChapterAudio` hook plays those parts in one `<audio>` element and `AudioBar` shows it. A one-time developer script finds chapter starts in the LibriVox files with Whisper and writes `resources/audio/librivox-timings.json`.

**Tech Stack:** Electron 44 + electron-vite, React 19, TypeScript, better-sqlite3, Vitest with jsdom, Node 22 `fetch`/streams; developer only: Python 3.11 + `faster-whisper`.

**Spec:** `docs/superpowers/specs/2026-12-15-chapter-audio-design.md`

## Global Constraints

- Run tests with `npm test` (never plain `vitest`): `npm test -- <files>` for some files. Typecheck with `npm run typecheck`.
- Code style: no semicolons, single quotes, 2-space indent, lines up to ~130 columns. Keep each file's existing line endings (some are LF, some CRLF).
- The display is never touched by audio: nothing in this feature may call `present`, `scroll`, `startPresenting` or `stopPresenting`, whatever Follow is set to.
- Opening another chapter yourself stops playback and never starts it; only auto-continue starts the next chapter.
- LibriVox source: project id 10501, Internet Archive item `bible_kjv_complete_2001_librivox`, 127 files `bible_001_kjv_64kb.mp3` … `bible_127_kjv_64kb.mp3`, 2,904,936,924 bytes in all; download address `https://archive.org/download/bible_kjv_complete_2001_librivox/<name>`.
- The only chapters split across two files: `Deut 25` (files 018/019) and `Acts 10` (files 102/103).
- Chapter keys are the book's OSIS code, a space and the chapter number: `Gen 1`, `Deut 25`, `Acts 10`, `3John 1`.
- Default LibriVox folder: `Documents\Bible Display Audio` (`join(app.getPath('documents'), 'Bible Display Audio')`). Default name for own recordings: `My recordings`.
- Speeds: 0.75, 1, 1.25, 1.5 (pitch kept). Shortcut: Ctrl+Space plays/pauses, not while typing in a text box.
- Download: one file at a time; `.part` files renamed when complete; needs the missing bytes plus 100 MB free; retries a failed file 3 times after 5 s, 20 s, 60 s; progress about twice a second.
- Outside requests send no personal or project details: the app sends the User-Agent `audio-download/1.0`, the developer scripts `audio-import-script/1.0`.
- Audio files (`data/source/audio/`) are never committed; `resources/audio/librivox-files.json` and `resources/audio/librivox-timings.json` are.
- Never run `npm run dist` (it bumps the version); never open an app window (visible or hidden) unless the task says the user is watching and has agreed. Never install software or start the 2.9 GB download without the user's agreement (Task 11 asks).
- Never add `.idea/` or `commands.txt` to git.
- Every commit message ends with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/audio.ts` (new) | Audio settings, chapter keys, book-name lookup, file-name matching, recording scan, choosing the voice, voice text, coverage summary, state types, `audioUrl` |
| `src/shared/audioTimings.ts` (new) | LibriVox list and timing table types; `allChapterKeys`, `checkLibrivoxList`, `checkTimings` |
| `src/shared/audioTrack.ts` (new) | Time within a chapter made of parts: length, locate, elapsed |
| `data/lib/audio/sections.ts` (new) | Turns a LibriVox section title ("Genesis Ch. 1 - 14") into chapter keys |
| `data/import-librivox-list.ts` (new) | Writes `resources/audio/librivox-files.json` from LibriVox's and archive.org's public data |
| `scripts/check-audio.ts` (new) | Fails unless the list and the timing table pass their checks (run before an installer) |
| `src/main/audio/librivoxDownload.ts` (new) | Electron-free downloader: resume, sizes, retries, cancel, space check, progress |
| `data/lib/audio/findChapters.ts` (new) | Finds chapter starts in a Whisper transcript |
| `data/audio/transcribe.py` (new) | Runs faster-whisper on one file and writes its words with times |
| `data/audio/timing-fixes.json` (new) | Hand corrections to the timing table (starts empty) |
| `data/import-audio-timings.ts` (new) | Downloads, transcribes, finds, applies fixes, checks, writes the table |
| `src/main/audio/audioLibrary.ts` (new) | Scans both folders; what each source can play; `ChapterAudio` for a chapter |
| `src/main/audio/audioService.ts` (new) | Settings, folders, the download job and its state, events |
| `src/main/audio/audioProtocol.ts` (new) | `bible-audio://` address to file; serves files with Range |
| `src/renderer/src/control/audioElement.ts` (new) | Creates the `<audio>` element (tests replace it) |
| `src/renderer/src/control/useChapterAudio.ts` (new) | Plays a chapter's parts; pause, seek, speed, end, auto-continue |
| `src/renderer/src/control/AudioBar.tsx` (new) | The player bar |
| `src/renderer/src/control/AudioSettings.tsx` (new) | The Audio settings window |
| `AUDIO-LICENSE.txt` (new) | Terms for the audio |
| `src/shared/ipc.ts`, `api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`, `src/main/userDb.ts`, `src/renderer/index.html` | Wire audio in |
| `ReadingPane.tsx`, `ControlScreen.tsx`, `keys.ts`, `reading.css`, `HelpPanel.tsx`, `README.md`, `package.json`, `tests/helpers/fakeControlApi.ts` | Wire audio in |

---

### Task 1: Audio rules

**Files:**
- Create: `src/shared/audio.ts`
- Test: `tests/shared/audio.test.ts`

**Interfaces:**
- Produces (used by every later task): `AudioSource`, `AUDIO_SPEEDS`, `AudioSpeed`, `DEFAULT_OWN_NAME`, `TOTAL_CHAPTERS`, `AudioPrefs`, `DEFAULT_AUDIO_PREFS`, `normalizeAudioPrefs(raw): AudioPrefs`, `nextSpeed(s): AudioSpeed`, `chapterKey(c: ChapterRef): string`, `parseChapterKey(key): ChapterRef | null`, `findBook(text): Book | null`, `matchChapterFile(name): ChapterRef | null`, `RecordingScan`, `scanRecordings(names): RecordingScan`, `SourceChoice`, `pickSource(chapter, preferred, have): SourceChoice | null`, `voiceName(source, prefs): string`, `voiceText(choice, prefs, chapter): string`, `coverageSummary(keys): string`, `audioUrl(source, file): string`, `AudioPart`, `ChapterAudio`, `DownloadState`, `AudioState`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/audio.test.ts`:

```ts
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
      preferred: 'librivox', ownFolder: null, ownName: 'My recordings', librivoxFolder: null, speed: 1, autoContinue: false,
    })
    const good = { preferred: 'own', ownFolder: 'C:\\A', ownName: 'Scourby', librivoxFolder: 'D:\\B', speed: 1.25, autoContinue: true }
    expect(normalizeAudioPrefs(good)).toEqual(good)
    expect(
      normalizeAudioPrefs({ preferred: 'x', ownFolder: '  ', ownName: '   ', librivoxFolder: 7, speed: 2, autoContinue: 'yes' }),
    ).toEqual(DEFAULT_AUDIO_PREFS)
    expect(normalizeAudioPrefs({ ownName: 'x'.repeat(60) }).ownName).toHaveLength(40)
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
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/audio.test.ts`
Expected: FAIL (cannot find `../../src/shared/audio`).

- [ ] **Step 3: Write `src/shared/audio.ts`**

```ts
import { BOOKS, bookById } from './books'
import type { ChapterRef } from './chapters'
import type { Book } from './types'

export type AudioSource = 'own' | 'librivox'

export const AUDIO_SPEEDS = [0.75, 1, 1.25, 1.5] as const
export type AudioSpeed = (typeof AUDIO_SPEEDS)[number]

export const DEFAULT_OWN_NAME = 'My recordings'
export const TOTAL_CHAPTERS = 1189
const NAME_MAX = 40

/** Audio choices kept between sessions. */
export interface AudioPrefs {
  preferred: AudioSource
  ownFolder: string | null
  /** Shown in the player bar for the user's own recordings, e.g. "Scourby". */
  ownName: string
  /** null: the default folder, Documents\Bible Display Audio. */
  librivoxFolder: string | null
  speed: AudioSpeed
  autoContinue: boolean
}

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  preferred: 'librivox',
  ownFolder: null,
  ownName: DEFAULT_OWN_NAME,
  librivoxFolder: null,
  speed: 1,
  autoContinue: false,
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})
const folder = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null)

export function normalizeAudioPrefs(raw: unknown): AudioPrefs {
  const r = obj(raw)
  const D = DEFAULT_AUDIO_PREFS
  const name = typeof r.ownName === 'string' ? r.ownName.trim().slice(0, NAME_MAX) : ''
  return {
    preferred: r.preferred === 'own' ? 'own' : 'librivox',
    ownFolder: folder(r.ownFolder),
    ownName: name || D.ownName,
    librivoxFolder: folder(r.librivoxFolder),
    speed: (AUDIO_SPEEDS as readonly unknown[]).includes(r.speed) ? (r.speed as AudioSpeed) : D.speed,
    autoContinue: typeof r.autoContinue === 'boolean' ? r.autoContinue : D.autoContinue,
  }
}

export const nextSpeed = (s: AudioSpeed): AudioSpeed => AUDIO_SPEEDS[(AUDIO_SPEEDS.indexOf(s) + 1) % AUDIO_SPEEDS.length]

export const chapterKey = (c: ChapterRef) => `${bookById(c.bookId).osis} ${c.chapter}`

export function parseChapterKey(key: string): ChapterRef | null {
  const m = /^(\S+) (\d+)$/.exec(key)
  const book = m ? BOOKS.find(b => b.osis === m[1]) : undefined
  if (!m || !book) return null
  const chapter = Number(m[2])
  return chapter >= 1 && chapter <= book.chapters ? { bookId: book.id, chapter } : null
}

const squash = (s: string) => s.toLowerCase().replace(/[\s._-]+/g, '')

// Spellings found in recordings that the reference parser does not need.
const EXTRA_NAMES: [string, string][] = [['phillipians', 'Phil']]

const BOOK_NAMES = new Map<string, Book>()
for (const b of BOOKS) for (const n of [b.name, b.abbrev3, b.osis, ...b.aliases]) BOOK_NAMES.set(squash(n), b)
for (const [n, osis] of EXTRA_NAMES) BOOK_NAMES.set(n, BOOKS.find(b => b.osis === osis)!)

/** A book by its full name, code or a known alias, ignoring case and spaces. */
export const findBook = (text: string): Book | null => BOOK_NAMES.get(squash(text)) ?? null

/** The chapter a recording's file name stands for, e.g. "Psalm 001.mp3" or "Jude.mp3"; null if none. */
export function matchChapterFile(name: string): ChapterRef | null {
  const m = /^(.+)\.mp3$/i.exec(name)
  if (!m) return null
  // A book-order prefix such as "01-" or "44_" (two or three digits, so "1 John" keeps its 1).
  const base = m[1].trim().replace(/^\d{2,3}[\s._-]+/, '')
  const parts = /^(.+?)[\s._-]*(\d+)?$/.exec(base)
  const book = parts ? findBook(parts[1]) : null
  if (!parts || !book) return null
  if (parts[2] === undefined) return book.chapters === 1 ? { bookId: book.id, chapter: 1 } : null
  const chapter = Number(parts[2])
  return chapter >= 1 && chapter <= book.chapters ? { bookId: book.id, chapter } : null
}

export interface RecordingScan {
  /** Chapter key to file name. */
  files: Map<string, string>
  /** .mp3 files that are not a chapter. */
  unmatched: string[]
  /** Later files for a chapter that already has one; they are not played. */
  duplicates: string[]
}

/** Sorts a folder's file names into chapters. Files that are not .mp3 are ignored. */
export function scanRecordings(names: string[]): RecordingScan {
  const scan: RecordingScan = { files: new Map(), unmatched: [], duplicates: [] }
  for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
    if (!/\.mp3$/i.test(name)) continue
    const c = matchChapterFile(name)
    if (!c) scan.unmatched.push(name)
    else if (scan.files.has(chapterKey(c))) scan.duplicates.push(name)
    else scan.files.set(chapterKey(c), name)
  }
  return scan
}

export interface SourceChoice {
  source: AudioSource
  /** The preferred voice has no recording of this chapter. */
  filling: boolean
}

const otherSource = (s: AudioSource): AudioSource => (s === 'own' ? 'librivox' : 'own')

export function pickSource(
  chapter: ChapterRef,
  preferred: AudioSource,
  have: Record<AudioSource, ReadonlySet<string>>,
): SourceChoice | null {
  const key = chapterKey(chapter)
  if (have[preferred].has(key)) return { source: preferred, filling: false }
  if (have[otherSource(preferred)].has(key)) return { source: otherSource(preferred), filling: true }
  return null
}

export const voiceName = (source: AudioSource, prefs: AudioPrefs) => (source === 'own' ? prefs.ownName : 'LibriVox')

/** "Scourby", or "LibriVox (no Scourby for Acts)" when filling a gap. */
export function voiceText(choice: SourceChoice, prefs: AudioPrefs, chapter: ChapterRef): string {
  const name = voiceName(choice.source, prefs)
  if (!choice.filling) return name
  return `${name} (no ${voiceName(otherSource(choice.source), prefs)} for ${bookById(chapter.bookId).name})`
}

const count = (n: number) => n.toLocaleString('en-US')

/** "1,161 chapters found. Missing: Acts" */
export function coverageSummary(keys: ReadonlySet<string>): string {
  if (keys.size === 0) return 'No chapters found.'
  if (keys.size === TOTAL_CHAPTERS) return `All ${count(TOTAL_CHAPTERS)} chapters found.`
  const missing: string[] = []
  for (const b of BOOKS) {
    let n = 0
    for (let c = 1; c <= b.chapters; c++) if (!keys.has(`${b.osis} ${c}`)) n++
    if (n === b.chapters) missing.push(b.name)
    else if (n > 0) missing.push(`${b.name} (${n} ${n === 1 ? 'chapter' : 'chapters'})`)
  }
  return `${count(keys.size)} ${keys.size === 1 ? 'chapter' : 'chapters'} found. Missing: ${missing.join(', ')}`
}

export const audioUrl = (source: AudioSource, file: string) => `bible-audio://${source}/${encodeURIComponent(file)}`

/** One stretch of one file. end null: to the end of the file. */
export interface AudioPart {
  url: string
  start: number
  end: number | null
}

/** What plays for a chapter. */
export interface ChapterAudio {
  source: AudioSource
  filling: boolean
  /** e.g. "Scourby" or "LibriVox (no Scourby for Acts)". */
  voice: string
  parts: AudioPart[]
}

export type DownloadState =
  | { kind: 'idle' }
  | { kind: 'running'; filesDone: number; filesTotal: number; bytesDone: number; bytesTotal: number }
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }

/** Everything the Audio settings window and the player bar need to know. */
export interface AudioState {
  prefs: AudioPrefs
  /** Where LibriVox goes when no folder has been chosen. */
  defaultLibrivoxFolder: string
  own: { count: number; summary: string; unmatched: string[]; duplicates: string[] }
  librivox: { count: number; ready: boolean; totalBytes: number }
  download: DownloadState
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/shared/audio.test.ts`
Expected: PASS. Then `npm run typecheck`: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/shared/audio.ts tests/shared/audio.test.ts
git commit -m "feat: audio rules: file names, voices, settings"
```

---

### Task 2: The LibriVox file list and the timing checks

**Files:**
- Create: `src/shared/audioTimings.ts`
- Create: `data/lib/audio/sections.ts`
- Create: `data/import-librivox-list.ts`
- Create: `scripts/check-audio.ts`
- Create: `resources/audio/librivox-files.json` (generated by the script in this task)
- Modify: `package.json` (scripts `import-librivox-list`, `check-audio`)
- Test: `tests/shared/audioTimings.test.ts`, `tests/data/librivoxSections.test.ts`

**Interfaces:**
- Consumes: `chapterKey`, `parseChapterKey`, `findBook` from Task 1.
- Produces: `LibrivoxFile { name: string; size: number; title: string; chapters: string[] }`, `LibrivoxList { item: string; files: LibrivoxFile[] }`, `TimingPart { file: string; start: number; end: number }`, `TimingTable { source: string; chapters: Record<string, TimingPart[]> }`, `TIMING_SOURCE = 'librivox-10501'`, `SPLIT_CHAPTERS = ['Deut 25', 'Acts 10']`, `allChapterKeys(): string[]`, `checkLibrivoxList(list): string[]`, `checkTimings(table, list): string[]` (both return problems; `[]` means good); `parseSectionTitle(title): string[] | null`.

- [ ] **Step 1: Write the failing tests**

`tests/data/librivoxSections.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { parseSectionTitle } from '../../data/lib/audio/sections'

describe('parseSectionTitle', () => {
  it('reads the titles LibriVox uses', () => {
    expect(parseSectionTitle('Genesis Ch. 1 - 14')).toEqual(Array.from({ length: 14 }, (_, i) => `Gen ${i + 1}`))
    expect(parseSectionTitle('Psalms 138 - 150')).toHaveLength(13)
    expect(parseSectionTitle('Phillipians Ch. 1 - 4')).toEqual(['Phil 1', 'Phil 2', 'Phil 3', 'Phil 4'])
    expect(parseSectionTitle('Nahum Ch. 1- 3')).toEqual(['Nah 1', 'Nah 2', 'Nah 3'])
    expect(parseSectionTitle('Revelation Ch.1 - 17')).toHaveLength(17)
    expect(parseSectionTitle('Deuteronomy Ch.12 - 25')![0]).toBe('Deut 12')
    expect(parseSectionTitle('Obadiah Ch. 1')).toEqual(['Obad 1'])
    expect(parseSectionTitle('1 Kings Ch. 22')).toEqual(['1Kgs 22'])
  })

  it('refuses what it cannot read', () => {
    expect(parseSectionTitle('Introduction')).toBeNull()
    expect(parseSectionTitle('Genesis Ch. 49 - 51')).toBeNull()
    expect(parseSectionTitle('Genesis Ch. 5 - 3')).toBeNull()
  })
})
```

`tests/shared/audioTimings.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { allChapterKeys, checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../../src/shared/audioTimings'

const KEYS = allChapterKeys()

/** A list shaped like the real one: one file per book, with Deut 25 and Acts 10 split across files. */
function sampleList(): LibrivoxList {
  const files: LibrivoxList['files'] = []
  let current: string[] = []
  let book = ''
  for (const key of KEYS) {
    const b = key.split(' ')[0]
    if (b !== book && current.length) {
      files.push({ name: '', size: 1, title: '', chapters: current })
      current = []
    }
    book = b
    current.push(key)
    if (key === 'Deut 25' || key === 'Acts 10') {
      files.push({ name: '', size: 1, title: '', chapters: current })
      current = [key]
    }
  }
  files.push({ name: '', size: 1, title: '', chapters: current })
  files.forEach((f, i) => (f.name = `bible_${String(i + 1).padStart(3, '0')}_kjv_64kb.mp3`))
  return { item: 'bible_kjv_complete_2001_librivox', files }
}

/** Timings that fit the list: every chapter 100 s long, back to back. */
function sampleTimings(list: LibrivoxList): TimingTable {
  const chapters: TimingTable['chapters'] = {}
  for (const f of list.files) f.chapters.forEach((key, i) => (chapters[key] ??= []).push({ file: f.name, start: i * 100, end: i * 100 + 100 }))
  return { source: 'librivox-10501', chapters }
}

describe('allChapterKeys', () => {
  it('lists the 1,189 chapters in Bible order', () => {
    expect(KEYS).toHaveLength(1189)
    expect(KEYS[0]).toBe('Gen 1')
    expect(KEYS.at(-1)).toBe('Rev 22')
  })
})

describe('checkLibrivoxList', () => {
  it('passes a complete list', () => {
    expect(checkLibrivoxList(sampleList())).toEqual([])
  })

  it('finds a missing chapter, a bad name, a bad size and an unexpected split', () => {
    const list = sampleList()
    list.files[0].chapters = list.files[0].chapters.filter(k => k !== 'Gen 7')
    list.files[1].name = 'other.mp3'
    list.files[2].size = 0
    list.files[3].chapters.push('Num 1')
    const problems = checkLibrivoxList(list)
    expect(problems.some(p => p.includes('Gen 7'))).toBe(true)
    expect(problems.some(p => p.includes('other.mp3'))).toBe(true)
    expect(problems.some(p => p.includes('size'))).toBe(true)
    expect(problems.some(p => p.includes('Num 1'))).toBe(true)
  })
})

describe('checkTimings', () => {
  const list = sampleList()

  it('passes timings that fit the list', () => {
    expect(checkTimings(sampleTimings(list), list)).toEqual([])
  })

  it('finds a missing chapter', () => {
    const t = sampleTimings(list)
    delete t.chapters['Ruth 2']
    expect(checkTimings(t, list).join('\n')).toContain('Ruth 2')
  })

  it('finds parts out of order, overlapping, or ending before they start', () => {
    const t = sampleTimings(list)
    t.chapters['Gen 2'][0].start = 250
    t.chapters['Gen 3'][0].end = 150
    const out = checkTimings(t, list).join('\n')
    expect(out).toContain('Gen 2')
    expect(out).toContain('Gen 3')
  })

  it('finds an unknown file, a wrong source, and a split that should not be', () => {
    const t = sampleTimings(list)
    t.source = 'other'
    t.chapters['Exod 1'] = [{ file: 'nope.mp3', start: 0, end: 10 }]
    t.chapters['Lev 1'].push({ file: list.files[2].name, start: 0, end: 1 })
    const out = checkTimings(t, list).join('\n')
    expect(out).toContain('source')
    expect(out).toContain('nope.mp3')
    expect(out).toContain('Lev 1')
  })

  it('needs both parts of a split chapter', () => {
    const t = sampleTimings(list)
    t.chapters['Acts 10'] = t.chapters['Acts 10'].slice(0, 1)
    expect(checkTimings(t, list).join('\n')).toContain('Acts 10')
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/audioTimings.test.ts tests/data/librivoxSections.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Write `src/shared/audioTimings.ts`**

```ts
import { BOOKS } from './books'

/** One LibriVox file: several chapters read one after another. */
export interface LibrivoxFile {
  name: string
  size: number
  /** LibriVox's section title, e.g. "Genesis Ch. 1 - 14". */
  title: string
  /** The chapters it holds, in order, as chapter keys. */
  chapters: string[]
}

export interface LibrivoxList {
  /** The Internet Archive item the files are downloaded from. */
  item: string
  files: LibrivoxFile[]
}

/** Where a chapter (or the part of one in this file) is, in seconds. */
export interface TimingPart {
  file: string
  start: number
  end: number
}

export interface TimingTable {
  source: string
  chapters: Record<string, TimingPart[]>
}

export const TIMING_SOURCE = 'librivox-10501'
/** The only chapters that run across two files. */
export const SPLIT_CHAPTERS = ['Deut 25', 'Acts 10']
const FILE_NAME = /^bible_\d{3}_kjv_64kb\.mp3$/

export const allChapterKeys = (): string[] =>
  BOOKS.flatMap(b => Array.from({ length: b.chapters }, (_, i) => `${b.osis} ${i + 1}`))

/** Problems with the file list; [] when every chapter is in exactly one file, or two for the split ones. */
export function checkLibrivoxList(list: LibrivoxList): string[] {
  const problems: string[] = []
  const all = allChapterKeys()
  const known = new Set(all)
  const seen: string[] = []
  list.files.forEach((f, i) => {
    if (!FILE_NAME.test(f.name)) problems.push(`${f.name}: not a LibriVox file name`)
    if (!Number.isInteger(f.size) || f.size <= 0) problems.push(`${f.name}: bad size ${f.size}`)
    if (f.chapters.length === 0) problems.push(`${f.name}: no chapters`)
    f.chapters.forEach((key, n) => {
      if (!known.has(key)) problems.push(`${f.name}: unknown chapter ${key}`)
      // A chapter carried over from the previous file is listed again; count it once.
      const carried = n === 0 && i > 0 && list.files[i - 1].chapters.at(-1) === key
      if (carried && !SPLIT_CHAPTERS.includes(key)) problems.push(`${key}: split across files, which is not expected`)
      if (!carried) seen.push(key)
    })
  })
  const wanted = all.join('|')
  if (seen.join('|') !== wanted) {
    const have = new Set(seen)
    for (const key of all) if (!have.has(key)) problems.push(`${key}: in no file`)
    const counted = new Map<string, number>()
    for (const key of seen) counted.set(key, (counted.get(key) ?? 0) + 1)
    for (const [key, n] of counted) if (n > 1) problems.push(`${key}: in more than one file`)
    if (problems.length === 0) problems.push('The chapters are not in Bible order')
  }
  return problems
}

/** Problems with the timing table against the file list; [] when it can be shipped. */
export function checkTimings(table: TimingTable, list: LibrivoxList): string[] {
  const problems: string[] = []
  if (table.source !== TIMING_SOURCE) problems.push(`source is "${table.source}", expected "${TIMING_SOURCE}"`)
  const files = new Map(list.files.map(f => [f.name, f]))
  const byFile = new Map<string, { key: string; part: TimingPart }[]>()
  for (const key of allChapterKeys()) {
    const parts = table.chapters[key]
    if (!Array.isArray(parts) || parts.length === 0) {
      problems.push(`${key}: missing`)
      continue
    }
    const want = SPLIT_CHAPTERS.includes(key) ? 2 : 1
    if (parts.length !== want) problems.push(`${key}: has ${parts.length} parts, expected ${want}`)
    for (const part of parts) {
      if (!files.has(part.file)) problems.push(`${key}: unknown file ${part.file}`)
      if (!Number.isFinite(part.start) || !Number.isFinite(part.end) || part.start < 0 || part.end <= part.start) {
        problems.push(`${key}: bad times ${part.start}–${part.end}`)
      }
      const inFile = byFile.get(part.file) ?? []
      inFile.push({ key, part })
      byFile.set(part.file, inFile)
    }
  }
  for (const f of list.files) {
    const found = (byFile.get(f.name) ?? []).sort((a, b) => a.part.start - b.part.start)
    const order = found.map(x => x.key)
    if (order.join('|') !== f.chapters.join('|')) {
      problems.push(`${f.name}: chapters ${order.join(', ') || 'none'} do not match ${f.chapters.join(', ')}`)
    }
    for (let i = 1; i < found.length; i++) {
      if (found[i].part.start < found[i - 1].part.end - 0.001) problems.push(`${found[i].key}: overlaps ${found[i - 1].key} in ${f.name}`)
    }
  }
  return problems
}
```

- [ ] **Step 4: Write `data/lib/audio/sections.ts`**

```ts
import { chapterKey, findBook } from '../../../src/shared/audio'

/** The chapter keys in a LibriVox section title such as "Genesis Ch. 1 - 14" or "Psalms 33 - 57"; null if unreadable. */
export function parseSectionTitle(title: string): string[] | null {
  const m = /^(.+?)\s+(?:Ch\.\s*)?(\d+)(?:\s*-\s*(\d+))?$/.exec(title.trim())
  const book = m ? findBook(m[1]) : null
  if (!m || !book) return null
  const from = Number(m[2])
  const to = m[3] === undefined ? from : Number(m[3])
  if (from < 1 || to < from || to > book.chapters) return null
  return Array.from({ length: to - from + 1 }, (_, i) => chapterKey({ bookId: book.id, chapter: from + i }))
}
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test -- tests/shared/audioTimings.test.ts tests/data/librivoxSections.test.ts`
Expected: PASS.

- [ ] **Step 6: Write `data/import-librivox-list.ts`**

```ts
// Writes resources/audio/librivox-files.json: the 127 LibriVox files, their sizes and the chapters in each.
import { mkdirSync, writeFileSync } from 'node:fs'
import { checkLibrivoxList, type LibrivoxList } from '../src/shared/audioTimings'
import { parseSectionTitle } from './lib/audio/sections'

const PROJECT = 10501
const ITEM = 'bible_kjv_complete_2001_librivox'
const HEADERS = { 'User-Agent': 'audio-import-script/1.0' }

interface Section { section_number: string; title: string; listen_url: string }

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return (await res.json()) as T
}

async function main() {
  const book = await getJson<{ books: { sections: Section[] }[] }>(
    `https://librivox.org/api/feed/audiobooks/?id=${PROJECT}&format=json&extended=1`,
  )
  const meta = await getJson<{ files: { name: string; size: string }[] }>(`https://archive.org/metadata/${ITEM}`)
  const sizes = new Map(meta.files.map(f => [f.name, Number(f.size)]))
  const sections = [...book.books[0].sections].sort((a, b) => Number(a.section_number) - Number(b.section_number))
  const list: LibrivoxList = {
    item: ITEM,
    files: sections.map(s => {
      const name = decodeURIComponent(s.listen_url.split('/').at(-1)!)
      const chapters = parseSectionTitle(s.title)
      if (!chapters) throw new Error(`Cannot read the section title "${s.title}"`)
      return { name, size: sizes.get(name) ?? 0, title: s.title, chapters }
    }),
  }
  const problems = checkLibrivoxList(list)
  if (problems.length > 0) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  mkdirSync('resources/audio', { recursive: true })
  writeFileSync('resources/audio/librivox-files.json', JSON.stringify(list, null, 1) + '\n')
  const bytes = list.files.reduce((n, f) => n + f.size, 0)
  console.log(`Wrote ${list.files.length} files, ${bytes.toLocaleString('en-US')} bytes.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
```

- [ ] **Step 7: Write `scripts/check-audio.ts`**

```ts
// Run before building an installer: the LibriVox list and the chapter timing table must both pass their checks.
import { readFileSync } from 'node:fs'
import { checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../src/shared/audioTimings'

function read<T>(path: string, fix: string): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    console.error(`Cannot read ${path}. Run: ${fix}`)
    process.exit(1)
  }
}

const list = read<LibrivoxList>('resources/audio/librivox-files.json', 'npm run import-librivox-list')
const timings = read<TimingTable>('resources/audio/librivox-timings.json', 'npm run import-audio-timings')
const problems = [...checkLibrivoxList(list), ...checkTimings(timings, list)]
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`Audio timings are good: ${Object.keys(timings.chapters).length} chapters in ${list.files.length} files.`)
```

- [ ] **Step 8: Add the scripts to `package.json`** (after `"check-maps"`)

```json
    "import-librivox-list": "esbuild data/import-librivox-list.ts --bundle --platform=node --format=cjs --outfile=out/import-librivox-list.cjs && node out/import-librivox-list.cjs",
    "check-audio": "esbuild scripts/check-audio.ts --bundle --platform=node --format=cjs --outfile=out/check-audio.cjs && node out/check-audio.cjs",
```

- [ ] **Step 9: Generate the list**

Run: `npm run import-librivox-list`
Expected: `Wrote 127 files, 2,904,936,924 bytes.` and `resources/audio/librivox-files.json` exists. Its file 018 ends with `Deut 25` and 019 starts with it; 102 ends with `Acts 10` and 103 starts with it. (These are two small public JSON reads from librivox.org and archive.org; no audio is downloaded.)

Run: `npm run check-audio`
Expected: it fails with `Cannot read resources/audio/librivox-timings.json. Run: npm run import-audio-timings` (the table comes in Task 11).

- [ ] **Step 10: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add src/shared/audioTimings.ts data/lib/audio/sections.ts data/import-librivox-list.ts scripts/check-audio.ts resources/audio/librivox-files.json package.json tests/shared/audioTimings.test.ts tests/data/librivoxSections.test.ts
git commit -m "feat: LibriVox file list and audio timing checks"
```

---

### Task 3: The downloader

**Files:**
- Create: `src/main/audio/librivoxDownload.ts`
- Test: `tests/main/librivoxDownload.test.ts`

**Interfaces:**
- Produces: `DownloadFile { name: string; size: number }`, `DownloadProgress { filesDone; filesTotal; bytesDone; bytesTotal }` (numbers), `DownloadResult = { kind: 'done' } | { kind: 'canceled' } | { kind: 'error'; message: string } | { kind: 'no-space'; needed: number; free: number }`, `DownloadOptions`, `SPACE_MARGIN`, `downloadFiles(o: DownloadOptions): Promise<DownloadResult>`, `removePartFiles(folder: string): Promise<void>`. It must not import `electron` (the Task 4 developer script uses it too).

- [ ] **Step 1: Write the failing tests**

`tests/main/librivoxDownload.test.ts`:

```ts
import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { downloadFiles, removePartFiles, SPACE_MARGIN, type DownloadOptions } from '../../src/main/audio/librivoxDownload'

const A = Buffer.alloc(3000, 'a')
const B = Buffer.alloc(5000, 'b')
const FILES = [
  { name: 'bible_001_kjv_64kb.mp3', size: A.length },
  { name: 'bible_002_kjv_64kb.mp3', size: B.length },
]
const BODIES: Record<string, Buffer> = { [FILES[0].name]: A, [FILES[1].name]: B }

let server: Server | null = null
/** Requests seen, and how the server should answer: 'ok', 'fail' (500), 'short' (too few bytes), 'stall'. */
let seen: string[] = []
let plan: Record<string, ('ok' | 'fail' | 'short' | 'stall')[]> = {}

async function start(): Promise<string> {
  server = createServer((req, res) => {
    const name = decodeURIComponent(req.url!.slice(1))
    seen.push(name)
    const how = plan[name]?.shift() ?? 'ok'
    const body = BODIES[name]
    if (!body || how === 'fail') {
      res.writeHead(500).end()
      return
    }
    res.writeHead(200, { 'Content-Length': how === 'short' ? 10 : body.length })
    if (how === 'short') res.end(body.subarray(0, 10))
    else if (how === 'stall') res.write(body.subarray(0, 100))
    else res.end(body)
  })
  await new Promise<void>(r => server!.listen(0, '127.0.0.1', r))
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`
}

afterEach(async () => {
  server?.closeAllConnections()
  await new Promise(r => (server ? server.close(r) : r(undefined)))
  server = null
  seen = []
  plan = {}
})

const folder = () => mkdtempSync(join(tmpdir(), 'audio-'))

async function run(extra: Partial<DownloadOptions> = {}) {
  const dir = extra.folder ?? folder()
  const progress: number[] = []
  const result = await downloadFiles({
    baseUrl: await start(),
    folder: dir,
    files: FILES,
    onProgress: p => progress.push(p.bytesDone),
    freeBytes: async () => 10 ** 12,
    retryDelaysMs: [0, 0, 0],
    progressEveryMs: 0,
    ...extra,
  })
  return { dir, result, progress }
}

describe('downloadFiles', () => {
  it('downloads every file and reports progress', async () => {
    const { dir, result, progress } = await run()
    expect(result).toEqual({ kind: 'done' })
    expect(readFileSync(join(dir, FILES[0].name))).toEqual(A)
    expect(readFileSync(join(dir, FILES[1].name))).toEqual(B)
    expect(progress.at(-1)).toBe(A.length + B.length)
    expect(readdirSync(dir).sort()).toEqual(FILES.map(f => f.name))
  })

  it('skips finished files and deletes leftover part files', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), A)
    writeFileSync(join(dir, `${FILES[1].name}.part`), 'half')
    const { result } = await run({ folder: dir })
    expect(result).toEqual({ kind: 'done' })
    expect(seen).toEqual([FILES[1].name])
    expect(readdirSync(dir).sort()).toEqual(FILES.map(f => f.name))
  })

  it('downloads again a file of the wrong size', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), 'short')
    await run({ folder: dir })
    expect(seen).toEqual([FILES[0].name, FILES[1].name])
    expect(readFileSync(join(dir, FILES[0].name))).toEqual(A)
  })

  it('retries a failed file, then carries on', async () => {
    plan[FILES[0].name] = ['fail', 'short']
    const { result } = await run()
    expect(result).toEqual({ kind: 'done' })
    expect(seen.filter(n => n === FILES[0].name)).toHaveLength(3)
  })

  it('gives up after three retries and keeps the files already finished', async () => {
    plan[FILES[1].name] = ['fail', 'fail', 'fail', 'fail']
    const { dir, result } = await run()
    expect(result.kind).toBe('error')
    expect((result as { message: string }).message).toContain(FILES[1].name)
    expect(seen.filter(n => n === FILES[1].name)).toHaveLength(4)
    expect(readdirSync(dir)).toEqual([FILES[0].name])
  })

  it('stops when cancelled and leaves no part file', async () => {
    plan[FILES[0].name] = ['stall']
    const abort = new AbortController()
    const dir = folder()
    const pending = run({ folder: dir, signal: abort.signal, onProgress: p => p.bytesDone > 0 && abort.abort() })
    const { result } = await pending
    expect(result).toEqual({ kind: 'canceled' })
    expect(readdirSync(dir)).toEqual([])
  })

  it('does not start without room for the missing files', async () => {
    const dir = folder()
    writeFileSync(join(dir, FILES[0].name), A)
    const { result } = await run({ folder: dir, freeBytes: async () => 1000 })
    expect(result).toEqual({ kind: 'no-space', needed: B.length + SPACE_MARGIN, free: 1000 })
    expect(seen).toEqual([])
  })

  it('creates the folder', async () => {
    const dir = join(folder(), 'new', 'place')
    const { result } = await run({ folder: dir })
    expect(result).toEqual({ kind: 'done' })
    expect(existsSync(join(dir, FILES[1].name))).toBe(true)
  })
})

describe('removePartFiles', () => {
  it('deletes only part files, and ignores a missing folder', async () => {
    const dir = folder()
    writeFileSync(join(dir, 'a.mp3.part'), 'x')
    writeFileSync(join(dir, 'a.mp3'), 'x')
    await removePartFiles(dir)
    expect(readdirSync(dir)).toEqual(['a.mp3'])
    await expect(removePartFiles(join(dir, 'missing'))).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/main/librivoxDownload.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Write `src/main/audio/librivoxDownload.ts`**

```ts
// Downloads a list of files into a folder, one at a time. No Electron here: the timing script uses it too.
import { createWriteStream } from 'node:fs'
import { mkdir, readdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'

export interface DownloadFile {
  name: string
  size: number
}

export interface DownloadProgress {
  filesDone: number
  filesTotal: number
  bytesDone: number
  bytesTotal: number
}

export type DownloadResult =
  | { kind: 'done' }
  | { kind: 'canceled' }
  | { kind: 'error'; message: string }
  | { kind: 'no-space'; needed: number; free: number }

export interface DownloadOptions {
  /** Files are fetched from `${baseUrl}/${name}`. */
  baseUrl: string
  folder: string
  files: DownloadFile[]
  onProgress(p: DownloadProgress): void
  signal?: AbortSignal
  /** Free bytes on the folder's drive; defaults to asking the disk. */
  freeBytes?(folder: string): Promise<number>
  /** Waits before each retry of a failed file; its length is the number of retries. */
  retryDelaysMs?: number[]
  /** Least time between progress reports (finishing a file always reports). */
  progressEveryMs?: number
  fetchImpl?: typeof fetch
  userAgent?: string
}

/** Room kept free on the drive beyond the files themselves. */
export const SPACE_MARGIN = 100 * 1024 * 1024
const PART = '.part'

async function sizeOf(path: string): Promise<number | null> {
  try {
    const s = await stat(path)
    return s.isFile() ? s.size : null
  } catch {
    return null
  }
}

/** Deletes unfinished downloads left by a cut-off run. */
export async function removePartFiles(folder: string): Promise<void> {
  let names: string[]
  try {
    names = await readdir(folder)
  } catch {
    return
  }
  await Promise.all(names.filter(n => n.endsWith(PART)).map(n => rm(join(folder, n), { force: true })))
}

async function diskFree(folder: string): Promise<number> {
  const s = await statfs(folder)
  return s.bavail * s.bsize
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('canceled'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('canceled'))
    }, { once: true })
  })
}

export async function downloadFiles(o: DownloadOptions): Promise<DownloadResult> {
  const fetchImpl = o.fetchImpl ?? fetch
  const delays = o.retryDelaysMs ?? [5000, 20000, 60000]
  const every = o.progressEveryMs ?? 500
  await mkdir(o.folder, { recursive: true })
  await removePartFiles(o.folder)

  const sizes = await Promise.all(o.files.map(f => sizeOf(join(o.folder, f.name))))
  const done = o.files.map((f, i) => sizes[i] === f.size)
  const p: DownloadProgress = {
    filesDone: done.filter(Boolean).length,
    filesTotal: o.files.length,
    bytesDone: o.files.reduce((n, f, i) => n + (done[i] ? f.size : 0), 0),
    bytesTotal: o.files.reduce((n, f) => n + f.size, 0),
  }
  const missing = p.bytesTotal - p.bytesDone
  if (missing > 0) {
    const free = await (o.freeBytes ?? diskFree)(o.folder)
    if (free < missing + SPACE_MARGIN) return { kind: 'no-space', needed: missing + SPACE_MARGIN, free }
  }

  let last = 0
  const report = (force = false) => {
    const now = Date.now()
    if (!force && now - last < every) return
    last = now
    o.onProgress({ ...p })
  }
  report(true)

  const fetchOne = async (f: DownloadFile) => {
    const part = join(o.folder, f.name + PART)
    const res = await fetchImpl(`${o.baseUrl}/${encodeURIComponent(f.name)}`, {
      signal: o.signal,
      headers: { 'User-Agent': o.userAgent ?? 'audio-download/1.0' },
    })
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    let got = 0
    const count = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        got += chunk.length
        p.bytesDone += chunk.length
        report()
        cb(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream), count, createWriteStream(part), { signal: o.signal })
    if (got !== f.size) throw new Error(`expected ${f.size} bytes, got ${got}`)
    await rename(part, join(o.folder, f.name))
  }

  for (const [i, f] of o.files.entries()) {
    if (done[i]) continue
    for (let attempt = 0; ; attempt++) {
      if (o.signal?.aborted) return { kind: 'canceled' }
      const before = p.bytesDone
      try {
        await fetchOne(f)
        break
      } catch (e) {
        p.bytesDone = before
        await rm(join(o.folder, f.name + PART), { force: true })
        if (o.signal?.aborted) return { kind: 'canceled' }
        if (attempt >= delays.length) return { kind: 'error', message: `Could not download ${f.name}: ${(e as Error).message}` }
        try {
          await sleep(delays[attempt], o.signal)
        } catch {
          return { kind: 'canceled' }
        }
      }
    }
    p.filesDone++
    report(true)
  }
  return { kind: 'done' }
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/main/librivoxDownload.test.ts`
Expected: PASS. Then `npm run typecheck`.

- [ ] **Step 5: Commit**

```bash
git add src/main/audio/librivoxDownload.ts tests/main/librivoxDownload.test.ts
git commit -m "feat: resumable LibriVox downloader"
```

---
### Task 4: Finding chapter starts (the developer timing script)

**Files:**
- Create: `data/lib/audio/findChapters.ts`
- Create: `data/audio/transcribe.py`
- Create: `data/audio/timing-fixes.json`
- Create: `data/import-audio-timings.ts`
- Modify: `package.json` (script `import-audio-timings`)
- Test: `tests/data/findChapters.test.ts`

**Interfaces:**
- Consumes: `LibrivoxFile`, `LibrivoxList`, `TimingPart`, `TimingTable`, `TIMING_SOURCE`, `allChapterKeys`, `checkTimings` (Task 2); `parseChapterKey` (Task 1); `downloadFiles` (Task 3).
- Produces: `Word { word: string; start: number; end: number }`, `Transcript { duration: number; words: Word[] }`, `numberAt(tokens: string[], i: number): { value: number; length: number } | null`, `findChapterParts(t: Transcript, file: LibrivoxFile, continued: boolean): { parts: Record<string, TimingPart>; problems: string[] }`, `LEAD = 0.3`.

This task writes and tests the code only. Running it for real (installing Whisper, downloading 2.9 GB, hours of transcription) is Task 11, with the user's agreement.

- [ ] **Step 1: Write the failing tests**

`tests/data/findChapters.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { findChapterParts, LEAD, numberAt, type Transcript } from '../../data/lib/audio/findChapters'
import type { LibrivoxFile } from '../../src/shared/audioTimings'

/** Words one second apart, starting at `from`; the file ends a second after the last word. */
function transcript(text: string, from = 0): Transcript {
  const words = text.split(' ').map((word, i) => ({ word, start: from + i, end: from + i + 0.8 }))
  return { duration: from + words.length + 1, words }
}

const file = (chapters: string[]): LibrivoxFile => ({ name: 'bible_001_kjv_64kb.mp3', size: 1, title: '', chapters })
const at = (t: Transcript, word: string, nth = 0) => t.words.filter(w => w.word === word)[nth].start

describe('numberAt', () => {
  const n = (text: string) => numberAt(text.split(' '), 0)
  it('reads digits and number words', () => {
    expect(n('15')).toEqual({ value: 15, length: 1 })
    expect(n('fifteen')).toEqual({ value: 15, length: 1 })
    expect(n('twenty five')).toEqual({ value: 25, length: 2 })
    expect(n('one hundred and nineteen')).toEqual({ value: 119, length: 4 })
    expect(n('one hundred fifty')).toEqual({ value: 150, length: 3 })
    expect(n('forty')).toEqual({ value: 40, length: 1 })
    expect(n('and')).toBeNull()
  })
})

describe('findChapterParts', () => {
  it('finds each announcement and ends each chapter where the next begins', () => {
    const t = transcript(
      'Section 1 of the Bible. This is a LibriVox recording. Genesis Chapter 1. In the beginning God created. ' +
        'Chapter 2. Thus the heavens. Chapter three. And the serpent. End of section 1.',
    )
    const { parts, problems } = findChapterParts(t, file(['Gen 1', 'Gen 2', 'Gen 3']), false)
    expect(problems).toEqual([])
    expect(parts['Gen 1'].start).toBeCloseTo(at(t, 'Chapter') - LEAD, 1)
    expect(parts['Gen 1'].end).toBe(parts['Gen 2'].start)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
    expect(parts['Gen 3'].start).toBeCloseTo(at(t, 'Chapter', 2) - LEAD, 1)
    // The last chapter stops before "End of section".
    expect(parts['Gen 3'].end).toBeCloseTo(at(t, 'End') - 0.2, 1)
    expect(parts['Gen 1'].file).toBe('bible_001_kjv_64kb.mp3')
  })

  it('reads "Psalm 23" and hyphenated numbers', () => {
    const t = transcript('Psalm twenty-two. My God. Psalm 23. The Lord is my shepherd.')
    const { parts, problems } = findChapterParts(t, file(['Ps 22', 'Ps 23']), false)
    expect(problems).toEqual([])
    expect(parts['Ps 23'].start).toBeCloseTo(at(t, 'Psalm', 1) - LEAD, 1)
    expect(parts['Ps 23'].end).toBe(t.duration)
  })

  it('uses the book name for a one-chapter book with no "chapter one"', () => {
    const t = transcript('This is a LibriVox recording. The Book of Obadiah. The vision of Obadiah.')
    const { parts } = findChapterParts(t, file(['Obad 1']), false)
    expect(parts['Obad 1'].start).toBeCloseTo(at(t, 'Obadiah.') - LEAD, 1)
  })

  it('starts a chapter carried over from the last file after the LibriVox notice', () => {
    const t = transcript('Section 19. This is a LibriVox recording. Please visit librivox.org. And it shall be. Chapter 26. And it shall be.')
    const { parts, problems } = findChapterParts(t, file(['Deut 25', 'Deut 26']), true)
    expect(problems).toEqual([])
    expect(parts['Deut 25'].start).toBeCloseTo(t.words.find(w => w.word === 'librivox.org.')!.end + 0.2, 1)
    expect(parts['Deut 26'].start).toBeCloseTo(at(t, 'Chapter') - LEAD, 1)
  })

  it('reports an announcement it cannot find', () => {
    const t = transcript('Chapter 1. Words. Chapter 3. Words.')
    const { problems } = findChapterParts(t, file(['Gen 1', 'Gen 2', 'Gen 3']), false)
    expect(problems).toEqual(['Gen 2: announcement not found in bible_001_kjv_64kb.mp3'])
  })

  it('ignores "chapter" with the wrong number', () => {
    const t = transcript('Chapter 1. As in chapter 9 before. Chapter 2. Words.')
    const { parts } = findChapterParts(t, file(['Gen 1', 'Gen 2']), false)
    expect(parts['Gen 2'].start).toBeCloseTo(at(t, 'Chapter', 1) - LEAD, 1)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/data/findChapters.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Write `data/lib/audio/findChapters.ts`**

```ts
import { parseChapterKey } from '../../../src/shared/audio'
import type { LibrivoxFile, TimingPart } from '../../../src/shared/audioTimings'
import { bookById } from '../../../src/shared/books'

export interface Word {
  word: string
  start: number
  end: number
}

export interface Transcript {
  duration: number
  words: Word[]
}

/** Playback starts this long before the announcement, so its first sound is not clipped. */
export const LEAD = 0.3
const ANNOUNCE = new Set(['chapter', 'psalm', 'psalms'])
/** How far into a file the LibriVox notice can reach, and how near the end "End of section" is looked for. */
const EDGE = 60

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
}
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }

/** A number written as digits or words starting at tokens[i], and how many tokens it used. */
export function numberAt(tokens: string[], i: number): { value: number; length: number } | null {
  const t = tokens[i]
  if (t === undefined) return null
  if (/^\d+$/.test(t)) return { value: Number(t), length: 1 }
  let j = i
  let value = 0
  let seen = false
  if (ONES[tokens[j]] !== undefined && tokens[j + 1] === 'hundred') {
    value = ONES[tokens[j]] * 100
    j += 2
    seen = true
    if (tokens[j] === 'and') j++
  }
  if (TENS[tokens[j]] !== undefined) {
    value += TENS[tokens[j]]
    j++
    seen = true
    const one = ONES[tokens[j]]
    if (one !== undefined && one > 0 && one < 10) {
      value += one
      j++
    }
  } else if (ONES[tokens[j]] !== undefined) {
    value += ONES[tokens[j]]
    j++
    seen = true
  }
  if (!seen) return null
  // "one hundred and" with nothing after: do not count the "and".
  if (tokens[j - 1] === 'and') j--
  return { value, length: j - i }
}

interface Token {
  text: string
  /** Index into the transcript's words. */
  word: number
}

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Lower-case tokens with punctuation removed; "twenty-five" becomes two tokens. */
function tokenize(words: Word[]): Token[] {
  return words.flatMap((w, word) =>
    w.word.split(/[-\s]+/).map(clean).filter(Boolean).map(text => ({ text, word })),
  )
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Just after the LibriVox notice ("… please visit librivox.org"); 0 when there is none. */
function afterNotice(t: Transcript, toks: Token[]): number {
  let last = -1
  for (const tok of toks) {
    if (t.words[tok.word].start > EDGE) break
    if (tok.text.includes('librivox')) last = tok.word
  }
  return last < 0 ? 0 : t.words[last].end + 0.2
}

/** Just before "End of section …" near the end of the file; the file's end when it is not found. */
function beforeEnd(t: Transcript, toks: Token[]): number {
  for (let i = toks.length - 3; i >= 0; i--) {
    const start = t.words[toks[i].word].start
    if (start < t.duration - EDGE) break
    if (toks[i].text === 'end' && toks[i + 1].text === 'of' && toks[i + 2].text === 'section') return Math.max(0, start - 0.2)
  }
  return t.duration
}

/**
 * Where each chapter in a LibriVox file starts and ends. `continued`: the file's first chapter began in the
 * previous file, so it has no announcement and starts after the LibriVox notice.
 */
export function findChapterParts(
  t: Transcript,
  file: LibrivoxFile,
  continued: boolean,
): { parts: Record<string, TimingPart>; problems: string[] } {
  const toks = tokenize(t.words)
  const texts = toks.map(x => x.text)
  const starts: { key: string; at: number }[] = []
  const problems: string[] = []
  let cursor = 0
  file.chapters.forEach((key, n) => {
    if (n === 0 && continued) {
      starts.push({ key, at: afterNotice(t, toks) })
      return
    }
    const ref = parseChapterKey(key)
    if (!ref) {
      problems.push(`${key}: not a chapter`)
      return
    }
    let found = -1
    for (let i = cursor; i < toks.length && found < 0; i++) {
      if (ANNOUNCE.has(texts[i]) && numberAt(texts, i + 1)?.value === ref.chapter) found = i
    }
    if (found < 0 && ref.chapter === 1) {
      const name = clean(bookById(ref.bookId).name.split(' ').at(-1)!)
      for (let i = cursor; i < toks.length && found < 0; i++) if (texts[i] === name) found = i
    }
    if (found < 0) {
      problems.push(`${key}: announcement not found in ${file.name}`)
      return
    }
    starts.push({ key, at: Math.max(0, t.words[toks[found].word].start - LEAD) })
    cursor = found + 1
  })
  const end = beforeEnd(t, toks)
  const parts: Record<string, TimingPart> = {}
  starts.forEach((s, i) => {
    parts[s.key] = { file: file.name, start: round1(s.at), end: round1(i + 1 < starts.length ? starts[i + 1].at : end) }
  })
  return { parts, problems }
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/data/findChapters.test.ts`
Expected: PASS.

- [ ] **Step 5: Write `data/audio/transcribe.py`**

```python
# Writes the words of one audio file, with their times, as JSON: {"duration": s, "words": [{"word", "start", "end"}]}.
# Usage: python transcribe.py <input.mp3> <output.json>   (model: WHISPER_MODEL, default small.en)
import json
import os
import sys

from faster_whisper import WhisperModel

src, out = sys.argv[1], sys.argv[2]
model = WhisperModel(os.environ.get('WHISPER_MODEL', 'small.en'), device='cpu', compute_type='int8')
segments, info = model.transcribe(src, language='en', word_timestamps=True, beam_size=1)
words = [
    {'word': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2)}
    for s in segments
    for w in (s.words or [])
]
tmp = out + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump({'duration': round(info.duration, 2), 'words': words}, f)
os.replace(tmp, out)
```

- [ ] **Step 6: Write `data/audio/timing-fixes.json`**

```json
{}
```

Hand corrections look like `{ "Acts 10": [{ "file": "bible_102_kjv_64kb.mp3", "start": 3712.0, "end": 3988.1 }, { "file": "bible_103_kjv_64kb.mp3", "start": 8.2, "end": 160.5 }] }`. A fix replaces all of a chapter's parts.

- [ ] **Step 7: Write `data/import-audio-timings.ts`**

```ts
// Builds resources/audio/librivox-timings.json: where each chapter starts in the LibriVox files.
// Needs the Python environment in data/source/audio/.venv with faster-whisper (see the message below).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { downloadFiles } from '../src/main/audio/librivoxDownload'
import { allChapterKeys, checkTimings, TIMING_SOURCE, type LibrivoxList, type TimingPart, type TimingTable } from '../src/shared/audioTimings'
import { findChapterParts, type Transcript } from './lib/audio/findChapters'

const SRC = join('data', 'source', 'audio')
const WORDS = join(SRC, 'words')
const PY = join(SRC, '.venv', 'Scripts', 'python.exe')
const gb = (n: number) => `${(n / 1e9).toFixed(2)} GB`

async function main() {
  const list = JSON.parse(readFileSync('resources/audio/librivox-files.json', 'utf8')) as LibrivoxList

  console.log('Downloading any missing LibriVox files…')
  const got = await downloadFiles({
    baseUrl: `https://archive.org/download/${list.item}`,
    folder: SRC,
    files: list.files,
    userAgent: 'audio-import-script/1.0',
    progressEveryMs: 2000,
    onProgress: p => console.log(`  ${p.filesDone}/${p.filesTotal} files, ${gb(p.bytesDone)} of ${gb(p.bytesTotal)}`),
  })
  if (got.kind !== 'done') {
    const why = got.kind === 'error' ? got.message : got.kind === 'no-space' ? `Not enough disk space: need ${gb(got.needed)}` : 'Cancelled'
    console.error(why)
    process.exit(1)
  }

  if (!existsSync(PY)) {
    console.error(
      'Whisper is not set up. Run once:\n' +
        '  py -3.11 -m venv data\\source\\audio\\.venv\n' +
        '  data\\source\\audio\\.venv\\Scripts\\pip install faster-whisper',
    )
    process.exit(1)
  }
  mkdirSync(WORDS, { recursive: true })
  const wordsOf = (name: string) => join(WORDS, name.replace(/\.mp3$/, '.json'))
  for (const [i, f] of list.files.entries()) {
    if (existsSync(wordsOf(f.name))) continue
    console.log(`Transcribing ${i + 1}/${list.files.length}: ${f.name} (${f.title})`)
    const run = spawnSync(PY, [join('data', 'audio', 'transcribe.py'), join(SRC, f.name), wordsOf(f.name)], { stdio: 'inherit' })
    if (run.status !== 0) {
      console.error(`Whisper failed on ${f.name}`)
      process.exit(1)
    }
  }

  const chapters: Record<string, TimingPart[]> = {}
  const problems: string[] = []
  list.files.forEach((f, i) => {
    const continued = i > 0 && list.files[i - 1].chapters.at(-1) === f.chapters[0]
    const t = JSON.parse(readFileSync(wordsOf(f.name), 'utf8')) as Transcript
    const found = findChapterParts(t, f, continued)
    problems.push(...found.problems)
    for (const [key, part] of Object.entries(found.parts)) (chapters[key] ??= []).push(part)
  })

  const fixes = JSON.parse(readFileSync(join('data', 'audio', 'timing-fixes.json'), 'utf8')) as Record<string, TimingPart[]>
  for (const [key, parts] of Object.entries(fixes)) chapters[key] = parts
  const open = problems.filter(p => !(p.split(':')[0] in fixes))

  const table: TimingTable = {
    source: TIMING_SOURCE,
    chapters: Object.fromEntries(allChapterKeys().filter(k => chapters[k]).map(k => [k, chapters[k]])),
  }
  const all = [...open, ...checkTimings(table, list)]
  if (all.length > 0) {
    console.error(`${all.length} problems (fix them in data/audio/timing-fixes.json):\n${all.join('\n')}`)
    process.exit(1)
  }
  writeFileSync('resources/audio/librivox-timings.json', JSON.stringify(table, null, 1) + '\n')
  console.log(`Wrote timings for ${Object.keys(table.chapters).length} chapters.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
```

- [ ] **Step 8: Add the script to `package.json`** (after `"import-librivox-list"`)

```json
    "import-audio-timings": "esbuild data/import-audio-timings.ts --bundle --platform=node --format=cjs --outfile=out/import-audio-timings.cjs && node out/import-audio-timings.cjs",
```

- [ ] **Step 9: Check that the script builds** (without running it)

Run: `npx esbuild data/import-audio-timings.ts --bundle --platform=node --format=cjs --outfile=out/import-audio-timings.cjs`
Expected: builds with no errors. Do **not** run `npm run import-audio-timings` (it downloads 2.9 GB; that is Task 11).

- [ ] **Step 10: Typecheck, tests, commit**

Run: `npm run typecheck` and `npm test -- tests/data/findChapters.test.ts`. Expected: clean, PASS.

```bash
git add data/lib/audio/findChapters.ts data/audio/transcribe.py data/audio/timing-fixes.json data/import-audio-timings.ts package.json tests/data/findChapters.test.ts
git commit -m "feat: script that finds chapter starts in the LibriVox reading"
```

---

### Task 5: The audio library and saved audio settings

**Files:**
- Create: `src/main/audio/audioLibrary.ts`
- Modify: `src/main/userDb.ts` (add `getAudioPrefs`, `setAudioPrefs`)
- Test: `tests/main/audioLibrary.test.ts`, `tests/main/userDb.test.ts` (add a block)

**Interfaces:**
- Consumes: `AudioPrefs`, `normalizeAudioPrefs`, `scanRecordings`, `RecordingScan`, `pickSource`, `voiceText`, `coverageSummary`, `audioUrl`, `chapterKey`, `ChapterAudio`, `AudioState`, `TOTAL_CHAPTERS` (Task 1); `LibrivoxList`, `TimingTable` (Task 2).
- Produces: `LibrivoxData { list: LibrivoxList; timings: TimingTable | null }`, `loadLibrivoxData(dir: string): LibrivoxData`, `class AudioLibrary { constructor(data: LibrivoxData); rescan(ownFolder: string | null, librivoxFolder: string): Promise<void>; summary(): Pick<AudioState, 'own' | 'librivox'>; chapterAudio(chapter: ChapterRef, prefs: AudioPrefs): ChapterAudio | null }`; `UserDb.getAudioPrefs(): AudioPrefs`, `UserDb.setAudioPrefs(prefs: AudioPrefs): void`.

- [ ] **Step 1: Write the failing tests**

`tests/main/audioLibrary.test.ts`:

```ts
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
```

Add to `tests/main/userDb.test.ts`, opening a fresh database the same way the file's other tests do (see its Strong's-on-display test near line 260), and importing `DEFAULT_AUDIO_PREFS` from `../../src/shared/audio`:

```ts
describe('audio settings', () => {
  it('starts with the defaults and keeps what is saved', () => {
    // `db`: a fresh UserDb, opened as the other tests in this file open one
    expect(db.getAudioPrefs()).toEqual(DEFAULT_AUDIO_PREFS)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const, ownFolder: 'C:\\Audio', ownName: 'Scourby', speed: 1.25 as const }
    db.setAudioPrefs(prefs)
    expect(db.getAudioPrefs()).toEqual(prefs)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/main/audioLibrary.test.ts tests/main/userDb.test.ts`
Expected: FAIL.

- [ ] **Step 3: Add the settings to `src/main/userDb.ts`**

Import `normalizeAudioPrefs, type AudioPrefs` from `'../shared/audio'`, and add beside `getStudyPrefs`:

```ts
  getAudioPrefs(): AudioPrefs {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('audio') as { value: string } | undefined
    if (!row) return normalizeAudioPrefs(null)
    try {
      return normalizeAudioPrefs(JSON.parse(row.value))
    } catch {
      return normalizeAudioPrefs(null)
    }
  }

  setAudioPrefs(prefs: AudioPrefs): void {
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('audio', JSON.stringify(normalizeAudioPrefs(prefs)))
  }
```

- [ ] **Step 4: Write `src/main/audio/audioLibrary.ts`**

```ts
import { readFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  audioUrl,
  chapterKey,
  coverageSummary,
  pickSource,
  scanRecordings,
  TOTAL_CHAPTERS,
  voiceText,
  type AudioPrefs,
  type AudioState,
  type ChapterAudio,
  type RecordingScan,
} from '../../shared/audio'
import type { LibrivoxList, TimingTable } from '../../shared/audioTimings'
import type { ChapterRef } from '../../shared/chapters'

export interface LibrivoxData {
  list: LibrivoxList
  /** null: no table, so no LibriVox chapter can be played. */
  timings: TimingTable | null
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch (e) {
    console.error(`${path} could not be read:`, (e as Error).message)
    return null
  }
}

/** The LibriVox file list and timing table shipped in resources/audio. */
export function loadLibrivoxData(dir: string): LibrivoxData {
  return {
    list: readJson<LibrivoxList>(join(dir, 'librivox-files.json')) ?? { item: '', files: [] },
    timings: readJson<TimingTable>(join(dir, 'librivox-timings.json')),
  }
}

const EMPTY_SCAN: RecordingScan = { files: new Map(), unmatched: [], duplicates: [] }

async function fileNames(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder, { withFileTypes: true })).filter(d => d.isFile()).map(d => d.name)
  } catch {
    return []
  }
}

async function sizeOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).size
  } catch {
    return null
  }
}

/** What each voice can play, from the files on disk. */
export class AudioLibrary {
  private own: RecordingScan = EMPTY_SCAN
  private librivox = new Set<string>()

  constructor(private readonly data: LibrivoxData) {}

  async rescan(ownFolder: string | null, librivoxFolder: string): Promise<void> {
    this.own = ownFolder ? scanRecordings(await fileNames(ownFolder)) : EMPTY_SCAN
    const present = new Set<string>()
    for (const f of this.data.list.files) if ((await sizeOf(join(librivoxFolder, f.name))) === f.size) present.add(f.name)
    const chapters = this.data.timings?.chapters ?? {}
    this.librivox = new Set(Object.keys(chapters).filter(k => chapters[k].every(p => present.has(p.file))))
  }

  summary(): Pick<AudioState, 'own' | 'librivox'> {
    const ownKeys = new Set(this.own.files.keys())
    return {
      own: {
        count: ownKeys.size,
        summary: coverageSummary(ownKeys),
        unmatched: this.own.unmatched,
        duplicates: this.own.duplicates,
      },
      librivox: {
        count: this.librivox.size,
        ready: this.librivox.size === TOTAL_CHAPTERS,
        totalBytes: this.data.list.files.reduce((n, f) => n + f.size, 0),
      },
    }
  }

  chapterAudio(chapter: ChapterRef, prefs: AudioPrefs): ChapterAudio | null {
    const choice = pickSource(chapter, prefs.preferred, { own: new Set(this.own.files.keys()), librivox: this.librivox })
    if (!choice) return null
    const key = chapterKey(chapter)
    const parts =
      choice.source === 'own'
        ? [{ url: audioUrl('own', this.own.files.get(key)!), start: 0, end: null }]
        : this.data.timings!.chapters[key].map(p => ({ url: audioUrl('librivox', p.file), start: p.start, end: p.end }))
    return { ...choice, voice: voiceText(choice, prefs, chapter), parts }
  }
}
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test -- tests/main/audioLibrary.test.ts tests/main/userDb.test.ts`
Expected: PASS.

- [ ] **Step 6: Typecheck and commit**

```bash
git add src/main/audio/audioLibrary.ts src/main/userDb.ts tests/main/audioLibrary.test.ts tests/main/userDb.test.ts
git commit -m "feat: audio library and saved audio settings"
```

---
### Task 6: The audio service, the file server and the wiring to the study window

**Files:**
- Create: `src/main/audio/audioService.ts`
- Create: `src/main/audio/audioProtocol.ts`
- Modify: `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`, `src/renderer/index.html`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/audioService.test.ts`, `tests/main/audioProtocol.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3 and 5.
- Produces:
  - `class AudioService` with `init(): Promise<void>`, `state(): AudioState`, `refresh(): Promise<AudioState>` (re-scans both folders), `setPrefs(patch: Partial<AudioPrefs>): Promise<AudioState>`, `chooseFolder(kind: AudioSource, pick: (start: string) => Promise<string | null>): Promise<AudioState>`, `startDownload(): void`, `cancelDownload(): Promise<void>`, `chapterAudio(c: ChapterRef): ChapterAudio | null`, `folders(): Record<AudioSource, string | null>`, getter `running: boolean`.
  - `audioFilePath(url: string, folders: Record<AudioSource, string | null>): string | null`, `serveAudio(path: string, range: string | null): Promise<Response>`.
  - IPC names `getAudioState`, `setAudioPrefs`, `chooseAudioFolder`, `startLibrivoxDownload`, `cancelLibrivoxDownload`, `getChapterAudio`, `evtAudioState`, `evtDownloadProgress`.
  - `ControlApi` gains `getAudioState(rescan?: boolean): Promise<AudioState>`, `setAudioPrefs(patch: Partial<AudioPrefs>): Promise<AudioState>`, `chooseAudioFolder(kind: AudioSource): Promise<AudioState>`, `startLibrivoxDownload(): Promise<void>`, `cancelLibrivoxDownload(): Promise<void>`, `getChapterAudio(chapter: ChapterRef): Promise<ChapterAudio | null>`, `onAudioState(cb: (s: AudioState) => void): Unsubscribe`, `onDownloadProgress(cb: (d: DownloadState) => void): Unsubscribe`.
  - `tests/helpers/fakeControlApi.ts` exports `FAKE_AUDIO_STATE` and gives the new calls harmless defaults (`getChapterAudio` resolves `null`).

- [ ] **Step 1: Write the failing tests**

`tests/main/audioProtocol.test.ts`:

```ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { audioFilePath, serveAudio } from '../../src/main/audio/audioProtocol'

const folders = { own: 'C:\\Own', librivox: 'D:\\Lv' }

describe('audioFilePath', () => {
  it('gives a plain .mp3 file directly inside the right folder', () => {
    expect(audioFilePath('bible-audio://own/Genesis%2001.mp3', folders)).toBe(join('C:\\Own', 'Genesis 01.mp3'))
    expect(audioFilePath('bible-audio://librivox/bible_001_kjv_64kb.mp3', folders)).toBe(join('D:\\Lv', 'bible_001_kjv_64kb.mp3'))
  })

  it('refuses anything else', () => {
    for (const url of [
      'bible-audio://own/..%2Fsecret.mp3',
      'bible-audio://own/sub%5Ca.mp3',
      'bible-audio://own/sub/a.mp3',
      'bible-audio://own/notes.txt',
      'bible-audio://other/a.mp3',
      'bible-audio://own/',
      'not a url',
    ]) {
      expect(audioFilePath(url, folders)).toBeNull()
    }
    expect(audioFilePath('bible-audio://own/a.mp3', { own: null, librivox: 'D:\\Lv' })).toBeNull()
  })
})

describe('serveAudio', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'serve-')), 'a.mp3')
  writeFileSync(file, '0123456789')

  it('serves the whole file', async () => {
    const res = await serveAudio(file, null)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg')
    expect(res.headers.get('Accept-Ranges')).toBe('bytes')
    expect(await res.text()).toBe('0123456789')
  })

  it('serves a range', async () => {
    const res = await serveAudio(file, 'bytes=2-5')
    expect(res.status).toBe(206)
    expect(res.headers.get('Content-Range')).toBe('bytes 2-5/10')
    expect(await res.text()).toBe('2345')
    expect(await (await serveAudio(file, 'bytes=7-')).text()).toBe('789')
    expect(await (await serveAudio(file, 'bytes=-3')).text()).toBe('789')
  })

  it('refuses a range past the end, and a missing file', async () => {
    expect((await serveAudio(file, 'bytes=20-')).status).toBe(416)
    expect((await serveAudio(join(tmpdir(), 'missing-audio.mp3'), null)).status).toBe(404)
  })
})
```

`tests/main/audioService.test.ts`:

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AudioLibrary } from '../../src/main/audio/audioLibrary'
import { AudioService } from '../../src/main/audio/audioService'
import type { DownloadOptions, DownloadResult } from '../../src/main/audio/librivoxDownload'
import { DEFAULT_AUDIO_PREFS, type AudioPrefs, type AudioState, type DownloadState } from '../../src/shared/audio'

const LIST = { item: 'item', files: [{ name: 'bible_001_kjv_64kb.mp3', size: 4, title: '', chapters: ['Gen 1'] }] }
/** A download that runs until it is cancelled. */
const endless = (o: DownloadOptions) =>
  new Promise<DownloadResult>(resolve => o.signal!.addEventListener('abort', () => resolve({ kind: 'canceled' })))

function make(download: (o: DownloadOptions) => Promise<DownloadResult> = async () => ({ kind: 'done' })) {
  let saved: AudioPrefs = { ...DEFAULT_AUDIO_PREFS }
  const states: AudioState[] = []
  const progress: DownloadState[] = []
  const def = join(mkdtempSync(join(tmpdir(), 'svc-')), 'Bible Display Audio')
  const fn = vi.fn(download)
  const service = new AudioService({
    store: { getAudioPrefs: () => saved, setAudioPrefs: p => (saved = p) },
    library: new AudioLibrary({ list: LIST, timings: null }),
    list: LIST,
    defaultLibrivoxFolder: def,
    download: fn,
    onState: s => states.push(s),
    onProgress: d => progress.push(d),
  })
  return { service, saved: () => saved, states, progress, def, download: fn }
}

describe('AudioService', () => {
  it('saves settings, keeps them valid, and tells the window', async () => {
    const { service, saved, states } = make()
    const state = await service.setPrefs({ preferred: 'own', ownName: '  Scourby  ', speed: 3 as never })
    expect(saved()).toEqual({ ...DEFAULT_AUDIO_PREFS, preferred: 'own', ownName: 'Scourby' })
    expect(state.prefs).toEqual(saved())
    expect(states.at(-1)).toEqual(state)
  })

  it('uses the default LibriVox folder until one is chosen', async () => {
    const { service, def } = make()
    expect(service.folders()).toEqual({ own: null, librivox: def })
    expect(service.state().defaultLibrivoxFolder).toBe(def)
    await service.chooseFolder('librivox', async start => {
      expect(start).toBe(def)
      return 'E:\\Audio'
    })
    expect(service.folders().librivox).toBe('E:\\Audio')
  })

  it('re-scans on request and tells the window', async () => {
    const { service, states } = make()
    const state = await service.refresh()
    expect(states.at(-1)).toEqual(state)
  })

  it('leaves the folder alone when the picker is cancelled', async () => {
    const { service, saved } = make()
    await service.chooseFolder('own', async () => null)
    expect(saved().ownFolder).toBeNull()
  })

  it('downloads into the default folder, remembers it, reports progress, then is done', async () => {
    const { service, saved, states, progress, def, download } = make(async o => {
      o.onProgress({ filesDone: 0, filesTotal: 1, bytesDone: 2, bytesTotal: 4 })
      return { kind: 'done' }
    })
    service.startDownload()
    await vi.waitFor(() => expect(service.state().download).toEqual({ kind: 'done' }))
    expect(saved().librivoxFolder).toBe(def)
    expect(download.mock.calls[0][0].baseUrl).toBe('https://archive.org/download/item')
    expect(download.mock.calls[0][0].folder).toBe(def)
    expect(progress).toContainEqual({ kind: 'running', filesDone: 0, filesTotal: 1, bytesDone: 2, bytesTotal: 4 })
    expect(states.at(-1)!.download).toEqual({ kind: 'done' })
  })

  it('explains a lack of disk space', async () => {
    const { service } = make(async () => ({ kind: 'no-space', needed: 3_004_936_924, free: 1_000_000_000 }))
    service.startDownload()
    await vi.waitFor(() => expect(service.state().download.kind).toBe('error'))
    expect(service.state().download).toEqual({
      kind: 'error',
      message: 'Not enough free space: it needs 3.0 GB and the drive has 1.0 GB free.',
    })
  })

  it('cancels a running download', async () => {
    const { service } = make(endless)
    service.startDownload()
    expect(service.running).toBe(true)
    await service.cancelDownload()
    expect(service.running).toBe(false)
    expect(service.state().download).toEqual({ kind: 'canceled' })
  })

  it('stops the download when the LibriVox folder changes', async () => {
    const { service } = make(endless)
    service.startDownload()
    await service.chooseFolder('librivox', async () => 'E:\\Elsewhere')
    expect(service.running).toBe(false)
  })

  it('does not start a second download while one runs', async () => {
    const { service, download } = make(endless)
    service.startDownload()
    service.startDownload()
    expect(download).toHaveBeenCalledTimes(1)
    await service.cancelDownload()
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/main/audioProtocol.test.ts tests/main/audioService.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Write `src/main/audio/audioProtocol.ts`**

```ts
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { AudioSource } from '../../shared/audio'

/** The file a bible-audio://<source>/<name> address stands for; null unless it is a plain .mp3 inside that folder. */
export function audioFilePath(url: string, folders: Record<AudioSource, string | null>): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  const source = u.hostname
  if (source !== 'own' && source !== 'librivox') return null
  const folder = folders[source]
  const raw = u.pathname.replace(/^\//, '')
  if (!folder || raw === '' || raw.includes('/')) return null
  let name: string
  try {
    name = decodeURIComponent(raw)
  } catch {
    return null
  }
  if (/[\\/]/.test(name) || name.includes('..') || !/\.mp3$/i.test(name)) return null
  return join(folder, name)
}

/** The file as an HTTP-like response, honouring a Range header so the player can jump about. */
export async function serveAudio(path: string, range: string | null): Promise<Response> {
  let size: number
  try {
    const s = await stat(path)
    if (!s.isFile()) throw new Error('not a file')
    size = s.size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes' }
  const body = (start: number, end: number) => Readable.toWeb(createReadStream(path, { start, end })) as unknown as ReadableStream
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null
  if (!m || (m[1] === '' && m[2] === '')) {
    return new Response(size === 0 ? null : body(0, size - 1), { status: 200, headers: { ...headers, 'Content-Length': String(size) } })
  }
  // "bytes=-500" means the last 500 bytes.
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1])
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1)
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } })
  }
  return new Response(body(start, end), {
    status: 206,
    headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
  })
}
```

- [ ] **Step 4: Write `src/main/audio/audioService.ts`**

```ts
import { normalizeAudioPrefs, type AudioPrefs, type AudioSource, type AudioState, type ChapterAudio, type DownloadState } from '../../shared/audio'
import type { LibrivoxList } from '../../shared/audioTimings'
import type { ChapterRef } from '../../shared/chapters'
import type { AudioLibrary } from './audioLibrary'
import { removePartFiles, type DownloadOptions, type DownloadResult } from './librivoxDownload'

export interface AudioPrefsStore {
  getAudioPrefs(): AudioPrefs
  setAudioPrefs(prefs: AudioPrefs): void
}

export interface AudioServiceDeps {
  store: AudioPrefsStore
  library: AudioLibrary
  list: LibrivoxList
  defaultLibrivoxFolder: string
  download(o: DownloadOptions): Promise<DownloadResult>
  /** Settings, folders or the download's outcome changed. */
  onState(state: AudioState): void
  /** The download moved on (about twice a second). */
  onProgress(download: DownloadState): void
}

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`

/** The audio settings, the two folders, and the LibriVox download. */
export class AudioService {
  private download: DownloadState = { kind: 'idle' }
  private abort: AbortController | null = null
  private job: Promise<void> | null = null

  constructor(private readonly d: AudioServiceDeps) {}

  get running(): boolean {
    return this.job !== null
  }

  private prefs(): AudioPrefs {
    return this.d.store.getAudioPrefs()
  }

  folders(): Record<AudioSource, string | null> {
    const p = this.prefs()
    return { own: p.ownFolder, librivox: p.librivoxFolder ?? this.d.defaultLibrivoxFolder }
  }

  /** Deletes unfinished downloads left by the last run, and looks at both folders. */
  async init(): Promise<void> {
    await removePartFiles(this.folders().librivox!)
    await this.rescan()
  }

  /** Looks at both folders again, e.g. after files were copied in by hand. */
  async refresh(): Promise<AudioState> {
    await this.rescan()
    return this.changed()
  }

  private async rescan(): Promise<void> {
    const f = this.folders()
    await this.d.library.rescan(f.own, f.librivox!)
  }

  state(): AudioState {
    return { prefs: this.prefs(), defaultLibrivoxFolder: this.d.defaultLibrivoxFolder, ...this.d.library.summary(), download: this.download }
  }

  private changed(): AudioState {
    const s = this.state()
    this.d.onState(s)
    return s
  }

  async setPrefs(patch: Partial<AudioPrefs>): Promise<AudioState> {
    const before = this.folders()
    this.d.store.setAudioPrefs(normalizeAudioPrefs({ ...this.prefs(), ...patch }))
    const after = this.folders()
    if (after.librivox !== before.librivox) await this.cancelDownload()
    if (after.own !== before.own || after.librivox !== before.librivox) await this.rescan()
    return this.changed()
  }

  async chooseFolder(kind: AudioSource, pick: (start: string) => Promise<string | null>): Promise<AudioState> {
    const chosen = await pick(this.folders()[kind] ?? this.d.defaultLibrivoxFolder)
    if (!chosen) return this.state()
    return this.setPrefs(kind === 'own' ? { ownFolder: chosen } : { librivoxFolder: chosen })
  }

  chapterAudio(chapter: ChapterRef): ChapterAudio | null {
    return this.d.library.chapterAudio(chapter, this.prefs())
  }

  startDownload(): void {
    if (this.job) return
    if (this.prefs().librivoxFolder === null) this.d.store.setAudioPrefs({ ...this.prefs(), librivoxFolder: this.d.defaultLibrivoxFolder })
    const abort = new AbortController()
    this.abort = abort
    this.download = { kind: 'running', filesDone: 0, filesTotal: this.d.list.files.length, bytesDone: 0, bytesTotal: 0 }
    this.changed()
    this.job = (async () => {
      let result: DownloadResult
      try {
        result = await this.d.download({
          baseUrl: `https://archive.org/download/${this.d.list.item}`,
          folder: this.folders().librivox!,
          files: this.d.list.files,
          signal: abort.signal,
          onProgress: p => {
            this.download = { kind: 'running', ...p }
            this.d.onProgress(this.download)
          },
        })
      } catch (e) {
        result = { kind: 'error', message: (e as Error).message }
      }
      this.download =
        result.kind === 'no-space'
          ? { kind: 'error', message: `Not enough free space: it needs ${gb(result.needed)} and the drive has ${gb(result.free)} free.` }
          : result
      this.abort = null
      this.job = null
      await this.rescan()
      this.changed()
    })()
  }

  async cancelDownload(): Promise<void> {
    const job = this.job
    if (!job) return
    this.abort?.abort()
    await job
  }
}
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test -- tests/main/audioProtocol.test.ts tests/main/audioService.test.ts`
Expected: PASS.

- [ ] **Step 6: Add the IPC names to `src/shared/ipc.ts`** (after `getMapCatalog`, and the events at the end)

```ts
  getAudioState: 'audio:get-state',
  setAudioPrefs: 'audio:set-prefs',
  chooseAudioFolder: 'audio:choose-folder',
  startLibrivoxDownload: 'audio:download-start',
  cancelLibrivoxDownload: 'audio:download-cancel',
  getChapterAudio: 'audio:chapter',
```

```ts
  evtAudioState: 'event:audio-state',
  evtDownloadProgress: 'event:download-progress',
```

- [ ] **Step 7: Add to `ControlApi` in `src/shared/api.ts`**

Import `AudioPrefs, AudioSource, AudioState, ChapterAudio, DownloadState` (types) from `./audio` and `ChapterRef` from `./chapters`. After `getMapCatalog`:

```ts
  /** rescan: look at both folders again first (the Audio settings window does this when it opens). */
  getAudioState(rescan?: boolean): Promise<AudioState>
  /** Saves some audio settings; returns the new state. */
  setAudioPrefs(patch: Partial<AudioPrefs>): Promise<AudioState>
  /** Asks for a folder for that voice; returns the new state (unchanged if cancelled). */
  chooseAudioFolder(kind: AudioSource): Promise<AudioState>
  startLibrivoxDownload(): Promise<void>
  cancelLibrivoxDownload(): Promise<void>
  /** What plays for a chapter; null when neither voice has it. */
  getChapterAudio(chapter: ChapterRef): Promise<ChapterAudio | null>
```

and with the other subscriptions:

```ts
  onAudioState(cb: (state: AudioState) => void): Unsubscribe
  onDownloadProgress(cb: (download: DownloadState) => void): Unsubscribe
```

- [ ] **Step 8: Add them to `src/preload/index.ts`** (in `control`)

```ts
    getAudioState: rescan => ipcRenderer.invoke(IPC.getAudioState, rescan),
    setAudioPrefs: patch => ipcRenderer.invoke(IPC.setAudioPrefs, patch),
    chooseAudioFolder: kind => ipcRenderer.invoke(IPC.chooseAudioFolder, kind),
    startLibrivoxDownload: () => ipcRenderer.invoke(IPC.startLibrivoxDownload),
    cancelLibrivoxDownload: () => ipcRenderer.invoke(IPC.cancelLibrivoxDownload),
    getChapterAudio: chapter => ipcRenderer.invoke(IPC.getChapterAudio, chapter),
```

```ts
    onAudioState: cb => subscribe(IPC.evtAudioState, cb),
    onDownloadProgress: cb => subscribe(IPC.evtDownloadProgress, cb),
```

- [ ] **Step 9: Handle them in `src/main/ipc.ts`**

Add `audio: AudioService` to `MainContext` (`import type { AudioService } from './audio/audioService'`; `import type { AudioPrefs } from '../shared/audio'`; `import { normalizeChapter } from '../shared/chapters'`). In `registerIpc`:

```ts
  ipcMain.handle(IPC.getAudioState, (_e, rescan: unknown) => (rescan === true ? ctx.audio.refresh() : ctx.audio.state()))
  // setPrefs normalizes, so bad values from the window are replaced with defaults.
  ipcMain.handle(IPC.setAudioPrefs, (_e, patch: unknown) =>
    ctx.audio.setPrefs(typeof patch === 'object' && patch !== null ? (patch as Partial<AudioPrefs>) : {}),
  )
  ipcMain.handle(IPC.chooseAudioFolder, (_e, kind: unknown) =>
    ctx.audio.chooseFolder(kind === 'own' ? 'own' : 'librivox', async start => {
      const options: Electron.OpenDialogOptions = {
        title: kind === 'own' ? 'Choose the folder with your recordings' : 'Choose where to keep the LibriVox reading',
        defaultPath: start,
        properties: ['openDirectory', 'createDirectory'],
      }
      const parent = ctx.getControl()
      const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
      return pick.canceled || pick.filePaths.length === 0 ? null : pick.filePaths[0]
    }),
  )
  ipcMain.handle(IPC.startLibrivoxDownload, () => ctx.audio.startDownload())
  ipcMain.handle(IPC.cancelLibrivoxDownload, () => ctx.audio.cancelDownload())
  ipcMain.handle(IPC.getChapterAudio, (_e, chapter: unknown) => ctx.audio.chapterAudio(normalizeChapter(chapter)))
```

- [ ] **Step 10: Wire it up in `src/main/index.ts`**

Imports:

```ts
import { AudioLibrary, loadLibrivoxData } from './audio/audioLibrary'
import { audioFilePath, serveAudio } from './audio/audioProtocol'
import { AudioService } from './audio/audioService'
import { downloadFiles } from './audio/librivoxDownload'
```

Beside `mapsDir()`:

```ts
function audioDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'audio') : join(app.getAppPath(), 'resources', 'audio')
}
```

Replace the scheme registration (media needs `stream`):

```ts
// Map pictures are served as bible-map://<id>/ and audio as bible-audio://<source>/<file>.
// The schemes must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([
  { scheme: 'bible-map', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'bible-audio', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])
```

After the `bible-map` handler:

```ts
    const librivox = loadLibrivoxData(audioDir())
    const audio = new AudioService({
      store: user,
      library: new AudioLibrary(librivox),
      list: librivox.list,
      defaultLibrivoxFolder: join(app.getPath('documents'), 'Bible Display Audio'),
      download: downloadFiles,
      onState: s => control?.webContents.send(IPC.evtAudioState, s),
      onProgress: d => control?.webContents.send(IPC.evtDownloadProgress, d),
    })
    void audio.init().then(() => control?.webContents.send(IPC.evtAudioState, audio.state()))
    protocol.handle('bible-audio', request => {
      const file = audioFilePath(request.url, audio.folders())
      return file ? serveAudio(file, request.headers.get('Range')) : new Response('Not found', { status: 404 })
    })
```

Pass `audio` to `registerIpc({ …, audio, … })`. Change the `before-quit` handler so closing the app also stops a download:

```ts
    // Closing the app cancels an export (deleting its unfinished file) and a download before quitting.
    app.on('before-quit', e => {
      if (!exports.running && !audio.running) return
      e.preventDefault()
      void Promise.all([exports.cancel(), audio.cancelDownload()]).then(() => app.quit())
    })
```

- [ ] **Step 11: Allow audio in `src/renderer/index.html`**

Append `; media-src bible-audio:` to the Content-Security-Policy, so it ends `img-src 'self' data: bible-map:; media-src bible-audio:`.

- [ ] **Step 12: Add the fakes to `tests/helpers/fakeControlApi.ts`**

```ts
import { DEFAULT_AUDIO_PREFS, type AudioState, type ChapterAudio } from '../../src/shared/audio'

export const FAKE_AUDIO_STATE: AudioState = {
  prefs: DEFAULT_AUDIO_PREFS,
  defaultLibrivoxFolder: 'C:\\Docs\\Bible Display Audio',
  own: { count: 0, summary: 'No chapters found.', unmatched: [], duplicates: [] },
  librivox: { count: 0, ready: false, totalBytes: 2904936924 },
  download: { kind: 'idle' },
}
```

and in the `fake` object:

```ts
    getAudioState: vi.fn(async () => FAKE_AUDIO_STATE),
    setAudioPrefs: vi.fn(async () => FAKE_AUDIO_STATE),
    chooseAudioFolder: vi.fn(async () => FAKE_AUDIO_STATE),
    startLibrivoxDownload: vi.fn(async () => {}),
    cancelLibrivoxDownload: vi.fn(async () => {}),
    getChapterAudio: vi.fn(async (): Promise<ChapterAudio | null> => null),
    onAudioState: vi.fn(() => nothing),
    onDownloadProgress: vi.fn(() => nothing),
```

- [ ] **Step 13: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add src/main/audio/audioService.ts src/main/audio/audioProtocol.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/main/ipc.ts src/main/index.ts src/renderer/index.html tests/helpers/fakeControlApi.ts tests/main/audioService.test.ts tests/main/audioProtocol.test.ts
git commit -m "feat: audio service, bible-audio:// file server and IPC"
```

---

### Task 7: Playing a chapter

**Files:**
- Create: `src/shared/audioTrack.ts`
- Create: `src/renderer/src/control/audioElement.ts`
- Create: `src/renderer/src/control/useChapterAudio.ts`
- Create: `tests/helpers/fakeAudio.ts`
- Test: `tests/shared/audioTrack.test.ts`, `tests/renderer/useChapterAudio.test.tsx`

**Interfaces:**
- Consumes: `AudioPart`, `ChapterAudio`, `AudioSpeed`, `chapterKey` (Task 1); `ControlApi.getChapterAudio` (Task 6); `nextChapter`, `ChapterRef` from `src/shared/chapters.ts`.
- Produces:
  - `partLength(p: AudioPart, fileLength: number | undefined): number`, `trackLength(parts: AudioPart[], lengths: (number | undefined)[]): number`, `locate(parts, lengths, t): { index: number; fileTime: number }`, `elapsed(parts, lengths, index: number, fileTime: number): number`.
  - `AudioLike`, `createAudioElement(): AudioLike` (tests replace the module with `vi.mock`).
  - `AudioStatus = 'unset' | 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'error'`, `ChapterAudioOptions { chapter: ChapterRef | null; speed: AudioSpeed; autoContinue: boolean; configured: boolean; libraryKey: string; onAdvance(next: ChapterRef): void }`, `ChapterAudioView { status; audio: ChapterAudio | null; position: number; length: number; toggle(): void; seek(t: number): void }`, `useChapterAudio(o): ChapterAudioView`.
  - Test helpers `FakeAudio` and `fakeAudios` in `tests/helpers/fakeAudio.ts`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/audioTrack.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { elapsed, locate, partLength, trackLength } from '../../src/shared/audioTrack'

const SPLIT = [
  { url: 'a', start: 50, end: 90 },
  { url: 'b', start: 3, end: 30 },
]
const WHOLE = [{ url: 'own', start: 0, end: null }]

describe('chapter time', () => {
  it('adds up the parts', () => {
    expect(partLength(SPLIT[0], undefined)).toBe(40)
    expect(trackLength(SPLIT, [])).toBe(67)
    expect(trackLength(WHOLE, [])).toBe(0)
    expect(trackLength(WHOLE, [123.4])).toBe(123.4)
  })

  it('turns chapter time into a part and a time in its file, and back', () => {
    expect(locate(SPLIT, [], 0)).toEqual({ index: 0, fileTime: 50 })
    expect(locate(SPLIT, [], 39)).toEqual({ index: 0, fileTime: 89 })
    expect(locate(SPLIT, [], 40)).toEqual({ index: 1, fileTime: 3 })
    expect(locate(SPLIT, [], 50)).toEqual({ index: 1, fileTime: 13 })
    expect(locate(SPLIT, [], 999)).toEqual({ index: 1, fileTime: 30 })
    expect(locate(SPLIT, [], -5)).toEqual({ index: 0, fileTime: 50 })
    expect(elapsed(SPLIT, [], 1, 13)).toBe(50)
    expect(elapsed(SPLIT, [], 0, 60)).toBe(10)
    expect(elapsed(WHOLE, [100], 0, 42)).toBe(42)
  })
})
```

`tests/helpers/fakeAudio.ts`:

```ts
import type { AudioLike } from '../../src/renderer/src/control/audioElement'

type Ev = 'loadedmetadata' | 'error' | 'ended'

/** Every FakeAudio made, newest last. */
export const fakeAudios: FakeAudio[] = []

/** An <audio> element whose time the test moves by hand. */
export class FakeAudio implements AudioLike {
  src = ''
  currentTime = 0
  playbackRate = 1
  preservesPitch = false
  duration = NaN
  paused = true
  plays = 0
  private listeners = new Map<Ev, Set<() => void>>()

  constructor() {
    fakeAudios.push(this)
  }

  play() {
    this.paused = false
    this.plays++
    return Promise.resolve()
  }

  pause() {
    this.paused = true
  }

  load() {}

  addEventListener(type: Ev, cb: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(cb)
  }

  removeEventListener(type: Ev, cb: () => void) {
    this.listeners.get(type)?.delete(cb)
  }

  fire(type: Ev) {
    for (const cb of this.listeners.get(type) ?? []) cb()
  }
}
```

`tests/renderer/useChapterAudio.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChapterAudio, type ChapterAudioOptions, type ChapterAudioView } from '../../src/renderer/src/control/useChapterAudio'
import type { ChapterAudio } from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'
import type { ChapterRef } from '../../src/shared/chapters'
import { fakeAudios } from '../helpers/fakeAudio'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})

const ref = (osis: string, chapter: number): ChapterRef => ({ bookId: BOOKS.find(b => b.osis === osis)!.id, chapter })
const ACTS_10: ChapterAudio = {
  source: 'librivox',
  filling: false,
  voice: 'LibriVox',
  parts: [
    { url: 'bible-audio://librivox/a.mp3', start: 50, end: 90 },
    { url: 'bible-audio://librivox/b.mp3', start: 3, end: 30 },
  ],
}
const OWN: ChapterAudio = { source: 'own', filling: false, voice: 'Scourby', parts: [{ url: 'bible-audio://own/x.mp3', start: 0, end: null }] }

let root: Root
let view: ChapterAudioView
let opts: ChapterAudioOptions
const advance = vi.fn()

function Host() {
  view = useChapterAudio(opts)
  return null
}

async function render(patch: Partial<ChapterAudioOptions> = {}) {
  opts = { ...opts, ...patch }
  await settle(() => root.render(<Host />))
}

const el = () => fakeAudios.at(-1)!
/** Lets the player's 50 ms clock run. */
const tick = (ms = 50) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  fakeAudios.length = 0
  advance.mockReset()
  opts = { chapter: ref('Acts', 10), speed: 1, autoContinue: false, configured: true, libraryKey: '', onAdvance: advance }
  root = createRoot(document.createElement('div'))
})

afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
})

describe('useChapterAudio', () => {
  it('loads the chapter, ready to play, and knows its length', async () => {
    const api = fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    expect(api.getChapterAudio).toHaveBeenCalledWith(ref('Acts', 10))
    expect(view.status).toBe('ready')
    expect(view.length).toBe(67)
    expect(view.position).toBe(0)
    expect(el().paused).toBe(true)
  })

  it('says when nothing is set up, or when no voice has the chapter', async () => {
    fakeControlApi()
    await render({ configured: false })
    expect(view.status).toBe('unset')
    await render({ configured: true, libraryKey: 'set up' })
    expect(view.status).toBe('none')
  })

  it('plays from the chapter start, crosses into the second file, and stops at the end', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    expect(el().src).toBe('bible-audio://librivox/a.mp3')
    expect(el().currentTime).toBe(50)
    expect(el().paused).toBe(false)
    expect(view.status).toBe('playing')

    el().currentTime = 60
    tick()
    expect(view.position).toBe(10)

    el().currentTime = 90
    tick()
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBe(3)
    expect(el().paused).toBe(false)

    el().currentTime = 30
    tick()
    expect(el().paused).toBe(true)
    expect(view.status).toBe('ready')
    expect(view.position).toBe(0)
    expect(advance).not.toHaveBeenCalled()
  })

  it('pauses and carries on from the same spot', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    await settle(() => view.toggle())
    expect(view.status).toBe('paused')
    expect(el().paused).toBe(true)
    await settle(() => view.toggle())
    expect(el().currentTime).toBe(70)
    expect(view.status).toBe('playing')
  })

  it('jumps within the chapter', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    await settle(() => view.seek(50))
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBe(13)
    expect(view.position).toBe(50)
  })

  it('goes on into the next chapter when auto-continue is on', async () => {
    const getChapterAudio = vi.fn(async () => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render({ autoContinue: true })
    await settle(() => view.toggle())
    el().currentTime = 90
    tick()
    await settle(() => el().fire('loadedmetadata'))
    el().currentTime = 30
    tick()
    expect(advance).toHaveBeenCalledWith(ref('Acts', 11))
    const plays = el().plays
    await render({ chapter: ref('Acts', 11) })
    expect(getChapterAudio).toHaveBeenLastCalledWith(ref('Acts', 11))
    expect(el().plays).toBe(plays + 1)
    expect(view.status).toBe('playing')
  })

  it('stops, and does not start again, when you open another chapter', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    const plays = el().plays
    await render({ chapter: ref('Acts', 12) })
    expect(el().paused).toBe(true)
    expect(el().plays).toBe(plays)
    expect(view.status).toBe('ready')
  })

  it("learns an own recording's length from the file", async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => OWN) })
    await render()
    expect(view.status).toBe('loading')
    el().duration = 245.5
    await settle(() => el().fire('loadedmetadata'))
    expect(view.status).toBe('ready')
    expect(view.length).toBe(245.5)
  })

  it('says when a file cannot be played', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => el().fire('error'))
    expect(view.status).toBe('error')
  })

  it('plays at the chosen speed with the pitch kept', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render({ speed: 1.25 })
    expect(el().playbackRate).toBe(1.25)
    expect(el().preservesPitch).toBe(true)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/audioTrack.test.ts tests/renderer/useChapterAudio.test.tsx`
Expected: FAIL (modules not found).

- [ ] **Step 3: Write `src/shared/audioTrack.ts`**

```ts
import type { AudioPart } from './audio'

/** A part's length; a part that runs to the end of its file needs the file's length (0 until it is known). */
export const partLength = (p: AudioPart, fileLength: number | undefined) =>
  Math.max(0, (p.end ?? (fileLength !== undefined && Number.isFinite(fileLength) ? fileLength : p.start)) - p.start)

export const trackLength = (parts: AudioPart[], lengths: (number | undefined)[]) =>
  parts.reduce((n, p, i) => n + partLength(p, lengths[i]), 0)

/** Which part a time in the chapter falls in, and the time in that part's file. */
export function locate(parts: AudioPart[], lengths: (number | undefined)[], t: number): { index: number; fileTime: number } {
  let left = Math.max(0, t)
  for (let i = 0; i < parts.length; i++) {
    const len = partLength(parts[i], lengths[i])
    if (left < len || i === parts.length - 1) return { index: i, fileTime: parts[i].start + Math.min(left, len) }
    left -= len
  }
  return { index: 0, fileTime: parts[0]?.start ?? 0 }
}

/** The time in the chapter at a time in one part's file. */
export function elapsed(parts: AudioPart[], lengths: (number | undefined)[], index: number, fileTime: number): number {
  let t = 0
  for (let i = 0; i < index; i++) t += partLength(parts[i], lengths[i])
  return t + Math.max(0, fileTime - parts[index].start)
}
```

- [ ] **Step 4: Write `src/renderer/src/control/audioElement.ts`**

```ts
/** The part of an <audio> element the player uses. */
export interface AudioLike {
  src: string
  currentTime: number
  playbackRate: number
  preservesPitch: boolean
  readonly duration: number
  readonly paused: boolean
  play(): Promise<void>
  pause(): void
  load(): void
  addEventListener(type: 'loadedmetadata' | 'error' | 'ended', cb: () => void): void
  removeEventListener(type: 'loadedmetadata' | 'error' | 'ended', cb: () => void): void
}

/** A new <audio> element. Tests replace this module. */
export function createAudioElement(): AudioLike {
  const a = new Audio()
  a.preload = 'metadata'
  return a
}
```

- [ ] **Step 5: Write `src/renderer/src/control/useChapterAudio.ts`**

```ts
import { useEffect, useRef, useState } from 'react'
import { chapterKey, type AudioSpeed, type ChapterAudio } from '../../../shared/audio'
import { elapsed, locate, trackLength } from '../../../shared/audioTrack'
import { nextChapter, type ChapterRef } from '../../../shared/chapters'
import { createAudioElement, type AudioLike } from './audioElement'

export type AudioStatus = 'unset' | 'none' | 'loading' | 'ready' | 'playing' | 'paused' | 'error'

export interface ChapterAudioOptions {
  /** The chapter to play; null when there is none (no verses selected in Selected verses view). */
  chapter: ChapterRef | null
  speed: AudioSpeed
  autoContinue: boolean
  /** Some audio is set up: an own-recordings folder or downloaded LibriVox chapters. */
  configured: boolean
  /** Changes when the folders, the downloaded chapters or the voice choice change, so the chapter's audio is asked for
   * again. Speed and auto-continue are not part of it: changing them must not restart the chapter. */
  libraryKey: string
  /** Auto-continue reached the end of the chapter: open this one. */
  onAdvance(next: ChapterRef): void
}

export interface ChapterAudioView {
  status: AudioStatus
  audio: ChapterAudio | null
  /** Seconds into the chapter. */
  position: number
  /** The chapter's length in seconds; 0 until known. */
  length: number
  toggle(): void
  seek(t: number): void
}

const TICK_MS = 50
/** A part counts as finished this close to its end. */
const END_SLACK = 0.02

/** Plays the chapter's parts in one <audio> element, as one stretch of time. */
export function useChapterAudio(o: ChapterAudioOptions): ChapterAudioView {
  const elRef = useRef<AudioLike | null>(null)
  if (!elRef.current) elRef.current = createAudioElement()
  const el = elRef.current

  const [audio, setAudio] = useState<ChapterAudio | null>(null)
  const [status, setStatus] = useState<AudioStatus>('loading')
  const [position, setPosition] = useState(0)
  const [lengths, setLengths] = useState<(number | undefined)[]>([])

  // What the clock and the element's events need, always current. index: the part playing; loadedIndex: the part
  // whose file is in the element; pendingTime: where to go in that file once it has loaded.
  const s = useRef({ audio, status, position, lengths, index: 0, loadedIndex: -1, pendingTime: 0, o })
  s.current.audio = audio
  s.current.status = status
  s.current.position = position
  s.current.lengths = lengths
  s.current.o = o

  /** The key of the chapter auto-continue moved to; it starts by itself. */
  const continueInto = useRef<string | null>(null)

  const loadPart = (index: number, fileTime: number) => {
    const a = s.current.audio!
    s.current.index = index
    s.current.pendingTime = fileTime
    if (s.current.loadedIndex === index) {
      el.currentTime = fileTime
      return
    }
    s.current.loadedIndex = index
    el.src = a.parts[index].url
    el.load()
  }

  const resume = () => {
    void el.play().catch(() => setStatus('error'))
  }

  const play = (t: number) => {
    const a = s.current.audio
    if (!a) return
    const { index, fileTime } = locate(a.parts, s.current.lengths, t)
    loadPart(index, fileTime)
    el.playbackRate = s.current.o.speed
    resume()
    setStatus('playing')
  }

  const finish = () => {
    el.pause()
    const { o: opts, audio: a } = s.current
    const next = opts.chapter ? nextChapter(opts.chapter) : null
    setPosition(0)
    setStatus('ready')
    if (a) loadPart(0, a.parts[0].start)
    if (opts.autoContinue && next) {
      continueInto.current = chapterKey(next)
      opts.onAdvance(next)
    }
  }

  /** The current part is done: on to the next part, or the chapter is over. */
  const partDone = () => {
    const a = s.current.audio
    if (!a) return
    const i = s.current.index
    if (i + 1 < a.parts.length) {
      loadPart(i + 1, a.parts[i + 1].start)
      resume()
    } else {
      finish()
    }
  }

  // Load the chapter's audio whenever the chapter or the library changes.
  const key = o.chapter ? chapterKey(o.chapter) : ''
  useEffect(() => {
    el.pause()
    const autoplay = continueInto.current !== null && continueInto.current === key
    continueInto.current = null
    setPosition(0)
    setAudio(null)
    s.current.audio = null
    s.current.loadedIndex = -1
    s.current.index = 0
    if (!o.chapter) {
      setStatus('none')
      return
    }
    if (!o.configured) {
      setStatus('unset')
      return
    }
    setStatus('loading')
    let live = true
    void window.bible.control.getChapterAudio(o.chapter).then(a => {
      if (!live) return
      s.current.audio = a
      s.current.lengths = []
      setAudio(a)
      setLengths([])
      if (!a) {
        setStatus('none')
        return
      }
      loadPart(0, a.parts[0].start)
      // A part with no end needs its file's length before the bar can show it.
      setStatus(a.parts.some(p => p.end === null) ? 'loading' : 'ready')
      if (autoplay) play(0)
    })
    return () => {
      live = false
    }
  }, [key, o.configured, o.libraryKey])

  // The element's events.
  useEffect(() => {
    const onMeta = () => {
      const i = s.current.loadedIndex
      if (i < 0) return
      const next = [...s.current.lengths]
      next[i] = el.duration
      s.current.lengths = next
      setLengths(next)
      el.currentTime = s.current.pendingTime
      if (s.current.status === 'loading') setStatus('ready')
    }
    const onError = () => {
      el.pause()
      setStatus('error')
    }
    const onEnded = () => {
      if (s.current.status === 'playing') partDone()
    }
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('error', onError)
    el.addEventListener('ended', onEnded)
    return () => {
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('error', onError)
      el.removeEventListener('ended', onEnded)
    }
  }, [el])

  // The clock: moves the bar along and notices the end of each part.
  useEffect(() => {
    if (status !== 'playing') return
    const id = setInterval(() => {
      const a = s.current.audio
      if (!a) return
      const i = s.current.index
      const end = a.parts[i].end ?? el.duration
      if (Number.isFinite(end) && el.currentTime >= end - END_SLACK) {
        partDone()
        return
      }
      setPosition(elapsed(a.parts, s.current.lengths, i, el.currentTime))
    }, TICK_MS)
    return () => clearInterval(id)
  }, [status])

  useEffect(() => {
    el.playbackRate = o.speed
    el.preservesPitch = true
  }, [o.speed])

  // Stop when the study window goes away.
  useEffect(() => () => el.pause(), [el])

  const length = audio ? trackLength(audio.parts, lengths) : 0

  return {
    status,
    audio,
    position,
    length,
    toggle: () => {
      const cur = s.current.status
      if (cur === 'playing') {
        el.pause()
        setStatus('paused')
      } else if (cur === 'paused') {
        resume()
        setStatus('playing')
      } else if (cur === 'ready') {
        play(s.current.position)
      }
    },
    seek: (t: number) => {
      const a = s.current.audio
      if (!a) return
      const target = Math.min(Math.max(0, t), trackLength(a.parts, s.current.lengths))
      setPosition(target)
      const { index, fileTime } = locate(a.parts, s.current.lengths, target)
      loadPart(index, fileTime)
      if (s.current.status === 'playing') resume()
    },
  }
}
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npm test -- tests/shared/audioTrack.test.ts tests/renderer/useChapterAudio.test.tsx`
Expected: PASS.

- [ ] **Step 7: Typecheck and commit**

```bash
git add src/shared/audioTrack.ts src/renderer/src/control/audioElement.ts src/renderer/src/control/useChapterAudio.ts tests/helpers/fakeAudio.ts tests/shared/audioTrack.test.ts tests/renderer/useChapterAudio.test.tsx
git commit -m "feat: play a chapter across its file parts"
```

---

### Task 8: The player bar in the study window

**Files:**
- Create: `src/renderer/src/control/AudioBar.tsx`
- Modify: `src/renderer/src/control/ReadingPane.tsx` (new optional prop `audio?: ReactNode`, shown at the bottom of the pane)
- Modify: `src/renderer/src/control/ControlScreen.tsx` (audio state, the player, Ctrl+Space)
- Modify: `src/renderer/src/control/keys.ts` (`{ type: 'audio' }`)
- Modify: `src/renderer/src/control/reading.css` (`.audio-bar`)
- Test: `tests/renderer/AudioBar.test.tsx`, `tests/renderer/AudioStudy.test.tsx`, `tests/renderer/keys.test.ts` (add a case)

**Interfaces:**
- Consumes: `useChapterAudio`, `ChapterAudioView` (Task 7); `AudioState`, `DEFAULT_AUDIO_PREFS`, `nextSpeed`, `AudioSpeed` (Task 1); `ControlApi.getAudioState`, `setAudioPrefs`, `onAudioState`, `onDownloadProgress` (Task 6); `FakeAudio`, `fakeAudios` (Task 7); `FAKE_AUDIO_STATE` (Task 6).
- Produces: `AudioBar` with props `{ chapter: ChapterRef | null; player: ChapterAudioView; speed: AudioSpeed; onSpeed(): void; onSettings(): void }`; `formatTime(t: number): string`; in `ControlScreen` a state `audioOpen` and a function `openAudioSettings()` that Task 9 renders the window for. `KeyAction` gains `{ type: 'audio' }`.

- [ ] **Step 1: Write the failing tests**

Add to `tests/renderer/keys.test.ts` (inside its existing `describe`, matching how its other cases call `keyToAction`):

```ts
  it('plays and pauses audio with Ctrl+Space, but not while typing', () => {
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: false })).toEqual({ type: 'audio' })
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: true })).toBeNull()
    expect(keyToAction({ key: ' ', ctrlKey: false, inputFocused: false })).toBeNull()
  })
```

`tests/renderer/AudioBar.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioBar, formatTime } from '../../src/renderer/src/control/AudioBar'
import type { ChapterAudioView } from '../../src/renderer/src/control/useChapterAudio'
import { BOOKS } from '../../src/shared/books'

const ACTS_13 = { bookId: BOOKS.find(b => b.osis === 'Acts')!.id, chapter: 13 }
let root: Root | null = null
let host: HTMLElement

function view(patch: Partial<ChapterAudioView> = {}): ChapterAudioView {
  return {
    status: 'ready',
    audio: { source: 'librivox', filling: true, voice: 'LibriVox (no Scourby for Acts)', parts: [] },
    position: 192,
    length: 465,
    toggle: vi.fn(),
    seek: vi.fn(),
    ...patch,
  }
}

function render(player: ChapterAudioView, extra: { onSpeed?: () => void; onSettings?: () => void } = {}) {
  host = document.createElement('div')
  root = createRoot(host)
  act(() =>
    root!.render(
      <AudioBar chapter={ACTS_13} player={player} speed={1.25} onSpeed={extra.onSpeed ?? vi.fn()} onSettings={extra.onSettings ?? vi.fn()} />,
    ),
  )
}

const btn = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('formatTime', () => {
  it('shows minutes and seconds, and hours past an hour', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(192.7)).toBe('3:12')
    expect(formatTime(3725)).toBe('1:02:05')
  })
})

describe('AudioBar', () => {
  it('shows the chapter, the time, the speed and the voice', () => {
    render(view())
    expect(host.textContent).toContain('Acts 13')
    expect(host.textContent).toContain('3:12 / 7:45')
    expect(host.textContent).toContain('1.25×')
    expect(host.textContent).toContain('LibriVox (no Scourby for Acts)')
    expect(btn('Play')!.disabled).toBe(false)
  })

  it('plays, pauses, jumps, changes speed and opens the settings', () => {
    const player = view()
    const onSpeed = vi.fn()
    const onSettings = vi.fn()
    render(player, { onSpeed, onSettings })
    act(() => btn('Play')!.click())
    expect(player.toggle).toHaveBeenCalled()
    const range = host.querySelector<HTMLInputElement>('input[type="range"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(range, '300')
      range.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(player.seek).toHaveBeenCalledWith(300)
    act(() => btn('Speed 1.25×')!.click())
    expect(onSpeed).toHaveBeenCalled()
    act(() => btn('Audio settings')!.click())
    expect(onSettings).toHaveBeenCalled()
  })

  it('shows Pause while playing', () => {
    render(view({ status: 'playing' }))
    expect(btn('Pause')).not.toBeNull()
  })

  it('offers to set up audio when there is none', () => {
    const onSettings = vi.fn()
    render(view({ status: 'unset', audio: null }), { onSettings })
    const setUp = [...host.querySelectorAll('button')].find(b => b.textContent === 'Set up audio…')!
    act(() => setUp.click())
    expect(onSettings).toHaveBeenCalled()
    expect(btn('Play')).toBeNull()
  })

  it('says when no voice has the chapter, or a file will not play', () => {
    render(view({ status: 'none', audio: null }))
    expect(host.textContent).toContain('No recording for Acts 13')
    expect(btn('Play')!.disabled).toBe(true)
    act(() => root!.unmount())
    render(view({ status: 'error' }))
    expect(host.textContent).toContain("Can't play this recording")
    expect(btn('Play')!.disabled).toBe(true)
  })
})
```

`tests/renderer/AudioStudy.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AudioState, ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})

afterEach(closeStudyWindow)

const READY: AudioState = { ...FAKE_AUDIO_STATE, librivox: { ...FAKE_AUDIO_STATE.librivox, count: 1189, ready: true } }
const audioFor = async (c: ChapterRef): Promise<ChapterAudio> => ({
  source: 'librivox',
  filling: false,
  voice: 'LibriVox',
  parts: [{ url: `bible-audio://librivox/${c.bookId}-${c.chapter}.mp3`, start: 0, end: 100 }],
})
const el = () => fakeAudios.at(-1)!
const bar = () => find('.audio-bar')!

describe('audio in the study window', () => {
  it('offers to set up audio when there is none', async () => {
    await openStudyWindow()
    expect(button('Set up audio…')).toBeDefined()
  })

  it('plays the chapter being read, and Ctrl+Space pauses it', async () => {
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    expect(bar().textContent).toContain('Genesis 1')
    expect(bar().textContent).toContain('LibriVox')
    await click(find('.audio-bar button[aria-label="Play"]'))
    expect(el().paused).toBe(false)
    await press(' ', { ctrlKey: true })
    expect(el().paused).toBe(true)
  })

  it('stops when you open another chapter', async () => {
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Play"]'))
    await click(button('Next chapter'))
    expect(title()).toBe('Genesis 2')
    expect(el().paused).toBe(true)
  })

  it('auto-continue moves the text on and keeps playing, without touching the display', async () => {
    const state: AudioState = { ...READY, prefs: { ...READY.prefs, autoContinue: true } }
    const getChapterAudio = vi.fn(audioFor)
    const api = await openStudyWindow({ getAudioState: async () => state, getChapterAudio })
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(find('.audio-bar button[aria-label="Play"]'))
    await settle(() => el().fire('ended'))
    await settle()
    expect(title()).toBe('Genesis 2')
    expect(getChapterAudio).toHaveBeenLastCalledWith({ bookId: 1, chapter: 2 })
    expect(el().paused).toBe(false)
    expect(api.present.mock.calls.length).toBe(sent)
  })

  it('saves a new speed', async () => {
    const api = await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Speed 1×"]'))
    expect(api.setAudioPrefs).toHaveBeenCalledWith({ speed: 1.25 })
  })
})
```

(`press` dispatches on `document.body`, which is not a text box, so Ctrl+Space reaches the shortcut.)

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/renderer/keys.test.ts tests/renderer/AudioBar.test.tsx tests/renderer/AudioStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add the shortcut to `src/renderer/src/control/keys.ts`**

Add `| { type: 'audio' }` to `KeyAction`, and in the `if (k.ctrlKey)` block, before `return null`:

```ts
    if (k.key === ' ' && !k.inputFocused) return { type: 'audio' }
```

- [ ] **Step 4: Write `src/renderer/src/control/AudioBar.tsx`**

```tsx
import type { AudioSpeed } from '../../../shared/audio'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import type { ChapterAudioView } from './useChapterAudio'

interface Props {
  /** The chapter the bar plays; null when there is none. */
  chapter: ChapterRef | null
  player: ChapterAudioView
  speed: AudioSpeed
  onSpeed(): void
  onSettings(): void
}

/** "3:12", or "1:02:05" past an hour. */
export function formatTime(t: number): string {
  const s = Math.max(0, Math.floor(t))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** The slim player under the reading pane. */
export function AudioBar({ chapter, player, speed, onSpeed, onSettings }: Props) {
  if (player.status === 'unset') {
    return (
      <div className="audio-bar" role="group" aria-label="Audio">
        <button type="button" className="btn" onClick={onSettings}>
          Set up audio…
        </button>
      </div>
    )
  }
  const playing = player.status === 'playing'
  const canPlay = player.status === 'ready' || player.status === 'playing' || player.status === 'paused'
  const message =
    player.status === 'none'
      ? chapter
        ? `No recording for ${chapterLabel(chapter)}`
        : 'No chapter to play'
      : player.status === 'error'
        ? "Can't play this recording"
        : null
  return (
    <div className="audio-bar" role="group" aria-label="Audio">
      <button
        type="button"
        className="btn audio-bar__play"
        aria-label={playing ? 'Pause' : 'Play'}
        title={playing ? 'Pause (Ctrl+Space)' : 'Play (Ctrl+Space)'}
        disabled={!canPlay}
        onClick={player.toggle}
      >
        {playing ? '⏸' : '▶'}
      </button>
      {chapter && <span className="audio-bar__chapter">{chapterLabel(chapter)}</span>}
      {message ? (
        <span className="audio-bar__message">{message}</span>
      ) : (
        <>
          <input
            type="range"
            className="audio-bar__progress"
            aria-label="Position in the chapter"
            min={0}
            max={player.length}
            step={0.1}
            value={Math.min(player.position, player.length)}
            disabled={!canPlay || player.length === 0}
            onChange={e => player.seek(Number(e.target.value))}
          />
          <span className="audio-bar__time">
            {formatTime(player.position)} / {player.length > 0 ? formatTime(player.length) : '–:––'}
          </span>
        </>
      )}
      <button type="button" className="btn" aria-label={`Speed ${speed}×`} title="Reading speed" onClick={onSpeed}>
        {speed}×
      </button>
      {player.audio && <span className="audio-bar__voice">{player.audio.voice}</span>}
      <button type="button" className="icon-btn" aria-label="Audio settings" title="Audio settings" onClick={onSettings}>
        ⚙
      </button>
    </div>
  )
}
```

- [ ] **Step 5: Show it in `src/renderer/src/control/ReadingPane.tsx`**

Add to `Props`:

```ts
  /** The audio bar, always at the bottom of the pane (also when a map is in front). */
  audio?: ReactNode
```

and render `{props.audio}` right after the closing `</div>` of `reading-pane__text` (before the `HighlightToolbar`).

- [ ] **Step 6: Style it in `src/renderer/src/control/reading.css`**

```css
.audio-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border);
}

.audio-bar__play {
  min-width: 36px;
}

.audio-bar__progress {
  flex: 1;
  min-width: 80px;
}

.audio-bar__chapter,
.audio-bar__time,
.audio-bar__voice,
.audio-bar__message {
  font-size: 13px;
  white-space: nowrap;
}

.audio-bar__voice,
.audio-bar__message {
  flex-shrink: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--muted);
}

.audio-bar__message {
  flex: 1;
}
```

- [ ] **Step 7: Wire it into `src/renderer/src/control/ControlScreen.tsx`**

Imports: `AudioBar` from `./AudioBar`; `useChapterAudio` from `./useChapterAudio`; `DEFAULT_AUDIO_PREFS, nextSpeed, type AudioState` from `../../../shared/audio`.

State and subscriptions (near the other `useState`/`useEffect` blocks):

```ts
  const [audioState, setAudioState] = useState<AudioState | null>(null)
  const [audioOpen, setAudioOpen] = useState(false)
  useEffect(() => {
    void api().getAudioState().then(setAudioState)
    const offs = [
      api().onAudioState(setAudioState),
      api().onDownloadProgress(download => setAudioState(s => (s ? { ...s, download } : s))),
    ]
    return () => offs.forEach(off => off())
  }, [])
  const audioPrefs = audioState?.prefs ?? DEFAULT_AUDIO_PREFS
```

The player, after `reading`, `selection` and `prefs` exist:

```ts
  // The chapter being read; in Selected verses view, the chapter of the first selected passage.
  const first = selection.passages[0]
  const audioChapter: ChapterRef | null =
    prefs.view === 'selected' ? (first ? { bookId: first.bookId, chapter: first.startChapter } : null) : reading.chapter
  const player = useChapterAudio({
    chapter: ready ? audioChapter : null,
    speed: audioPrefs.speed,
    autoContinue: audioPrefs.autoContinue,
    configured: audioState !== null && (audioState.prefs.ownFolder !== null || audioState.librivox.count > 0),
    // Not speed or auto-continue: changing those must not restart the chapter.
    libraryKey: audioState
      ? [audioPrefs.preferred, audioPrefs.ownName, audioPrefs.ownFolder, audioPrefs.librivoxFolder, audioState.own.count, audioState.librivox.count].join('|')
      : '',
    // Auto-continue moves the reading pane on like the Next button would, but leaves a map in front where it is.
    onAdvance: next => {
      updatePrefs({ view: 'chapter' })
      reading.open(next)
    },
  })
  const openAudioSettings = () => {
    setAudioOpen(true)
    void api().getAudioState(true).then(setAudioState)
  }
  const stepSpeed = () => void api().setAudioPrefs({ speed: nextSpeed(audioPrefs.speed) }).then(setAudioState)
```

(`ready` is the existing `index !== null && savedPrefs !== null`; declare the player after it.)

Pass the bar to the reading pane:

```tsx
          audio={
            audioState && (
              <AudioBar chapter={audioChapter} player={player} speed={audioPrefs.speed} onSpeed={stepSpeed} onSettings={openAudioSettings} />
            )
          }
```

Shortcut: add `toggleAudio: player.toggle` to both `latest` objects (the `useRef` initial value and the assignment), add `audioOpen` to `dialogOpen` (`const dialogOpen = exportOpen || styleOpen || audioOpen`), and in the key handler, before the final `else cur.presenting.toggleBlank()`:

```ts
      else if (action.type === 'audio') cur.toggleAudio()
```

(Task 9 renders the window when `audioOpen` is true; until then `audioOpen` is set but nothing is shown.)

- [ ] **Step 8: Run the tests to see them pass**

Run: `npm test -- tests/renderer/keys.test.ts tests/renderer/AudioBar.test.tsx tests/renderer/AudioStudy.test.tsx`
Expected: PASS. Then the whole suite, `npm test`, and `npm run typecheck`: every older study-window test still passes (they get `FAKE_AUDIO_STATE`, so the bar shows "Set up audio…").

- [ ] **Step 9: Commit**

```bash
git add src/renderer/src/control/AudioBar.tsx src/renderer/src/control/ReadingPane.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/keys.ts src/renderer/src/control/reading.css tests/renderer/AudioBar.test.tsx tests/renderer/AudioStudy.test.tsx tests/renderer/keys.test.ts
git commit -m "feat: audio bar under the reading pane"
```

---

### Task 9: The Audio settings window

**Files:**
- Create: `src/renderer/src/control/AudioSettings.tsx`
- Modify: `src/renderer/src/control/ControlScreen.tsx` (render it when `audioOpen`)
- Modify: `src/renderer/src/control/control.css` (`.audio-settings`)
- Test: `tests/renderer/AudioSettings.test.tsx`, `tests/renderer/AudioStudy.test.tsx` (add a case)

**Interfaces:**
- Consumes: `AudioState`, `AudioPrefs`, `AudioSource`, `TOTAL_CHAPTERS` (Task 1); `ControlApi.setAudioPrefs`, `chooseAudioFolder`, `startLibrivoxDownload`, `cancelLibrivoxDownload` (Task 6); `audioOpen`, `openAudioSettings` (Task 8).
- Produces: `AudioSettings` with props `{ state: AudioState; onPrefs(patch: Partial<AudioPrefs>): void; onChooseFolder(kind: AudioSource): void; onDownload(): void; onCancel(): void; onClose(): void }`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/AudioSettings.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioSettings } from '../../src/renderer/src/control/AudioSettings'
import type { AudioState } from '../../src/shared/audio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'

let root: Root | null = null
let host: HTMLElement
const handlers = () => ({ onPrefs: vi.fn(), onChooseFolder: vi.fn(), onDownload: vi.fn(), onCancel: vi.fn(), onClose: vi.fn() })

function render(state: AudioState, h = handlers()) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<AudioSettings state={state} {...h} />))
  return h
}

const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text || b.getAttribute('aria-label') === text)!
const text = () => host.textContent ?? ''

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('AudioSettings', () => {
  it('offers the LibriVox download into the default folder', () => {
    const h = render(FAKE_AUDIO_STATE)
    expect(text()).toContain('C:\\Docs\\Bible Display Audio')
    expect(text()).toContain('Michael Armenta')
    act(() => button('Download (2.9 GB)').click())
    expect(h.onDownload).toHaveBeenCalled()
    act(() => button('Change…').click())
    expect(h.onChooseFolder).toHaveBeenCalledWith('librivox')
  })

  it('shows progress and can cancel', () => {
    const h = render({
      ...FAKE_AUDIO_STATE,
      download: { kind: 'running', filesDone: 34, filesTotal: 127, bytesDone: 1.1e9, bytesTotal: 2.9e9 },
    })
    expect(text()).toContain('Downloading 34 of 127 — 1.1 GB of 2.9 GB')
    expect(host.querySelector('progress')).not.toBeNull()
    expect(button('Change…').disabled).toBe(true)
    act(() => button('Cancel').click())
    expect(h.onCancel).toHaveBeenCalled()
  })

  it('says when the reading is ready, or partly there, or what went wrong', () => {
    render({ ...FAKE_AUDIO_STATE, librivox: { count: 1189, ready: true, totalBytes: 2.9e9 } })
    expect(text()).toContain('Ready: all 1,189 chapters')
    act(() => root!.unmount())
    render({ ...FAKE_AUDIO_STATE, librivox: { count: 1000, ready: false, totalBytes: 2.9e9 }, download: { kind: 'error', message: 'Could not download x' } })
    expect(text()).toContain('1,000 of 1,189 chapters downloaded.')
    expect(button('Download the rest')).toBeDefined()
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not download x')
  })

  it('shows own recordings, their name, and what did not match', () => {
    const state: AudioState = {
      ...FAKE_AUDIO_STATE,
      prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'C:\\Scourby', ownName: 'Scourby', preferred: 'own' },
      own: { count: 1161, summary: '1,161 chapters found. Missing: Acts', unmatched: ['notes.mp3'], duplicates: ['Gen_1.mp3'] },
    }
    const h = render(state)
    expect(text()).toContain('C:\\Scourby')
    expect(text()).toContain('1,161 chapters found. Missing: Acts')
    expect(text()).toContain('Gen_1.mp3')
    expect(text()).not.toContain('notes.mp3')
    act(() => button('Show unmatched files (1)').click())
    expect(text()).toContain('notes.mp3')
    act(() => button('Choose…').click())
    expect(h.onChooseFolder).toHaveBeenCalledWith('own')
    expect(host.querySelector<HTMLInputElement>('input[value="own"]')!.checked).toBe(true)
  })

  it('saves the preferred voice, the name and auto-continue', () => {
    const h = render(FAKE_AUDIO_STATE)
    act(() => host.querySelector<HTMLInputElement>('input[value="own"]')!.click())
    expect(h.onPrefs).toHaveBeenCalledWith({ preferred: 'own' })
    const name = host.querySelector<HTMLInputElement>('input[aria-label="Name of your recordings"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Scourby')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => name.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    expect(h.onPrefs).toHaveBeenCalledWith({ ownName: 'Scourby' })
    act(() => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
    expect(h.onPrefs).toHaveBeenCalledWith({ autoContinue: true })
  })

  it('closes with Esc or the close button', () => {
    const h = render(FAKE_AUDIO_STATE)
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    act(() => button('Close audio settings').click())
    expect(h.onClose).toHaveBeenCalledTimes(2)
  })
})
```

Add to `tests/renderer/AudioStudy.test.tsx`:

```tsx
  it('opens Audio settings from the bar, looking at the folders again', async () => {
    const api = await openStudyWindow()
    await click(button('Set up audio…'))
    expect(find('[role="dialog"][aria-label="Audio settings"]')).not.toBeNull()
    expect(api.getAudioState).toHaveBeenLastCalledWith(true)
    await click(button('Download (2.9 GB)'))
    expect(api.startLibrivoxDownload).toHaveBeenCalled()
  })
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/renderer/AudioSettings.test.tsx tests/renderer/AudioStudy.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Write `src/renderer/src/control/AudioSettings.tsx`**

```tsx
import { useEffect, useState } from 'react'
import { TOTAL_CHAPTERS, type AudioPrefs, type AudioSource, type AudioState } from '../../../shared/audio'

interface Props {
  state: AudioState
  onPrefs(patch: Partial<AudioPrefs>): void
  onChooseFolder(kind: AudioSource): void
  onDownload(): void
  onCancel(): void
  onClose(): void
}

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`
const count = (n: number) => n.toLocaleString('en-US')

export function AudioSettings({ state, onPrefs, onChooseFolder, onDownload, onCancel, onClose }: Props) {
  const { prefs, own, librivox, download } = state
  const [name, setName] = useState(prefs.ownName)
  const [showUnmatched, setShowUnmatched] = useState(false)
  const librivoxFolder = prefs.librivoxFolder ?? state.defaultLibrivoxFolder
  const running = download.kind === 'running'

  // Runs before the study window's own key handler, so Esc only closes this window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const saveName = () => {
    if (name.trim() !== prefs.ownName) onPrefs({ ownName: name })
  }

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Audio settings">
      <div className="help-panel audio-settings">
        <h2>Audio settings</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close audio settings" autoFocus onClick={onClose}>
          ✕
        </button>

        <fieldset className="audio-settings__voice">
          <legend>Preferred voice</legend>
          <label>
            <input type="radio" name="voice" value="librivox" checked={prefs.preferred === 'librivox'} onChange={() => onPrefs({ preferred: 'librivox' })} />{' '}
            LibriVox
          </label>
          <label>
            <input type="radio" name="voice" value="own" checked={prefs.preferred === 'own'} onChange={() => onPrefs({ preferred: 'own' })} />{' '}
            {prefs.ownName}
          </label>
          <p className="muted">When the preferred voice has no recording of a chapter, the other one reads it.</p>
        </fieldset>

        <section className="audio-settings__section" aria-label="LibriVox reading">
          <h3>LibriVox reading</h3>
          <p className="muted">The King James Bible read by Michael Armenta, for LibriVox. Public domain.</p>
          <div className="audio-settings__folder">
            <span className="audio-settings__path" title={librivoxFolder}>
              {librivoxFolder}
            </span>
            <button type="button" className="btn" disabled={running} onClick={() => onChooseFolder('librivox')}>
              Change…
            </button>
          </div>
          {running ? (
            <div className="audio-settings__download">
              <progress max={download.bytesTotal || 1} value={download.bytesDone} />
              <span>
                Downloading {download.filesDone} of {download.filesTotal} — {gb(download.bytesDone)} of {gb(download.bytesTotal)}
              </span>
              <button type="button" className="btn" onClick={onCancel}>
                Cancel
              </button>
            </div>
          ) : librivox.ready ? (
            <p>Ready: all {count(TOTAL_CHAPTERS)} chapters</p>
          ) : (
            <div className="audio-settings__download">
              {librivox.count > 0 && (
                <span>
                  {count(librivox.count)} of {count(TOTAL_CHAPTERS)} chapters downloaded.
                </span>
              )}
              <button type="button" className="btn btn--primary" onClick={onDownload}>
                {librivox.count > 0 ? 'Download the rest' : `Download (${gb(librivox.totalBytes)})`}
              </button>
            </div>
          )}
          {download.kind === 'error' && (
            <p className="error-text" role="alert">
              {download.message}
            </p>
          )}
        </section>

        <section className="audio-settings__section" aria-label="My recordings">
          <h3>My recordings</h3>
          <label className="audio-settings__name">
            Name{' '}
            <input
              type="text"
              aria-label="Name of your recordings"
              maxLength={40}
              value={name}
              onChange={e => setName(e.target.value)}
              onBlur={saveName}
              onKeyDown={e => e.key === 'Enter' && saveName()}
            />
          </label>
          <div className="audio-settings__folder">
            <span className="audio-settings__path" title={prefs.ownFolder ?? ''}>
              {prefs.ownFolder ?? 'No folder chosen'}
            </span>
            <button type="button" className="btn" onClick={() => onChooseFolder('own')}>
              Choose…
            </button>
          </div>
          {prefs.ownFolder && <p>{own.summary}</p>}
          {own.unmatched.length > 0 && (
            <>
              <button type="button" className="link-btn" aria-expanded={showUnmatched} onClick={() => setShowUnmatched(v => !v)}>
                {showUnmatched ? 'Hide' : 'Show'} unmatched files ({own.unmatched.length})
              </button>
              {showUnmatched && (
                <ul className="audio-settings__unmatched">
                  {own.unmatched.map(n => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {own.duplicates.length > 0 && <p className="muted">Second copies, not played: {own.duplicates.join(', ')}</p>}
        </section>

        <label className="audio-settings__continue">
          <input type="checkbox" checked={prefs.autoContinue} onChange={e => onPrefs({ autoContinue: e.target.checked })} /> Auto-continue into
          the next chapter
        </label>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Render it in `ControlScreen.tsx`** (beside the `TextStyleDialog` block)

```tsx
      {audioOpen && audioState && (
        <AudioSettings
          state={audioState}
          onPrefs={patch => void api().setAudioPrefs(patch).then(setAudioState)}
          onChooseFolder={kind => void api().chooseAudioFolder(kind).then(setAudioState)}
          onDownload={() => void api().startLibrivoxDownload()}
          onCancel={() => void api().cancelLibrivoxDownload()}
          onClose={() => setAudioOpen(false)}
        />
      )}
```

- [ ] **Step 5: Style it in `src/renderer/src/control/control.css`**

```css
.audio-settings {
  max-width: 560px;
}

.audio-settings__voice {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.audio-settings__voice p {
  flex-basis: 100%;
  margin: 4px 0 0;
}

.audio-settings__section {
  margin-top: 12px;
}

.audio-settings__folder,
.audio-settings__download {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}

.audio-settings__path {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.audio-settings__download progress {
  flex: 1;
}

.audio-settings__unmatched {
  max-height: 120px;
  margin: 4px 0;
  overflow-y: auto;
  font-size: 13px;
}

.audio-settings__continue {
  display: block;
  margin-top: 12px;
}
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npm test -- tests/renderer/AudioSettings.test.tsx tests/renderer/AudioStudy.test.tsx`
Expected: PASS. Then `npm test` and `npm run typecheck`.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/AudioSettings.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/AudioSettings.test.tsx tests/renderer/AudioStudy.test.tsx
git commit -m "feat: Audio settings window"
```

---

### Task 10: Help, README, license and packaging

**Files:**
- Create: `AUDIO-LICENSE.txt`
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`, `package.json`
- Test: `tests/renderer/HelpPanel.test.tsx` (add a case)

**Interfaces:** none new.

- [ ] **Step 1: Write the failing test** (add to `tests/renderer/HelpPanel.test.tsx`)

```tsx
  it('explains listening to the Bible', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['Listening to the Bible', 'Ctrl+Space', 'LibriVox', 'Michael Armenta', 'My recordings', 'Auto-continue', 'Genesis 01.mp3']) {
      expect(out).toContain(text)
    }
  })
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add a section to `HelpPanel.tsx`** after the Maps section (before "Saving and printing"), in the same style as its neighbours:

```tsx
        <h3>Listening to the Bible</h3>
        <p>
          The bar at the bottom of the reading pane reads the chapter you are reading aloud. The sound comes from this computer,
          never from the display, and the display does not change.
        </p>
        <ul>
          <li>
            <strong>Set up audio…</strong> (or <strong>⚙</strong>) opens Audio settings. <strong>Download</strong> fetches the
            free LibriVox reading, read by Michael Armenta (2.9 GB), once into a folder you choose; after that it works without
            the internet. If the download stops, press it again and it carries on where it left off.
          </li>
          <li>
            <strong>My recordings</strong>: choose a folder of chapter recordings you own, one MP3 per chapter, named like{' '}
            <code>Genesis 01.mp3</code>, <code>Psalm 023.mp3</code> or <code>Jude.mp3</code>, and give them a name, such as
            Scourby. Files that could not be matched to a chapter are listed there.
          </li>
          <li>
            <strong>Preferred voice</strong>: when it has no recording of a chapter, the other voice reads it, and the bar says
            so.
          </li>
          <li>
            <strong>▶</strong> / <strong>⏸</strong> or <strong>Ctrl+Space</strong> plays and pauses. Drag the bar to jump.
            The speed button steps through 0.75×, 1×, 1.25× and 1.5×.
          </li>
          <li>
            Opening another chapter stops the reading. With <strong>Auto-continue</strong> ticked, it goes on into the next
            chapter and the text moves with it.
          </li>
        </ul>
```

Also add Ctrl+Space to the "Keyboard shortcuts" list, in the same form as its other entries: **Ctrl+Space** — play or pause the chapter's audio.

- [ ] **Step 4: Run it to see it pass**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: PASS.

- [ ] **Step 5: Add a section to `README.md`** after "### Presenting":

```markdown
### Listening

- The bar under the reading pane plays the chapter being read: **▶/⏸** or **Ctrl+Space**, drag to jump, speed 0.75×–1.5×. Opening another chapter stops it; **Auto-continue** goes on into the next chapter. Audio never changes the display.
- **⚙ Audio settings**: download the free LibriVox KJV reading (Michael Armenta, public domain, 2.9 GB) once into a folder you choose (`Documents\Bible Display Audio` unless you change it), and/or choose a folder of your own chapter recordings (`Genesis 01.mp3`, `Psalm 023.mp3`, `Jude.mp3`…). Pick the preferred voice; the other reads the chapters it lacks. See `AUDIO-LICENSE.txt`.
```

and under "## Development", a new subsection:

```markdown
### Rebuilding the audio timing table

`resources/audio/librivox-files.json` (the LibriVox files and their chapters) comes from `npm run import-librivox-list`.
`resources/audio/librivox-timings.json` (where each chapter starts) comes from `npm run import-audio-timings`, which
downloads the reading into `data/source/audio/` and finds the chapter announcements with Whisper. Set Whisper up once:

    py -3.11 -m venv data\source\audio\.venv
    data\source\audio\.venv\Scripts\pip install faster-whisper

Corrections go in `data/audio/timing-fixes.json`. `npm run check-audio` checks both files (`npm run dist` runs it).
```

- [ ] **Step 6: Write `AUDIO-LICENSE.txt`**

```text
Bible Display — audio

The LibriVox reading
  "Bible (KJV), Complete", read by Michael Armenta for LibriVox (https://librivox.org/), is in the
  public domain. Bible Display downloads it, when you ask it to, from the Internet Archive
  (https://archive.org/details/bible_kjv_complete_2001_librivox) onto your computer.

The chapter timing table
  The table of where each chapter starts in the LibriVox files is part of Bible Display and is
  covered by LICENSE.txt.

Your own recordings
  Recordings you choose under "My recordings" stay where they are. Bible Display only plays them;
  it never copies, uploads or shares them. You are responsible for having the right to use them.
```

- [ ] **Step 7: Package the audio files in `package.json`**

Add to `build.extraResources`:

```json
      {
        "from": "resources/audio/librivox-files.json",
        "to": "audio/librivox-files.json"
      },
      {
        "from": "resources/audio/librivox-timings.json",
        "to": "audio/librivox-timings.json"
      },
      {
        "from": "AUDIO-LICENSE.txt",
        "to": "AUDIO-LICENSE.txt"
      }
```

and make `dist` check the audio first:

```json
    "dist": "node scripts/check-maps.mjs && npm run check-audio && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
```

(Until Task 11 writes the timing table, `npm run dist` stops at the check. Do not run `dist`.)

- [ ] **Step 8: Typecheck, full tests, commit**

Run: `npm run typecheck` and `npm test`. Expected: clean, all pass.

```bash
git add AUDIO-LICENSE.txt src/renderer/src/control/HelpPanel.tsx README.md package.json tests/renderer/HelpPanel.test.tsx
git commit -m "docs: explain listening in Help and the README; package the audio data"
```

---

### Task 11: Build the timing table (with the user's agreement)

**Files:**
- Create: `resources/audio/librivox-timings.json` (generated)
- Modify: `data/audio/timing-fixes.json` (only if needed)

**Interfaces:** consumes everything from Tasks 2–4.

This task installs software and downloads 2.9 GB, so it needs the user's agreement first. **The controller stops and asks**, in one paragraph at the end of a message: "May I install faster-whisper into a private Python environment in `data\source\audio\.venv` (about 1 GB with its model), download the LibriVox reading (2.9 GB) into `data\source\audio`, and run the transcription in the background for several hours?" Do nothing below until the user says yes.

- [ ] **Step 1: Set up Whisper**

```bash
py -3.11 -m venv data/source/audio/.venv
data/source/audio/.venv/Scripts/pip install faster-whisper
```

Expected: installs without errors. Check: `data/source/audio/.venv/Scripts/python -c "import faster_whisper; print('ok')"` prints `ok`.

- [ ] **Step 2: Try one short file first**

Download and transcribe Obadiah alone to see the words come out (it is one 5-minute file):

```bash
curl -s -A "audio-import-script/1.0" -L -o data/source/audio/bible_082_kjv_64kb.mp3 https://archive.org/download/bible_kjv_complete_2001_librivox/bible_082_kjv_64kb.mp3
mkdir -p data/source/audio/words
data/source/audio/.venv/Scripts/python data/audio/transcribe.py data/source/audio/bible_082_kjv_64kb.mp3 data/source/audio/words/bible_082_kjv_64kb.json
```

Expected: the JSON's first words include the LibriVox notice and "Obadiah". Note how long it took (it predicts the full run: about 100 hours of audio in all).

- [ ] **Step 3: Run the whole job in the background**

Run `npm run import-audio-timings` in the background, its output to a log in the job's temp folder. It downloads the remaining files (skipping Obadiah), then transcribes them one by one; a re-run skips finished transcripts. Tell the user it has started and roughly how long it will take.

- [ ] **Step 4: Deal with problems**

If the script ends listing problems (an announcement not found, a check failure), look at the transcript words around the expected place (`data/source/audio/words/<file>.json`) and write the correct parts into `data/audio/timing-fixes.json`. Re-run `npm run import-audio-timings` (fast now: transcripts are kept). Repeat until it writes the table.

- [ ] **Step 5: Check and commit**

Run: `npm run check-audio`
Expected: `Audio timings are good: 1189 chapters in 127 files.`

```bash
git add resources/audio/librivox-timings.json data/audio/timing-fixes.json
git commit -m "feat: chapter timings for the LibriVox reading"
```

---

### Task 12: The real-app check (with the user watching)

**Files:** none (fixes found here are their own commits).

Only with the user present and agreeing: they watch and click. Use a copy of the user's settings, never the installed app's.

- [ ] **Step 1: Prepare**

Copy the user's settings folder (`%APPDATA%\BibleDisplay`) to a scratch folder in the job's temp folder, and start the app from source on that copy:

```bash
npx electron-vite dev -- --user-data-dir="<job tmp>/audio-check-settings"
```

- [ ] **Step 2: Ask the user to try each of these, and note what happens**

1. The bar shows **Set up audio…**; it opens Audio settings.
2. Under LibriVox, **Change…** to `D:\Source\repos\BibleDisplay\data\source\audio` (already downloaded in Task 11): it says "Ready: all 1,189 chapters".
3. Under My recordings, name them "Scourby" and choose `C:\Users\Bob\Documents\Audio Bible Scourby`: "1,161 chapters found. Missing: Acts"; no unmatched files.
4. Preferred voice Scourby. Genesis 1 plays in Scourby's voice; pause and play carry on; dragging the bar jumps; speed changes keep the pitch; Ctrl+Space works.
5. Acts 13 says "LibriVox (no Scourby for Acts)" and plays from "Chapter thirteen".
6. Acts 10 plays across the file change without a gap or repeat; the time runs on smoothly.
7. Listening check — each starts at its announcement: Genesis 1, Deuteronomy 25 (and on through its second file), Psalm 119, Obadiah, Matthew 1, Acts 10, Philemon, 3 John, Revelation 22 (with LibriVox preferred, so these are LibriVox).
8. Auto-continue ticked: near the end of a chapter (drag close to the end), it moves to the next chapter and keeps reading. While presenting with Follow ticked, the display does not change.
9. Opening another chapter stops the reading.
10. Download check: change the LibriVox folder to a new empty scratch folder, press Download, then Cancel after a file or two; press it again and it carries on; close the app mid-download and reopen: no `.part` file remains. Then set the folder back.
11. Opening a map: the bar stays at the bottom and keeps playing.

- [ ] **Step 3: Close the app** (only the one you started), and report to the user what worked and anything that did not. Fix problems as separate commits with tests, then re-run `npm test` and `npm run typecheck`.

- [ ] **Step 4: Check the unpacked build carries the audio data**

```bash
npm run build && npx electron-builder --win --dir
```

Expected: `release/win-unpacked/resources/audio/librivox-files.json`, `librivox-timings.json` and `release/win-unpacked/resources/AUDIO-LICENSE.txt` exist.
