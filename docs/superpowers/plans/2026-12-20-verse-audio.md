# Start the Audio on Any Verse: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Right-click a verse and the chapter audio plays from the start of that verse (LibriVox for everyone, and the user's own recordings once their verse times are made), and any wrong start can be corrected while listening.

**Architecture:**
- Verse starts come from Whisper word times aligned to the KJV text, using one aligner in `data/lib/audio/alignVerses.ts`.
- LibriVox starts are built once from the transcripts that already exist, and ship as `resources/audio/librivox-verses.json`.
- Starts for the user's own recordings are made by a script run on this computer. It writes `Bible Display verse times.json` into the recordings folder.
- The main process attaches the starts to `ChapterAudio`, with the user's corrections applied from user.db.
- The study window adds the right-click items and seeks the player.

**Tech Stack:** Electron 44, React 19, TypeScript, better-sqlite3, Vitest (jsdom), Playwright `_electron`, faster-whisper (Python venv in `data/source/audio/.venv`).

**Spec:** `docs/superpowers/specs/2026-12-20-verse-audio-design.md`

## Global Constraints

- **Code style:** no semicolons, single quotes, 2-space indent, comments in plain English. Follow the surrounding code.
- **Never `git add -A` or `git add .`:** add files by name. The untracked files `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp`, `docs/superpowers/plans/additional features.txt` and `videos/voiceover.html` stay untracked.
- **Commits** end with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Copyright:** nothing made from the user's own (Scourby) recordings goes into the repo or the installer. Never run the own-recordings script on the user's real recordings folder during development; use a copy in a temp folder.
- **Private data:** e2e tests use temporary user-data folders only, never `%APPDATA%\BibleDisplay`.
- **Numbers** (verbatim from the spec):
  - "Play from verse" seeks 0.15 s before the start.
  - "Verse N starts here" subtracts 0.3 s.
  - A nudge is ½ second.
  - Starts are rounded to 0.01 s.
- **File names** (verbatim):
  - `resources/audio/librivox-verses.json`
  - `Bible Display verse times.json`
  - user.db table `verse_time_fixes`.
- **Menu wording** (verbatim):
  - **Play from verse 16**
  - **Verse 16 starts here**
  - **Start ½ second earlier**
  - **Start ½ second later**
  - **Use the automatic time**
- **Running tests:**
  - `npm test -- <path>` runs Vitest through Electron's Node.
  - `npm run typecheck` runs tsc.
  - `npm run e2e -- <spec>` builds and runs Playwright.

## Files

| File | Responsibility |
|---|---|
| `src/shared/verseStarts.ts` (new) | Constants, file formats, checks, corrections, fix keys |
| `data/lib/audio/alignVerses.ts` (new) | Whisper words + verse texts → verse starts |
| `data/import-verse-times.ts` (new) | Builds `resources/audio/librivox-verses.json` |
| `data/own-verse-times.ts` (new) | Makes `Bible Display verse times.json` for a recordings folder |
| `scripts/check-audio.ts` | Also checks the LibriVox verse starts |
| `src/main/audio/ownVerses.ts` (new) | Reads the own folder's verse-times file, keeps entries that still fit |
| `src/main/audio/audioLibrary.ts` | Puts verse starts and fix keys on `ChapterAudio` |
| `src/main/userDb.ts` | `verse_time_fixes` table |
| `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts` | Corrections applied on read; `setVerseFix` |
| `src/renderer/src/control/useChapterAudio.ts` | `playFrom`, `fixVerse` |
| `src/renderer/src/control/verseAudioMenu.ts` (new) | Which verse-audio items a right-click gets |
| `src/renderer/src/control/PreviewMenu.tsx`, `ReadingPane.tsx`, `ControlScreen.tsx` | The menu items and their actions |
| `src/renderer/src/control/HelpPanel.tsx`, `README.md` | Documentation |
| `e2e/verse-audio.spec.ts`, `e2e/fixtures/John 03.mp3` (new) | End-to-end check |

---

### Task 1: Shared verse-start rules

**Files:**
- Create: `src/shared/verseStarts.ts`
- Test: `tests/shared/verseStarts.test.ts`

**Interfaces:**
- Produces:
  - **Constants:** `VERSE_LEAD`, `REACTION`, `NUDGE`, `OWN_VERSE_FILE`.
  - **Types:** `LibrivoxVerses`, `OwnVerseEntry`, `OwnVerseTimes`, `VerseFixes`, `VerseTimed`.
  - **Functions:**
    - `roundTime(t): number`
    - `playFromTime(starts, verse): number`
    - `checkVerseFix(starts, verse, t): string | null`
    - `applyVerseFixes(auto, fixes): { starts; fixed }`
    - `checkVerseList(starts: unknown, verseCount, length?): string | null`
    - `withVerseFixes<T extends VerseTimed>(audio: T | null, fixesFor): T | null`
    - `librivoxFixKey(chapterKey)`
    - `ownFixKey(fileName, size)`
    - `parseOwnVerseTimes(text): OwnVerseTimes | null`
    - `entryFits(entry, size, modified): boolean`

- [ ] **Step 1: Write the failing tests**

`tests/shared/verseStarts.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  applyVerseFixes,
  checkVerseFix,
  checkVerseList,
  entryFits,
  librivoxFixKey,
  ownFixKey,
  parseOwnVerseTimes,
  playFromTime,
  roundTime,
  withVerseFixes,
} from '../../src/shared/verseStarts'

describe('playFromTime', () => {
  it('starts 0.15 s before the verse', () => expect(playFromTime([0.4, 5, 9.2], 2)).toBeCloseTo(4.85))
  it('never before the chapter starts', () => expect(playFromTime([0.1, 5], 1)).toBe(0))
})

describe('checkVerseFix', () => {
  const s = [1, 5, 9]
  it('accepts a start between the neighbours', () => expect(checkVerseFix(s, 2, 6)).toBeNull())
  it('refuses one at or before the verse before', () => expect(checkVerseFix(s, 2, 1)).toBe('Verse 2 must start after verse 1.'))
  it('refuses one at or after the verse after', () => expect(checkVerseFix(s, 2, 9)).toBe('Verse 2 must start before verse 3.'))
  it('refuses a time before the chapter', () =>
    expect(checkVerseFix(s, 1, -0.1)).toBe('Verse 1 cannot start before the chapter does.'))
  it('the last verse has no verse after', () => expect(checkVerseFix(s, 3, 100)).toBeNull())
  it('refuses a verse the chapter does not have', () => expect(checkVerseFix(s, 4, 10)).toBe('There is no such verse.'))
})

describe('applyVerseFixes', () => {
  it('puts the corrections in and lists them', () =>
    expect(applyVerseFixes([1, 5, 9], { 2: 6 })).toEqual({ starts: [1, 6, 9], fixed: [2] }))
  it('leaves out a correction that no longer fits', () =>
    expect(applyVerseFixes([1, 5, 9], { 2: 10, 3: 12 })).toEqual({ starts: [1, 5, 12], fixed: [3] }))
  it('checks each correction against the ones before it', () =>
    expect(applyVerseFixes([1, 5, 9], { 1: 4, 2: 4.5 })).toEqual({ starts: [4, 4.5, 9], fixed: [1, 2] }))
})

describe('checkVerseList', () => {
  it('accepts rising starts, one per verse, inside the chapter', () => expect(checkVerseList([0, 2, 3.5], 3, 10)).toBeNull())
  it('wants one start per verse', () => expect(checkVerseList([0, 2], 3)).toBe('2 starts for 3 verses'))
  it('wants rising starts', () => expect(checkVerseList([0, 2, 2], 3)).toBe('verse 3 does not start after verse 2'))
  it('wants starts inside the chapter', () => {
    expect(checkVerseList([-1, 2, 3], 3)).toBe('verse 1 starts before the chapter')
    expect(checkVerseList([0, 2, 11], 3, 10)).toBe('verse 3 starts after the chapter ends')
  })
  it('wants numbers', () => expect(checkVerseList('x', 3)).toBe('not a list of times'))
})

describe('withVerseFixes', () => {
  const audio = { voice: 'x', verseStarts: [1, 5, 9], fixKey: 'librivox|John 3', fixedVerses: [] as number[] }
  it('applies the corrections saved for the recording', () =>
    expect(withVerseFixes(audio, key => (key === 'librivox|John 3' ? { 2: 6 } : {}))).toEqual({
      ...audio,
      verseStarts: [1, 6, 9],
      fixedVerses: [2],
    }))
  it('leaves audio with no verse starts alone', () => {
    const none = { ...audio, verseStarts: null, fixKey: null }
    expect(withVerseFixes(none, () => ({ 2: 6 }))).toBe(none)
    expect(withVerseFixes(null, () => ({}))).toBeNull()
  })
})

describe('fix keys', () => {
  it('name the LibriVox chapter, or the own file and its size', () => {
    expect(librivoxFixKey('John 3')).toBe('librivox|John 3')
    expect(ownFixKey('John 03.mp3', 5012345)).toBe('own|John 03.mp3|5012345')
  })
})

describe('roundTime', () => {
  it('keeps hundredths', () => expect(roundTime(4.56789)).toBe(4.57))
})

describe('the own verse-times file', () => {
  const entry = { size: 10, modified: '2026-03-01T10:00:00.000Z', verses: [0.5, 3] }
  it('reads the file', () =>
    expect(parseOwnVerseTimes(JSON.stringify({ version: 1, files: { 'John 03.mp3': entry } }))).toEqual({
      version: 1,
      files: { 'John 03.mp3': entry },
    }))
  it('skips entries that are not right', () =>
    expect(
      parseOwnVerseTimes(JSON.stringify({ version: 1, files: { a: entry, b: { size: 'x' }, c: { ...entry, verses: [3, 1] } } })),
    ).toEqual({ version: 1, files: { a: entry } }))
  it('is null for a damaged file or another version', () => {
    expect(parseOwnVerseTimes('{')).toBeNull()
    expect(parseOwnVerseTimes(JSON.stringify({ version: 2, files: {} }))).toBeNull()
  })
  it('an entry fits only the same size and modified time', () => {
    expect(entryFits(entry, 10, '2026-03-01T10:00:00.000Z')).toBe(true)
    expect(entryFits(entry, 11, '2026-03-01T10:00:00.000Z')).toBe(false)
    expect(entryFits(entry, 10, '2026-03-02T10:00:00.000Z')).toBe(false)
    expect(entryFits(undefined, 10, '2026-03-01T10:00:00.000Z')).toBe(false)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/verseStarts.test.ts`
Expected: FAIL. The module `src/shared/verseStarts` does not exist.

- [ ] **Step 3: Write the module**

`src/shared/verseStarts.ts`:

```ts
// Where each verse starts in a chapter's audio: the rules shared by the build scripts, the main process and the window.

/** "Play from verse N" starts this long before the verse's first word, so the word is not clipped. */
export const VERSE_LEAD = 0.15
/** "Verse N starts here" sets the start this much before where the audio is: the time it takes to react. */
export const REACTION = 0.3
/** One press of "Start ½ second earlier" or "later". */
export const NUDGE = 0.5
/** The file of verse starts that `npm run own-verse-times` writes beside the user's recordings. */
export const OWN_VERSE_FILE = 'Bible Display verse times.json'

/** resources/audio/librivox-verses.json: one start per verse, seconds from the start of the chapter's audio. */
export interface LibrivoxVerses {
  source: string
  chapters: Record<string, number[]>
}

/** One recording in the own verse-times file. A recording with another size or modified time is not the one measured. */
export interface OwnVerseEntry {
  size: number
  /** The file's modified time, as Date.toISOString() gives it. */
  modified: string
  verses: number[]
}

export interface OwnVerseTimes {
  version: 1
  /** By file name. */
  files: Record<string, OwnVerseEntry>
}

/** The user's corrected starts for one recording of a chapter, by verse number. */
export type VerseFixes = Record<number, number>

/** What a chapter's audio carries about its verses. */
export interface VerseTimed {
  /** Seconds into the chapter where each verse starts, corrections applied; null when unknown. */
  verseStarts: number[] | null
  /** Names this recording of the chapter for the user's corrections; null when it has no verse starts. */
  fixKey: string | null
  /** Verses whose start the user corrected. */
  fixedVerses: number[]
}

export const roundTime = (t: number): number => Math.round(t * 100) / 100

/** Where "Play from verse N" goes: just before the verse's start, never before 0. */
export const playFromTime = (starts: number[], verse: number): number => Math.max(0, starts[verse - 1] - VERSE_LEAD)

/** Why `t` cannot be saved as the start of `verse`, or null when it can: it must stay between its neighbours. */
export function checkVerseFix(starts: number[], verse: number, t: number): string | null {
  if (!Number.isInteger(verse) || verse < 1 || verse > starts.length || !Number.isFinite(t)) return 'There is no such verse.'
  if (t < 0) return `Verse ${verse} cannot start before the chapter does.`
  if (verse > 1 && t <= starts[verse - 2]) return `Verse ${verse} must start after verse ${verse - 1}.`
  if (verse < starts.length && t >= starts[verse]) return `Verse ${verse} must start before verse ${verse + 1}.`
  return null
}

/** The automatic starts with the corrections put in, in verse order; one that no longer fits its neighbours is left out. */
export function applyVerseFixes(auto: number[], fixes: VerseFixes): { starts: number[]; fixed: number[] } {
  const starts = [...auto]
  const fixed: number[] = []
  for (const verse of Object.keys(fixes).map(Number).sort((a, b) => a - b)) {
    if (checkVerseFix(starts, verse, fixes[verse]) !== null) continue
    starts[verse - 1] = fixes[verse]
    fixed.push(verse)
  }
  return { starts, fixed }
}

/** What is wrong with a chapter's list of starts, or null: one per verse, rising, from 0 and before `length`. */
export function checkVerseList(starts: unknown, verseCount: number, length?: number): string | null {
  if (!Array.isArray(starts) || !starts.every(t => typeof t === 'number' && Number.isFinite(t))) return 'not a list of times'
  if (starts.length !== verseCount) return `${starts.length} starts for ${verseCount} verses`
  if (starts[0] < 0) return 'verse 1 starts before the chapter'
  for (let i = 1; i < starts.length; i++) if (starts[i] <= starts[i - 1]) return `verse ${i + 1} does not start after verse ${i}`
  if (length !== undefined && starts[starts.length - 1] >= length) return `verse ${starts.length} starts after the chapter ends`
  return null
}

/** The chapter's audio with the user's corrections for its recording applied. */
export function withVerseFixes<T extends VerseTimed>(audio: T | null, fixesFor: (fixKey: string) => VerseFixes): T | null {
  if (!audio || !audio.verseStarts || !audio.fixKey) return audio
  const { starts, fixed } = applyVerseFixes(audio.verseStarts, fixesFor(audio.fixKey))
  return { ...audio, verseStarts: starts, fixedVerses: fixed }
}

export const librivoxFixKey = (chapterKey: string): string => `librivox|${chapterKey}`
/** A replaced recording (another size) does not take the corrections made for the old one. */
export const ownFixKey = (fileName: string, size: number): string => `own|${fileName}|${size}`

const isEntry = (e: unknown): e is OwnVerseEntry => {
  const x = e as OwnVerseEntry | null
  return (
    typeof x === 'object' && x !== null &&
    Number.isInteger(x.size) && x.size >= 0 &&
    typeof x.modified === 'string' &&
    Array.isArray(x.verses) && x.verses.length > 0 &&
    checkVerseList(x.verses, x.verses.length) === null
  )
}

/** The own verse-times file; entries that are not right are left out. Null when it is damaged or of another version. */
export function parseOwnVerseTimes(text: string): OwnVerseTimes | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  const r = raw as { version?: unknown; files?: unknown } | null
  if (typeof r !== 'object' || r === null || r.version !== 1 || typeof r.files !== 'object' || r.files === null) return null
  const files: Record<string, OwnVerseEntry> = {}
  for (const [name, e] of Object.entries(r.files as Record<string, unknown>)) if (isEntry(e)) files[name] = e
  return { version: 1, files }
}

/** The entry was made for this recording: same size and modified time. */
export const entryFits = (e: OwnVerseEntry | undefined, size: number, modified: string): boolean =>
  e !== undefined && e.size === size && e.modified === modified
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/shared/verseStarts.test.ts`
Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```bash
git add src/shared/verseStarts.ts tests/shared/verseStarts.test.ts
git commit -m "feat(audio): rules for verse starts and their corrections

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Aligning Whisper's words to the verses

**Files:**
- Create: `data/lib/audio/alignVerses.ts`
- Test: `tests/data/alignVerses.test.ts`

**Interfaces:**
- Consumes: `Word` from `data/lib/audio/findChapters.ts` (`{ word: string; start: number; end: number }`).
- Produces:
  - `alignVerses(words: Word[], verses: string[], offset: number, end: number): { starts: number[]; heard: number }`. Starts are seconds from `offset`, rounded to 0.01 and strictly rising. `heard` is how many verses were pinned by their own words.
  - `chapterWords(parts: { start: number; end: number }[], words: Word[][]): { words: Word[]; length: number }`
  - `syllables(text: string): number`

- [ ] **Step 1: Write the failing tests**

`tests/data/alignVerses.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { alignVerses, chapterWords, syllables } from '../../data/lib/audio/alignVerses'
import type { Word } from '../../data/lib/audio/findChapters'

const V1 = 'In the beginning God created the heaven and the earth.'
const V2 = 'And the earth was without form, and void.'
const V3 = 'And God said, Let there be light: and there was light.'

/** Words read one every half second from `start`. */
const say = (text: string, start: number): Word[] =>
  text.split(/\s+/).map((word, i) => ({ word, start: start + i * 0.5, end: start + i * 0.5 + 0.4 }))

describe('syllables', () => {
  it('counts vowel groups', () => {
    expect(syllables(V1)).toBe(14)
    expect(syllables(V2)).toBe(9)
    expect(syllables(V3)).toBe(13)
  })
})

describe('alignVerses', () => {
  it('starts each verse at its first word, after the announcement, whatever the case and punctuation', () => {
    const words = [...say('Chapter one.', 10), ...say(V1.toUpperCase(), 12), ...say(V2, 20), ...say(V3, 26)]
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.3, 16.3], heard: 3 })
  })

  it('places a verse whose first two words were not both heard between its neighbours, by length', () => {
    const words = [...say(V1, 12), ...say('And earth was without form, and void.', 20), ...say(V3, 26)]
    // 2.3 + (16.3 - 2.3) * 14 / (14 + 9)
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.82, 16.3], heard: 2 })
  })

  it('starts an unheard first verse at the start of the chapter', () => {
    const words = [...say('beginning God created the heaven and the earth.', 12), ...say(V2, 20), ...say(V3, 26)]
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [0, 10.3, 16.3], heard: 2 })
  })

  it('places an unheard last verse between the verse before and the end of the chapter', () => {
    const words = [...say(V1, 12), ...say(V2, 20), ...say('said, Let there be light: and there was light.', 27)]
    // 10.3 + (30.3 - 10.3) * 9 / (9 + 13)
    expect(alignVerses(words, [V1, V2, V3], 9.7, 40)).toEqual({ starts: [2.3, 10.3, 18.48], heard: 2 })
  })

  it('shares the chapter by length when nothing was heard', () => {
    const r = alignVerses([], [V1, V2, V3], 0, 36)
    expect(r.heard).toBe(0)
    expect(r.starts).toEqual([0, 14, 23])
  })
})

describe('chapterWords', () => {
  it('turns the words of each part into times from the chapter start, leaving out words outside the parts', () => {
    const a = [{ word: 'x', start: 5, end: 5.5 }, { word: 'in', start: 51, end: 51.5 }, { word: 'next', start: 95, end: 95.5 }]
    const b = [{ word: 'earlier', start: 1, end: 1.4 }, { word: 'two', start: 4, end: 4.5 }]
    expect(chapterWords([{ start: 50, end: 90 }, { start: 3, end: 30 }], [a, b])).toEqual({
      words: [{ word: 'in', start: 1, end: 1.5 }, { word: 'two', start: 41, end: 41.5 }],
      length: 67,
    })
  })
})
```

Check the "nothing heard" numbers: verse weights are 14, 9 and 13, so the total is 36. Verse 2 starts at 36 · 14/36 = 14 and verse 3 at 36 · 23/36 = 23.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/data/alignVerses.test.ts`
Expected: FAIL. The module `data/lib/audio/alignVerses` does not exist.

- [ ] **Step 3: Write the aligner**

`data/lib/audio/alignVerses.ts`:

```ts
import type { Word } from './findChapters'

const norm = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '')
const round = (t: number) => Math.round(t * 100) / 100

/** Vowel groups: roughly how long a verse takes to read aloud. */
export const syllables = (text: string): number => Math.max(1, (text.toLowerCase().match(/[aeiouy]+/g) ?? []).length)

/** The longest run of words common to both lists, in order: verse word index → heard word index. */
function commonWords(heard: string[], text: string[]): Map<number, number> {
  const n = heard.length
  const m = text.length
  const w = m + 1
  // t[i * w + j]: how many words heard[i..] and text[j..] have in common, in order.
  const t = new Uint16Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = heard[i] === text[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1])
    }
  }
  const pairs = new Map<number, number>()
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (heard[i] === text[j]) {
      pairs.set(j, i)
      i++
      j++
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++
    else j++
  }
  return pairs
}

/**
 * Seconds from `offset` at which each verse starts, from the words Whisper heard (times in the file) and the verse texts.
 * A verse starts at its first word when its first two words were both heard. The others are placed between their
 * neighbours by length: an unheard first verse at the chapter's start, unheard last verses before `end`. The starts
 * always rise.
 */
export function alignVerses(words: Word[], verses: string[], offset: number, end: number): { starts: number[]; heard: number } {
  const heardWords = words.map(w => ({ t: norm(w.word), start: w.start })).filter(w => w.t !== '')
  const text: string[] = []
  const first: number[] = []
  const count: number[] = []
  for (const v of verses) {
    const tokens = v.split(/\s+/).map(norm).filter(t => t !== '')
    first.push(text.length)
    count.push(tokens.length)
    text.push(...tokens)
  }
  const match = commonWords(heardWords.map(w => w.t), text)
  const length = end - offset

  const starts: (number | null)[] = verses.map((_, i) => {
    const at = match.get(first[i])
    if (count[i] === 0 || at === undefined) return null
    if (count[i] > 1 && !match.has(first[i] + 1)) return null
    const t = heardWords[at].start - offset
    return t >= 0 && t < length ? t : null
  })
  let last = -Infinity
  for (let i = 0; i < starts.length; i++) {
    const t = starts[i]
    if (t === null) continue
    if (t <= last) starts[i] = null
    else last = t
  }
  const heard = starts.filter(t => t !== null).length

  // Between each two placed verses (or the last one and the chapter's end), the others share the time by length.
  const w = verses.map(syllables)
  if (starts[0] === null) starts[0] = 0
  let p = 0
  for (let q = 1; q <= verses.length; q++) {
    if (q < verses.length && starts[q] === null) continue
    const from = starts[p]!
    const to = q < verses.length ? starts[q]! : length
    let total = 0
    for (let k = p; k < q; k++) total += w[k]
    let before = 0
    for (let k = p + 1; k < q; k++) {
      before += w[k - 1]
      starts[k] = from + ((to - from) * before) / total
    }
    p = q
  }

  const out = (starts as number[]).map(round)
  for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) out[i] = round(out[i - 1] + 0.01)
  return { starts: out, heard }
}

/** The words of a chapter's parts (times in their own files) as times from the chapter's start, and its length. */
export function chapterWords(parts: { start: number; end: number }[], words: Word[][]): { words: Word[]; length: number } {
  const out: Word[] = []
  let at = 0
  parts.forEach((p, i) => {
    for (const w of words[i]) {
      if (w.start >= p.start && w.start < p.end) out.push({ word: w.word, start: at + w.start - p.start, end: at + w.end - p.start })
    }
    at += p.end - p.start
  })
  return { words: out, length: at }
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/data/alignVerses.test.ts`
Expected: PASS. (The test times are halves, which add up exactly in floating point.)

- [ ] **Step 5: Commit**

```bash
git add data/lib/audio/alignVerses.ts tests/data/alignVerses.test.ts
git commit -m "feat(audio): align Whisper's words to the verses

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: LibriVox verse starts, built and checked

**Files:**
- Modify: `src/shared/verseStarts.ts` (add `checkLibrivoxVerses`)
- Test: `tests/shared/verseStarts.test.ts` (append)
- Create: `data/import-verse-times.ts`
- Create (generated): `resources/audio/librivox-verses.json`
- Modify: `scripts/check-audio.ts`, `package.json` (scripts `import-verse-times`, `check-audio`; `build.extraResources`)

**Interfaces:**
- Consumes:
  - `alignVerses` and `chapterWords` (Task 2).
  - `checkVerseList` and `LibrivoxVerses` (Task 1).
  - `TimingTable`, `TIMING_SOURCE` from `src/shared/audioTimings.ts`.
  - `parseChapterKey` from `src/shared/audio.ts`.
  - `Transcript` from `data/lib/audio/findChapters.ts`.
- Produces:
  - `checkLibrivoxVerses(verses: LibrivoxVerses, timings: TimingTable, verseCount: (key: string) => number): string[]`
  - The file `resources/audio/librivox-verses.json`, shipped as `audio/librivox-verses.json`.

- [ ] **Step 1: Write the failing test**

Append to `tests/shared/verseStarts.test.ts`. Add `checkLibrivoxVerses` to the import list at the top.

```ts
describe('checkLibrivoxVerses', () => {
  const timings = { source: 'librivox-10501', chapters: { 'Jude 1': [{ file: 'f.mp3', start: 10, end: 40 }] } }
  const count = () => 3
  it('passes good starts', () =>
    expect(checkLibrivoxVerses({ source: 'librivox-10501', chapters: { 'Jude 1': [1, 5, 9] } }, timings, count)).toEqual([]))
  it('lists what is wrong', () =>
    expect(
      checkLibrivoxVerses({ source: 'librivox-10501', chapters: { 'Jude 1': [1, 5, 31], 'Gen 1': [0] } }, timings, count),
    ).toEqual(['Jude 1: verse 3 starts after the chapter ends', 'Gen 1: verse starts for a chapter with no timing']))
  it('wants every timed chapter, made for the same timings', () => {
    expect(checkLibrivoxVerses({ source: 'librivox-10501', chapters: {} }, timings, count)).toEqual(['Jude 1: no verse starts'])
    expect(checkLibrivoxVerses({ source: 'other', chapters: { 'Jude 1': [1, 5, 9] } }, timings, count)).toEqual([
      'made for other, but the timings are for librivox-10501',
    ])
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npm test -- tests/shared/verseStarts.test.ts`
Expected: FAIL. `checkLibrivoxVerses` is not exported.

- [ ] **Step 3: Add `checkLibrivoxVerses`**

Add to `src/shared/verseStarts.ts`, with `import type { TimingTable } from './audioTimings'` at the top:

```ts
/** Problems with the LibriVox verse starts; [] when every timed chapter has one rising start per verse inside its audio. */
export function checkLibrivoxVerses(verses: LibrivoxVerses, timings: TimingTable, verseCount: (key: string) => number): string[] {
  const problems: string[] = []
  if (verses.source !== timings.source) problems.push(`made for ${verses.source}, but the timings are for ${timings.source}`)
  for (const [key, parts] of Object.entries(timings.chapters)) {
    const starts = verses.chapters[key]
    if (!starts) {
      problems.push(`${key}: no verse starts`)
      continue
    }
    const bad = checkVerseList(starts, verseCount(key), parts.reduce((n, p) => n + p.end - p.start, 0))
    if (bad) problems.push(`${key}: ${bad}`)
  }
  for (const key of Object.keys(verses.chapters)) {
    if (!(key in timings.chapters)) problems.push(`${key}: verse starts for a chapter with no timing`)
  }
  return problems
}
```

Run: `npm test -- tests/shared/verseStarts.test.ts`
Expected: PASS.

- [ ] **Step 4: Write the build script**

`data/import-verse-times.ts`:

```ts
// Builds resources/audio/librivox-verses.json: where each verse starts in each LibriVox chapter, from the Whisper
// transcripts that `npm run import-audio-timings` made (data/source/audio/words) and the verse texts in resources/bible.db.
import Database from 'better-sqlite3'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseChapterKey } from '../src/shared/audio'
import type { TimingTable } from '../src/shared/audioTimings'
import { checkLibrivoxVerses, type LibrivoxVerses } from '../src/shared/verseStarts'
import { alignVerses, chapterWords } from './lib/audio/alignVerses'
import type { Transcript } from './lib/audio/findChapters'

const WORDS = join('data', 'source', 'audio', 'words')
const OUT = join('resources', 'audio', 'librivox-verses.json')

const timings = JSON.parse(readFileSync(join('resources', 'audio', 'librivox-timings.json'), 'utf8')) as TimingTable
const db = new Database(join('resources', 'bible.db'), { readonly: true })
const verseTexts = db.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? ORDER BY verse')

const transcripts = new Map<string, Transcript>()
function transcript(file: string): Transcript {
  const path = join(WORDS, file.replace(/\.mp3$/, '.json'))
  if (!existsSync(path)) {
    console.error(`No transcript for ${file} (${path}). Run: npm run import-audio-timings`)
    process.exit(1)
  }
  if (!transcripts.has(file)) transcripts.set(file, JSON.parse(readFileSync(path, 'utf8')) as Transcript)
  return transcripts.get(file)!
}

const texts = (key: string): string[] => {
  const ref = parseChapterKey(key)
  if (!ref) throw new Error(`Not a chapter: ${key}`)
  return (verseTexts.all(ref.bookId, ref.chapter) as { text: string }[]).map(r => r.text)
}

const chapters: Record<string, number[]> = {}
let heard = 0
let total = 0
for (const [key, parts] of Object.entries(timings.chapters)) {
  const verses = texts(key)
  const { words, length } = chapterWords(parts, parts.map(p => transcript(p.file).words))
  const r = alignVerses(words, verses, 0, length)
  chapters[key] = r.starts
  heard += r.heard
  total += verses.length
}

const table: LibrivoxVerses = { source: timings.source, chapters }
const problems = checkLibrivoxVerses(table, timings, key => texts(key).length)
if (problems.length > 0) {
  console.error(`${problems.length} problems:\n${problems.join('\n')}`)
  process.exit(1)
}
// One chapter per line, so a later change shows clearly in a diff.
const lines = Object.entries(chapters).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
writeFileSync(OUT, `{\n "source": ${JSON.stringify(table.source)},\n "chapters": {\n${lines.join(',\n')}\n }\n}\n`)
console.log(
  `Wrote verse starts for ${lines.length} chapters to ${OUT}: ${heard} of ${total} verses heard ` +
    `(${((100 * heard) / total).toFixed(1)}%), the rest placed between them.`,
)
```

Add to `package.json` `scripts`, after `import-audio-timings`:

```json
"import-verse-times": "esbuild data/import-verse-times.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/import-verse-times.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/import-verse-times.cjs",
```

- [ ] **Step 5: Run it and look at the result**

Run: `npm run import-verse-times`

Expected:
- It ends with "Wrote verse starts for 1185 chapters … verses heard (9x.x%)". The share heard should be at least 90%; the spike measured about 95%.
- If it is far lower, stop and report: a lower share means the aligner or the transcripts differ from the spike.

Spot-check one chapter. Gen 1:1 should start a little after 0, after the "Chapter 1" announcement, and the starts should rise to just under the chapter's length (398.8 − 26.7 = 372.1 s):

```bash
node -e "const v=require('./resources/audio/librivox-verses.json');console.log(v.chapters['Gen 1'].slice(0,5), v.chapters['Gen 1'].length, v.chapters['Gen 1'].at(-1))"
```

Expected: 31 starts; the first under 6 s; the last under 372.1.

- [ ] **Step 6: Check the starts before every installer build, and ship them**

`check-audio` now needs bible.db (better-sqlite3 runs under Electron's Node). Change its `package.json` script to:

```json
"check-audio": "esbuild scripts/check-audio.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/check-audio.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/check-audio.cjs",
```

Replace `scripts/check-audio.ts` with:

```ts
// Run before building an installer: the LibriVox list, the chapter timing table and the verse starts must pass their checks.
import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { parseChapterKey } from '../src/shared/audio'
import { checkLibrivoxList, checkTimings, type LibrivoxList, type TimingTable } from '../src/shared/audioTimings'
import { checkLibrivoxVerses, type LibrivoxVerses } from '../src/shared/verseStarts'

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
const verses = read<LibrivoxVerses>('resources/audio/librivox-verses.json', 'npm run import-verse-times')
const db = new Database('resources/bible.db', { readonly: true })
const count = db.prepare('SELECT count(*) AS n FROM verses WHERE book_id = ? AND chapter = ?')
const verseCount = (key: string) => {
  const ref = parseChapterKey(key)
  return ref ? (count.get(ref.bookId, ref.chapter) as { n: number }).n : 0
}
const problems = [...checkLibrivoxList(list), ...checkTimings(timings, list), ...checkLibrivoxVerses(verses, timings, verseCount)]
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(
  `Audio timings are good: ${Object.keys(timings.chapters).length} chapters in ${list.files.length} files, ` +
    `with verse starts for every chapter.`,
)
```

In `package.json` `build.extraResources`, after the `librivox-timings.json` entry, add:

```json
{
  "from": "resources/audio/librivox-verses.json",
  "to": "audio/librivox-verses.json"
},
```

Run: `npm run check-audio`
Expected: "Audio timings are good: 1185 chapters in 127 files, with verse starts for every chapter."

- [ ] **Step 7: Commit**

```bash
git add src/shared/verseStarts.ts tests/shared/verseStarts.test.ts data/import-verse-times.ts resources/audio/librivox-verses.json scripts/check-audio.ts package.json
git commit -m "feat(audio): verse starts for the LibriVox reading

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The own-recordings script

**Files:**
- Create: `data/own-verse-times.ts`
- Modify: `package.json` (script `own-verse-times`)

**Interfaces:**
- Consumes:
  - `alignVerses` (Task 2).
  - `OWN_VERSE_FILE`, `parseOwnVerseTimes`, `entryFits`, `OwnVerseTimes` (Task 1).
  - `scanRecordings`, `parseChapterKey` from `src/shared/audio.ts`.
  - `data/audio/transcribe.py`, which takes `<input.mp3> <output.json>` and writes `{duration, words}`.
- Produces: the command `npm run own-verse-times -- "<folder>"`. It writes `<folder>\Bible Display verse times.json` in the format of the spec.

The script's logic is the aligner (tested in Task 2) plus the file format checks (tested in Task 1). This task is checked by running it on a copy of one recording.

- [ ] **Step 1: Write the script**

`data/own-verse-times.ts`:

```ts
// Finds where each verse starts in a folder of chapter recordings (one MP3 per chapter) and writes the times to
// "Bible Display verse times.json" in that folder, beside the recordings. The app reads that file.
// Usage: npm run own-verse-times -- "C:\path\to\recordings"
// Needs the Python environment in data/source/audio/.venv with faster-whisper. Stop it any time; run it again and it
// carries on, skipping recordings already done (same name, size and modified time).
import Database from 'better-sqlite3'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseChapterKey, scanRecordings } from '../src/shared/audio'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes, type OwnVerseTimes } from '../src/shared/verseStarts'
import { alignVerses } from './lib/audio/alignVerses'
import type { Transcript } from './lib/audio/findChapters'

const PY = join('data', 'source', 'audio', '.venv', 'Scripts', 'python.exe')
const folder = process.argv[2]
if (!folder || !existsSync(folder)) {
  console.error('Usage: npm run own-verse-times -- "C:\\path\\to\\recordings"')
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

const db = new Database(join('resources', 'bible.db'), { readonly: true })
const verseTexts = db.prepare('SELECT text FROM verses WHERE book_id = ? AND chapter = ? ORDER BY verse')
const outPath = join(folder, OWN_VERSE_FILE)
const data: OwnVerseTimes = (existsSync(outPath) && parseOwnVerseTimes(readFileSync(outPath, 'utf8'))) || { version: 1, files: {} }
const save = () => {
  writeFileSync(`${outPath}.tmp`, JSON.stringify(data))
  renameSync(`${outPath}.tmp`, outPath)
}

const names = readdirSync(folder, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name)
const scan = scanRecordings(names)
const todo = [...scan.files].filter(([, name]) => {
  const s = statSync(join(folder, name))
  return !entryFits(data.files[name], s.size, s.mtime.toISOString())
})
console.log(`${scan.files.size} chapter recordings; ${scan.files.size - todo.length} already done; ${todo.length} to do.`)

const work = mkdtempSync(join(tmpdir(), 'bible-display-verses-'))
const failed: string[] = []
try {
  todo.forEach(([key, name], i) => {
    const started = Date.now()
    const path = join(folder, name)
    const s = statSync(path)
    const words = join(work, 'words.json')
    console.log(`${i + 1}/${todo.length}: ${name}`)
    const run = spawnSync(PY, ['-I', join('data', 'audio', 'transcribe.py'), path, words], { stdio: 'inherit' })
    if (run.status !== 0 || !existsSync(words)) {
      console.error(`  Could not read ${name}${run.error ? `: ${run.error.message}` : ''}; going on with the next.`)
      failed.push(name)
      return
    }
    const t = JSON.parse(readFileSync(words, 'utf8')) as Transcript
    rmSync(words)
    const ref = parseChapterKey(key)!
    const verses = (verseTexts.all(ref.bookId, ref.chapter) as { text: string }[]).map(r => r.text)
    const r = alignVerses(t.words, verses, 0, t.duration)
    data.files[name] = { size: s.size, modified: s.mtime.toISOString(), verses: r.starts }
    save()
    console.log(`  ${r.heard} of ${verses.length} verses heard; ${Math.round((Date.now() - started) / 1000)} s`)
  })
} finally {
  rmSync(work, { recursive: true, force: true })
}
if (failed.length > 0) console.error(`Could not read ${failed.length} recordings:\n  ${failed.join('\n  ')}`)
console.log(`Done. Verse times are in ${outPath}`)
```

Add to `package.json` `scripts`, after `import-verse-times`:

```json
"own-verse-times": "esbuild data/own-verse-times.ts --bundle --platform=node --format=cjs --external:better-sqlite3 --outfile=out/own-verse-times.cjs && cross-env ELECTRON_RUN_AS_NODE=1 electron out/own-verse-times.cjs",
```

- [ ] **Step 2: Run it on a copy of one recording**

Never point it at the real recordings folder. Copy one chapter to a temp folder and run it there:

```bash
T="$(mktemp -d)"
cp "C:/Users/Bob/Documents/Audio Bible Scourby/John 03.mp3" "$T/"
npm run own-verse-times -- "$T"
```

Expected:
- "1 chapter recordings; 0 already done; 1 to do."
- Whisper progress, then "N of 36 verses heard", with N at least 32.
- "Done."
- `$T/Bible Display verse times.json` holds one entry with 36 rising starts.

Run the same command again.
Expected: "1 chapter recordings; 1 already done; 0 to do." (it carries on, nothing redone).

Then delete the temp folder: `rm -rf "$T"`.

- [ ] **Step 3: Commit**

```bash
git add data/own-verse-times.ts package.json
git commit -m "feat(audio): a script that finds the verse starts in your own recordings

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Main process: verse starts on each chapter's audio, and corrections

**Files:**
- Create: `src/main/audio/ownVerses.ts`
- Modify:
  - `src/shared/audio.ts` (`ChapterAudio`)
  - `src/main/audio/audioLibrary.ts`
  - `src/main/index.ts:184`
  - `src/main/userDb.ts`
  - `src/shared/ipc.ts`, `src/main/ipc.ts:167`, `src/shared/api.ts:66`, `src/preload/index.ts:35`
  - `tests/helpers/fakeControlApi.ts:74`
- Test: `tests/main/ownVerses.test.ts` (new), `tests/main/audioLibrary.test.ts` (append), `tests/main/userDbVerseFixes.test.ts` (new)
- Update test literals: every `ChapterAudio` literal that `npm run typecheck` reports (e.g. `tests/renderer/useChapterAudio.test.tsx`, `tests/renderer/AudioStudy.test.tsx`, `tests/main/audioLibrary.test.ts`).

**Interfaces:**
- Consumes (Task 1):
  - `VerseTimed`, `LibrivoxVerses`, `VerseFixes`
  - `checkVerseList`, `withVerseFixes`, `librivoxFixKey`, `ownFixKey`
  - `parseOwnVerseTimes`, `entryFits`, `OWN_VERSE_FILE`, `roundTime`
- Produces:
  - **`ChapterAudio extends VerseTimed`:** has `verseStarts`, `fixKey` and `fixedVerses`.
  - **The library:** `new AudioLibrary(data, counts?: VerseCounts)`. `LibrivoxData.verses?: LibrivoxVerses | null`.
  - **`readOwnVerses(folder, files): Promise<Map<string, OwnVerses>>`.**
  - **`UserDb` methods:** `getVerseFixes(fixKey): VerseFixes` and `setVerseFix(fixKey, verse, seconds | null): void`.
  - **IPC:** channel `IPC.setVerseFix = 'audio:set-verse-fix'`. Window API `window.bible.control.setVerseFix(fixKey: string, verse: number, seconds: number | null): Promise<void>`.
  - **`getChapterAudio`** now returns the audio with the corrections already applied.

- [ ] **Step 1: Write the failing tests**

`tests/main/ownVerses.test.ts`:

```ts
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
```

`tests/main/userDbVerseFixes.test.ts`:

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { UserDb } from '../../src/main/userDb'

const opened: UserDb[] = []
const newPath = () => join(mkdtempSync(join(tmpdir(), 'user-')), 'user.db')
const open = (path: string) => {
  const db = UserDb.open(path)
  opened.push(db)
  return db
}
afterEach(() => {
  while (opened.length) opened.pop()!.close()
})

describe('UserDb verse start corrections', () => {
  it('keeps corrections per recording across restarts, replaces them, and removes them', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getVerseFixes('librivox|John 3')).toEqual({})
    db.setVerseFix('librivox|John 3', 16, 120.5)
    db.setVerseFix('librivox|John 3', 17, 130)
    db.setVerseFix('own|John 03.mp3|5', 16, 99)
    db.setVerseFix('librivox|John 3', 16, 121)
    db.close()
    opened.pop()
    const again = open(path)
    expect(again.getVerseFixes('librivox|John 3')).toEqual({ 16: 121, 17: 130 })
    expect(again.getVerseFixes('own|John 03.mp3|5')).toEqual({ 16: 99 })
    again.setVerseFix('librivox|John 3', 17, null)
    expect(again.getVerseFixes('librivox|John 3')).toEqual({ 16: 121 })
  })
})
```

Append to `tests/main/audioLibrary.test.ts`. Add `statSync` to the `node:fs` import and `import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'`. Put the tests inside the existing `describe('AudioLibrary', …)`:

```ts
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
    const modified = statSync(join(own, 'Acts 09.mp3')).mtime.toISOString()
    writeFileSync(
      join(own, OWN_VERSE_FILE),
      JSON.stringify({ version: 1, files: { 'Acts 09.mp3': { size: 3, modified, verses: [0.5, 4, 8] } } }),
    )
    const lib = new AudioLibrary(DATA, THREE_VERSES)
    const prefs = { ...DEFAULT_AUDIO_PREFS, preferred: 'own' as const }
    await lib.rescan(own, dir())
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toMatchObject({ verseStarts: [0.5, 4, 8], fixKey: 'own|Acts 09.mp3|3' })
    writeFileSync(join(own, 'Acts 09.mp3'), 'abcd')
    await lib.rescan(own, dir())
    expect(lib.chapterAudio(ref('Acts', 9), prefs)).toMatchObject({ verseStarts: null, fixKey: null })
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- tests/main/ownVerses.test.ts tests/main/userDbVerseFixes.test.ts tests/main/audioLibrary.test.ts`
Expected: FAIL. `ownVerses` is missing, `getVerseFixes` is not a function, and `verseStarts` is undefined.

- [ ] **Step 3: Read the own folder's verse times**

`src/main/audio/ownVerses.ts`:

```ts
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes } from '../../shared/verseStarts'

export interface OwnVerses {
  starts: number[]
  /** The recording's size, part of the key its corrections are saved under. */
  size: number
}

/**
 * The verse starts in the folder's verse-times file, by chapter key, for the recordings they were made for (same size
 * and modified time). `files`: chapter key → file name, from the folder's scan. Nothing when the file is missing or
 * damaged: those chapters play as before, from their start.
 */
export async function readOwnVerses(folder: string, files: Map<string, string>): Promise<Map<string, OwnVerses>> {
  const out = new Map<string, OwnVerses>()
  let text: string
  try {
    text = await readFile(join(folder, OWN_VERSE_FILE), 'utf8')
  } catch {
    return out
  }
  const data = parseOwnVerseTimes(text)
  if (!data) return out
  for (const [key, name] of files) {
    const entry = data.files[name]
    if (!entry) continue
    try {
      const s = await stat(join(folder, name))
      if (entryFits(entry, s.size, s.mtime.toISOString())) out.set(key, { starts: entry.verses, size: s.size })
    } catch {
      // Gone since the folder was scanned.
    }
  }
  return out
}
```

- [ ] **Step 4: Put the starts on each chapter's audio**

In `src/shared/audio.ts`, add `import type { VerseTimed } from './verseStarts'` and change the interface to:

```ts
/** What plays for a chapter. */
export interface ChapterAudio extends VerseTimed {
```

In `src/main/audio/audioLibrary.ts`:
- Add the imports:
  - `import type { VerseCounts } from '../../shared/types'`
  - `import { checkVerseList, librivoxFixKey, ownFixKey, type LibrivoxVerses } from '../../shared/verseStarts'`
  - `import { readOwnVerses, type OwnVerses } from './ownVerses'`
- Then make these changes:

```ts
export interface LibrivoxData {
  list: LibrivoxList
  /** null: no table, so no LibriVox chapter can be played. */
  timings: TimingTable | null
  /** Where each verse starts in each LibriVox chapter; missing or null: no verse starts. */
  verses?: LibrivoxVerses | null
}
```

In `loadLibrivoxData` add `verses: readJson<LibrivoxVerses>(join(dir, 'librivox-verses.json')),` to the returned object.

In the class:

```ts
  private own: RecordingScan = EMPTY_SCAN
  private ownVerses = new Map<string, OwnVerses>()
  private librivox = new Set<string>()

  /** counts: verses in each chapter (book id → per chapter), so starts that do not fit the chapter are not used. */
  constructor(private readonly data: LibrivoxData, private readonly counts: VerseCounts = {}) {}

  async rescan(ownFolder: string | null, librivoxFolder: string): Promise<void> {
    const own = ownFolder ? scanRecordings(await fileNames(ownFolder)) : EMPTY_SCAN
    const ownVerses = ownFolder ? await readOwnVerses(ownFolder, own.files) : new Map<string, OwnVerses>()
    const present = new Set<string>()
    for (const f of this.data.list.files) if ((await sizeOf(join(librivoxFolder, f.name))) === f.size) present.add(f.name)
    const chapters = this.data.timings?.chapters ?? {}
    // All at once, so overlapping rescans never leave one voice from each.
    this.own = own
    this.ownVerses = ownVerses
    this.librivox = new Set(Object.keys(chapters).filter(k => chapters[k].every(p => present.has(p.file))))
  }
```

Replace `chapterAudio` with:

```ts
  chapterAudio(chapter: ChapterRef, prefs: AudioPrefs): ChapterAudio | null {
    const choice = pickSource(chapter, prefs.preferred, { own: new Set(this.own.files.keys()), librivox: this.librivox })
    if (!choice) return null
    const key = chapterKey(chapter)
    const voice = voiceText(choice, prefs, chapter)
    const count = this.counts[chapter.bookId]?.[chapter.chapter - 1]
    const fit = (starts: number[] | undefined, length?: number): number[] | null =>
      starts && checkVerseList(starts, count ?? starts.length, length) === null ? starts : null
    if (choice.source === 'own') {
      const name = this.own.files.get(key)!
      const v = this.ownVerses.get(key)
      const verseStarts = fit(v?.starts)
      return {
        ...choice,
        voice,
        parts: [{ url: audioUrl('own', name), start: 0, end: null }],
        verseStarts,
        fixKey: verseStarts && v ? ownFixKey(name, v.size) : null,
        fixedVerses: [],
      }
    }
    const timed = this.data.timings!.chapters[key]
    const verseStarts = fit(this.data.verses?.chapters[key], timed.reduce((n, p) => n + p.end - p.start, 0))
    return {
      ...choice,
      voice,
      parts: timed.map(p => ({ url: audioUrl('librivox', p.file), start: p.start, end: p.end })),
      verseStarts,
      fixKey: verseStarts ? librivoxFixKey(key) : null,
      fixedVerses: [],
    }
  }
```

In `src/main/index.ts`, where the audio service is built (about line 184), pass the verse counts:

```ts
      library: new AudioLibrary(librivox, bible.verseCounts()),
```

- [ ] **Step 5: Save corrections in user.db**

In `src/main/userDb.ts`, append to `SCHEMA` (inside the template string, after the `recent` table):

```sql
CREATE TABLE IF NOT EXISTS verse_time_fixes (
  fix_key TEXT NOT NULL,
  verse INTEGER NOT NULL,
  seconds REAL NOT NULL,
  PRIMARY KEY (fix_key, verse)
);
```

Add `import type { VerseFixes } from '../shared/verseStarts'`. Then add these methods next to the audio-prefs methods:

```ts
  /** The user's corrected verse starts for one recording of a chapter (see librivoxFixKey and ownFixKey). */
  getVerseFixes(fixKey: string): VerseFixes {
    const rows = this.db.prepare('SELECT verse, seconds FROM verse_time_fixes WHERE fix_key = ?').all(fixKey) as {
      verse: number
      seconds: number
    }[]
    return Object.fromEntries(rows.map(r => [r.verse, r.seconds]))
  }

  /** Saves a corrected start for a verse; null goes back to the automatic one. */
  setVerseFix(fixKey: string, verse: number, seconds: number | null): void {
    if (seconds === null) {
      this.db.prepare('DELETE FROM verse_time_fixes WHERE fix_key = ? AND verse = ?').run(fixKey, verse)
      return
    }
    this.db
      .prepare(
        `INSERT INTO verse_time_fixes (fix_key, verse, seconds) VALUES (?, ?, ?)
         ON CONFLICT (fix_key, verse) DO UPDATE SET seconds = excluded.seconds`,
      )
      .run(fixKey, verse, seconds)
  }
```

- [ ] **Step 6: Apply corrections on read; let the window save them**

- **`src/shared/ipc.ts`:** after `getChapterAudio: 'audio:chapter',` add `setVerseFix: 'audio:set-verse-fix',`.
- **`src/main/ipc.ts`:** add `import { roundTime, withVerseFixes } from '../shared/verseStarts'`, then replace the `getChapterAudio` handler with:

```ts
  ipcMain.handle(IPC.getChapterAudio, (_e, chapter: unknown) =>
    withVerseFixes(ctx.audio.chapterAudio(normalizeChapter(chapter)), key => ctx.user.getVerseFixes(key)),
  )
  // The window has checked the start fits between its neighbours; anything malformed is ignored.
  ipcMain.handle(IPC.setVerseFix, (_e, fixKey: unknown, verse: unknown, seconds: unknown) => {
    if (typeof fixKey !== 'string' || !/^(own|librivox)\|/.test(fixKey)) return
    if (typeof verse !== 'number' || !Number.isInteger(verse) || verse < 1) return
    if (seconds !== null && (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0)) return
    ctx.user.setVerseFix(fixKey, verse, seconds === null ? null : roundTime(seconds))
  })
```

- **`src/shared/api.ts`:** after `getChapterAudio(...)` add:

```ts
  /** Saves the user's start for a verse of one recording of a chapter (ChapterAudio.fixKey); null removes it. */
  setVerseFix(fixKey: string, verse: number, seconds: number | null): Promise<void>
```

- **`src/preload/index.ts`:** after `getChapterAudio: …` add:

```ts
    setVerseFix: (fixKey, verse, seconds) => ipcRenderer.invoke(IPC.setVerseFix, fixKey, verse, seconds),
```

- **`tests/helpers/fakeControlApi.ts`:** after `getChapterAudio: …` add `setVerseFix: vi.fn(async () => {}),`.

- [ ] **Step 7: Update the test literals and run everything**

Run: `npm run typecheck`

Every `ChapterAudio` literal it reports as missing properties gets the three new fields:

```ts
verseStarts: null, fixKey: null, fixedVerses: [],
```

Examples are `ACTS_10` and `OWN` in `tests/renderer/useChapterAudio.test.tsx`, the audio in `tests/renderer/AudioStudy.test.tsx`, and the `toEqual` objects in `tests/main/audioLibrary.test.ts`. If an existing `loadLibrivoxData` test compares the whole object, add `verses: null` (or the value its fixture folder gives).

Run: `npm run typecheck && npm test`
Expected: typecheck clean; all tests pass, the new ones included.

- [ ] **Step 8: Commit**

```bash
git add src/main/audio/ownVerses.ts src/shared/audio.ts src/main/audio/audioLibrary.ts src/main/index.ts src/main/userDb.ts src/shared/ipc.ts src/main/ipc.ts src/shared/api.ts src/preload/index.ts tests/helpers/fakeControlApi.ts tests/main/ownVerses.test.ts tests/main/userDbVerseFixes.test.ts tests/main/audioLibrary.test.ts
git add <each other test file the typecheck step changed, by name>
git commit -m "feat(audio): verse starts and the user's corrections on each chapter's audio

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The player can start at a verse and take a correction

**Files:**
- Modify: `src/renderer/src/control/useChapterAudio.ts`
- Test: `tests/renderer/useChapterAudio.test.tsx` (append)

**Interfaces:**
- Consumes: `window.bible.control.setVerseFix` and `getChapterAudio` (Task 5); `ChapterAudio.fixKey`.
- Produces: `ChapterAudioView` gains two members:
  - `playFrom(t: number): void`
  - `fixVerse(verse: number, seconds: number | null): Promise<void>`

- [ ] **Step 1: Write the failing tests**

Append inside `describe('useChapterAudio', …)` in `tests/renderer/useChapterAudio.test.tsx`:

```ts
  it('plays from a time in the chapter, in whichever file it falls', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.playFrom(45))
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBe(8)
    expect(el().paused).toBe(false)
    expect(view.status).toBe('playing')
    expect(view.position).toBe(45)
  })

  it('plays from a time while playing, without starting the chapter over', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    await settle(() => view.playFrom(10))
    expect(el().src).toBe('bible-audio://librivox/a.mp3')
    expect(el().currentTime).toBe(60)
    expect(view.status).toBe('playing')
  })

  it('saves a verse correction and takes up the corrected starts without stopping', async () => {
    const timed: ChapterAudio = { ...ACTS_10, verseStarts: [0.5, 9, 20], fixKey: 'librivox|Acts 10', fixedVerses: [] }
    const corrected: ChapterAudio = { ...timed, verseStarts: [0.5, 9.5, 20], fixedVerses: [2] }
    const getChapterAudio = vi.fn().mockResolvedValueOnce(timed).mockResolvedValue(corrected)
    const api = fakeControlApi({ getChapterAudio })
    await render()
    await settle(() => view.toggle())
    await settle(() => view.fixVerse(2, 9.5))
    expect(api.setVerseFix).toHaveBeenCalledWith('librivox|Acts 10', 2, 9.5)
    expect(view.audio?.verseStarts).toEqual([0.5, 9.5, 20])
    expect(view.audio?.fixedVerses).toEqual([2])
    expect(view.status).toBe('playing')
  })

  it('saves nothing for audio with no verse starts', async () => {
    const api = fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.fixVerse(2, 9.5))
    expect(api.setVerseFix).not.toHaveBeenCalled()
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- tests/renderer/useChapterAudio.test.tsx`
Expected: FAIL. `view.playFrom` and `view.fixVerse` are not functions.

- [ ] **Step 3: Add the two members**

In `src/renderer/src/control/useChapterAudio.ts`, add to `ChapterAudioView`:

```ts
  /** Plays from `t` seconds into the chapter (just before a verse's start). */
  playFrom(t: number): void
  /** Saves (or, with null, removes) the user's start for a verse of this chapter's audio, and takes up the result. */
  fixVerse(verse: number, seconds: number | null): Promise<void>
```

In the returned object, after `seek`:

```ts
    playFrom: (t: number) => {
      const a = s.current.audio
      const cur = s.current.status
      if (!a || (cur !== 'ready' && cur !== 'playing' && cur !== 'paused')) return
      continueInto.current = null
      const target = Math.min(Math.max(0, t), trackLength(a.parts, s.current.lengths))
      setPosition(target)
      play(target)
    },
    fixVerse: async (verse: number, seconds: number | null) => {
      const a = s.current.audio
      const chapter = s.current.o.chapter
      if (!a?.fixKey || !chapter) return
      await window.bible.control.setVerseFix(a.fixKey, verse, seconds)
      const fresh = await window.bible.control.getChapterAudio(chapter)
      const now = s.current.audio
      // Still the same chapter and recording: take up the corrected starts and keep playing.
      if (fresh && now && sameAudio(fresh, now)) {
        s.current.audio = fresh
        setAudio(fresh)
      }
    },
```

`play(target)` (already in the file) finds the part, loads it if needed, resumes and sets the status to playing.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npm test -- tests/renderer/useChapterAudio.test.tsx`
Expected: PASS (old and new tests).

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/control/useChapterAudio.ts tests/renderer/useChapterAudio.test.tsx
git commit -m "feat(audio): the player starts at a verse and takes up corrections

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The right-click items

**Files:**
- Create: `src/renderer/src/control/verseAudioMenu.ts`
- Modify:
  - `src/renderer/src/control/PreviewMenu.tsx`
  - `src/renderer/src/control/ReadingPane.tsx`
  - `src/renderer/src/control/ControlScreen.tsx` (near line 287, and the `<ReadingPane` props near line 990)
- Test: `tests/renderer/verseAudioMenu.test.ts` (new), `tests/renderer/PreviewMenu.test.tsx` (append), `tests/renderer/ReadingPane.test.tsx` (append)

**Interfaces:**
- Consumes:
  - `AudioStatus` and `ChapterAudioView.playFrom/fixVerse/position/audio/status` (Task 6).
  - `playFromTime`, `checkVerseFix`, `roundTime`, `REACTION`, `NUDGE` (Task 1).
  - `VerseRef` (`{ bookId, chapter, verse }`) from `src/shared/pickerSelection.ts`.
- Produces:
  - `verseAudioItems(o): VerseAudioInfo | null`
  - The types `VerseAudioInfo` and `VerseAudioActions`.
  - The prop `PreviewMenu.verseAudio?: VerseAudioActions | null`.
  - The prop `ReadingPane.verseAudioMenu?(verse: VerseRef): VerseAudioActions | null`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/verseAudioMenu.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { verseAudioItems } from '../../src/renderer/src/control/verseAudioMenu'

const JOHN_3 = { bookId: 43, chapter: 3 }
const audio = { verseStarts: [0.5, 4, 8], fixedVerses: [2] }
const at = (verse: number) => ({ bookId: 43, chapter: 3, verse })

describe('verseAudioItems', () => {
  it('offers a verse of the chapter in the audio bar that has verse starts', () => {
    expect(verseAudioItems({ verse: at(2), chapter: JOHN_3, audio, status: 'ready' })).toEqual({ verse: 2, fixed: true, canMark: false })
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'playing' })).toEqual({ verse: 1, fixed: false, canMark: true })
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'paused' })?.canMark).toBe(true)
  })

  it('offers nothing for another chapter, audio with no verse starts, or audio not ready', () => {
    expect(verseAudioItems({ verse: { bookId: 43, chapter: 4, verse: 1 }, chapter: JOHN_3, audio, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: null, audio, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio: { verseStarts: null, fixedVerses: [] }, status: 'ready' })).toBeNull()
    expect(verseAudioItems({ verse: at(1), chapter: JOHN_3, audio, status: 'loading' })).toBeNull()
    expect(verseAudioItems({ verse: at(4), chapter: JOHN_3, audio, status: 'ready' })).toBeNull()
  })
})
```

Append to `tests/renderer/PreviewMenu.test.tsx`:

```ts
describe('PreviewMenu verse audio', () => {
  const actions = (o: { fixed?: boolean; canMark?: boolean } = {}) => ({
    verse: 16,
    fixed: o.fixed ?? false,
    canMark: o.canMark ?? false,
    onPlay: vi.fn(),
    onMark: vi.fn(),
    onEarlier: vi.fn(),
    onLater: vi.fn(),
    onAutomatic: vi.fn(),
  })

  it('puts Play from verse first, then the corrections, above the other items, never disabled', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} verseAudio={actions({ fixed: true, canMark: true })} />)
    const at = (s: string) => out.indexOf(s)
    expect(at('>Play from verse 16<')).toBeGreaterThan(-1)
    expect(at('>Play from verse 16<')).toBeLessThan(at('>Verse 16 starts here<'))
    expect(at('>Verse 16 starts here<')).toBeLessThan(at('>Start ½ second earlier<'))
    expect(at('>Start ½ second earlier<')).toBeLessThan(at('>Start ½ second later<'))
    expect(at('>Start ½ second later<')).toBeLessThan(at('>Use the automatic time<'))
    expect(at('>Use the automatic time<')).toBeLessThan(at('Save verse list'))
    expect(out.match(/disabled/g)).toHaveLength(6)
  })

  it('offers Verse N starts here only while the audio is playing or paused, and the automatic time only after a correction', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(true)} verseAudio={actions()} />)
    expect(out).toContain('Play from verse 16')
    expect(out).not.toContain('starts here')
    expect(out).not.toContain('Use the automatic time')
  })

  it('has no verse audio items without them', () => {
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} verseAudio={null} />)).not.toContain('Play from verse')
  })
})
```

`props(false)` disables the six existing items, so exactly six `disabled` attributes show that none of the audio items is disabled.

Append inside `describe('ReadingPane', …)` in `tests/renderer/ReadingPane.test.tsx`:

```ts
  it('offers the verse audio items for the verse right-clicked', () => {
    const onPlay = vi.fn()
    const verseAudioMenu = vi.fn(() => ({
      verse: 10, fixed: false, canMark: false,
      onPlay, onMark: vi.fn(), onEarlier: vi.fn(), onLater: vi.fn(), onAutomatic: vi.fn(),
    }))
    render({ verseAudioMenu })
    act(() =>
      void host.querySelector('[data-verse-key="43.3.10"] span')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    expect(verseAudioMenu).toHaveBeenCalledWith({ bookId: 43, chapter: 3, verse: 10 })
    click('Play from verse 10')
    expect(onPlay).toHaveBeenCalled()
  })

  it('offers no verse audio items for a right-click outside a verse', () => {
    const verseAudioMenu = vi.fn(() => null)
    render({ verseAudioMenu })
    act(() => void host.querySelector('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    expect(verseAudioMenu).not.toHaveBeenCalled()
    expect(host.textContent).not.toContain('Play from verse')
  })
```

(John 3 in the fake groups has book id 43. If the fixture's verse spans have no inner `span`, dispatch on `[data-verse-key="43.3.10"]` itself.)

- [ ] **Step 2: Run them to see them fail**

Run: `npm test -- tests/renderer/verseAudioMenu.test.ts tests/renderer/PreviewMenu.test.tsx tests/renderer/ReadingPane.test.tsx`
Expected: FAIL. `verseAudioMenu` is missing, and the menu has no verse items.

- [ ] **Step 3: Which items a verse gets**

`src/renderer/src/control/verseAudioMenu.ts`:

```ts
import type { ChapterRef } from '../../../shared/chapters'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { AudioStatus } from './useChapterAudio'

export interface VerseAudioInfo {
  verse: number
  /** The verse's start was corrected: "Use the automatic time" is offered. */
  fixed: boolean
  /** The audio is playing or paused, so "Verse N starts here" has a place to use. */
  canMark: boolean
}

export interface VerseAudioActions extends VerseAudioInfo {
  onPlay(): void
  onMark(): void
  onEarlier(): void
  onLater(): void
  onAutomatic(): void
}

/** The verse-audio items for a right-clicked verse; null unless the audio bar's chapter is the verse's and has verse starts. */
export function verseAudioItems(o: {
  verse: VerseRef
  chapter: ChapterRef | null
  audio: { verseStarts: number[] | null; fixedVerses: number[] } | null
  status: AudioStatus
}): VerseAudioInfo | null {
  const { verse, chapter, audio, status } = o
  if (!chapter || chapter.bookId !== verse.bookId || chapter.chapter !== verse.chapter) return null
  if (!audio?.verseStarts || verse.verse < 1 || verse.verse > audio.verseStarts.length) return null
  if (status !== 'ready' && status !== 'playing' && status !== 'paused') return null
  return { verse: verse.verse, fixed: audio.fixedVerses.includes(verse.verse), canMark: status !== 'ready' }
}
```

- [ ] **Step 4: The menu shows them**

In `src/renderer/src/control/PreviewMenu.tsx`:
- Add `import type { VerseAudioActions } from './verseAudioMenu'`.
- Add a `Props` field and a destructured prop:

```ts
  /** Play from and correct the right-clicked verse; null or missing when its chapter's audio has no verse starts. */
  verseAudio?: VerseAudioActions | null
```

Replace the `item` helper and the returned markup with:

```tsx
  const item = (label: string, action: () => void, o: { autoFocus?: boolean; enabled?: boolean } = {}) => (
    <button
      type="button"
      role="menuitem"
      autoFocus={o.autoFocus ?? false}
      disabled={!(o.enabled ?? canSave)}
      onClick={() => {
        onClose()
        action()
      }}
    >
      {label}
    </button>
  )
  const v = verseAudio

  return (
    <div className="context-menu" ref={menuRef} style={{ left: x, top: y }} role="menu">
      {v && (
        <>
          {item(`Play from verse ${v.verse}`, v.onPlay, { autoFocus: true, enabled: true })}
          {v.canMark && item(`Verse ${v.verse} starts here`, v.onMark, { enabled: true })}
          {item('Start ½ second earlier', v.onEarlier, { enabled: true })}
          {item('Start ½ second later', v.onLater, { enabled: true })}
          {v.fixed && item('Use the automatic time', v.onAutomatic, { enabled: true })}
          <div className="context-menu__sep" role="separator" />
        </>
      )}
      {item('Save verse list…', onSaveList, { autoFocus: !v })}
      {item('Save verse text…', onSaveText)}
      {item('Print…', onPrint)}
      <div className="context-menu__sep" role="separator" />
      {item('Add to Recent', onAddRecent)}
      {item('Add to lesson', onAddToLesson)}
      {item('Clear', onClear)}
    </div>
  )
```

- [ ] **Step 5: The reading pane knows which verse was right-clicked**

In `src/renderer/src/control/ReadingPane.tsx`:
- Add `import type { VerseAudioActions } from './verseAudioMenu'`.
- Add the prop to the pane's props interface:

```ts
  /** The verse-audio items for a right-clicked verse, or null when it has none. */
  verseAudioMenu?(verse: VerseRef): VerseAudioActions | null
```

Below `const MENU_HEIGHT = 200`, add:

```ts
/** The verse-audio items, at most five and a separator. */
const AUDIO_MENU_HEIGHT = 170
```

Change the menu state to carry the verse:

```ts
  const [menu, setMenu] = useState<(Anchor & { verse: VerseRef | null }) | null>(null)
```

Replace `handleContextMenu` with:

```ts
  const handleContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    const key = (e.target as Element).closest?.('.reading__verse')?.querySelector('[data-verse-key]')?.getAttribute('data-verse-key')
    const [bookId, chapter, verse] = key ? key.split('.').map(Number) : []
    const at = key ? { bookId, chapter, verse } : null
    const height = MENU_HEIGHT + (at && props.verseAudioMenu?.(at) ? AUDIO_MENU_HEIGHT : 0)
    setMenu({
      x: Math.min(e.clientX, Math.max(0, window.innerWidth - MENU_WIDTH)),
      y: Math.min(e.clientY, Math.max(0, window.innerHeight - height)),
      verse: at,
    })
  }
```

In the `<PreviewMenu` element add:

```tsx
          verseAudio={menu.verse ? (props.verseAudioMenu?.(menu.verse) ?? null) : null}
```

The menu asks again at render time, so it shows the player's state as it is now.

- [ ] **Step 6: The study window carries out the items**

In `src/renderer/src/control/ControlScreen.tsx`, add the imports:
- `import { checkVerseFix, NUDGE, playFromTime, REACTION, roundTime } from '../../../shared/verseStarts'`
- `import { verseAudioItems, type VerseAudioActions } from './verseAudioMenu'`

After `openAudioSettings`, but anywhere after `notify` (line ~480) is declared works too, add:

```ts
  // Right-click on a verse of the chapter in the audio bar: play from it, or correct where it starts.
  const verseAudioMenu = (v: VerseRef): VerseAudioActions | null => {
    const info = verseAudioItems({ verse: v, chapter: audioChapter, audio: player.audio, status: player.status })
    const starts = player.audio?.verseStarts
    if (!info || !starts) return null
    const save = (t: number) => {
      const at = roundTime(t)
      const why = checkVerseFix(starts, info.verse, at)
      if (why) notify(why)
      else void player.fixVerse(info.verse, at)
    }
    return {
      ...info,
      onPlay: () => player.playFrom(playFromTime(starts, info.verse)),
      onMark: () => save(player.position - REACTION),
      onEarlier: () => save(starts[info.verse - 1] - NUDGE),
      onLater: () => save(starts[info.verse - 1] + NUDGE),
      onAutomatic: () => void player.fixVerse(info.verse, null),
    }
  }
```

If `notify` is declared below this point, move the function below `notify`; `const` arrow functions are not hoisted.

In the `<ReadingPane` element add `verseAudioMenu={verseAudioMenu}`.

- [ ] **Step 7: Run the tests and the typecheck**

Run: `npm test -- tests/renderer/verseAudioMenu.test.ts tests/renderer/PreviewMenu.test.tsx tests/renderer/ReadingPane.test.tsx && npm run typecheck && npm test`
Expected: all pass; typecheck clean.

- [ ] **Step 8: Commit**

```bash
git add src/renderer/src/control/verseAudioMenu.ts src/renderer/src/control/PreviewMenu.tsx src/renderer/src/control/ReadingPane.tsx src/renderer/src/control/ControlScreen.tsx tests/renderer/verseAudioMenu.test.ts tests/renderer/PreviewMenu.test.tsx tests/renderer/ReadingPane.test.tsx
git commit -m "feat(audio): right-click a verse to play from it or correct its start

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Help, README and the end-to-end check

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx` (the "Listening to the Bible" list, near line 471), `README.md` (the "### Listening" list, near line 49)
- Test: `tests/renderer/HelpPanel.test.tsx` (append)
- Create: `e2e/fixtures/John 03.mp3` (40 s of silence), `e2e/verse-audio.spec.ts`

**Interfaces:**
- Consumes: everything above. `OWN_VERSE_FILE` (Task 1). The menu wording (Task 7). The audio bar's Play/Pause button `aria-label` and its time text (`.audio-bar`, "0:09 / 0:40").

- [ ] **Step 1: Write the failing Help test**

Append inside `describe('HelpPanel', …)` in `tests/renderer/HelpPanel.test.tsx`:

```ts
  it('explains playing from a verse and correcting its start', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Play from verse 16')
    expect(out).toContain('Verse 16 starts here')
    expect(out).toContain('npm run own-verse-times')
  })
```

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: FAIL. The text is missing.

- [ ] **Step 2: Write the Help and README text**

In `HelpPanel.tsx`, add this `<li>` after the one that begins `<strong>▶</strong> / <strong>⏸</strong>`:

```tsx
          <li>
            <strong>Play from a verse</strong>: right-click a verse of the chapter in the bar and choose{' '}
            <strong>Play from verse 16</strong>. It starts at the beginning of that verse, never in the middle. This works for
            the LibriVox reading, and for your own recordings once their verse times are made (see below). If a verse starts in
            the wrong place, right-click it while the chapter plays: <strong>Verse 16 starts here</strong> saves the spot you
            are listening to, <strong>Start ½ second earlier</strong> and <strong>later</strong> nudge it, and{' '}
            <strong>Use the automatic time</strong> takes your correction away. Corrections are kept on this computer.
          </li>
          <li>
            Verse times for your own recordings are made once, on a computer with the development tools, by running{' '}
            <code>npm run own-verse-times -- &quot;your recordings folder&quot;</code>. It listens to every recording (hours for
            a whole Bible) and saves <code>Bible Display verse times.json</code> in the folder, which goes with the folder if
            you copy it. A recording that is later replaced plays from the start of the chapter until it is run again.
          </li>
```

In `README.md`, add after the "The bar under the reading pane…" bullet:

```markdown
- **Play from a verse**: right-click a verse of the chapter in the bar → **Play from verse N**; it always starts at a verse's beginning. Wrong place? While it plays, right-click → **Verse N starts here**, **Start ½ second earlier/later**, or **Use the automatic time**; corrections are saved in this computer's settings. LibriVox verse times ship with the app (`resources/audio/librivox-verses.json`, built by `npm run import-verse-times`). For your own recordings run `npm run own-verse-times -- "<folder>"` once; it writes `Bible Display verse times.json` beside them (never shipped).
```

Run: `npm test -- tests/renderer/HelpPanel.test.tsx`
Expected: PASS.

- [ ] **Step 3: Make the silent test recording**

```bash
mkdir -p e2e/fixtures
ffmpeg -y -f lavfi -i anullsrc=r=8000:cl=mono -t 40 -c:a libmp3lame -b:a 8k "e2e/fixtures/John 03.mp3"
```

Expected: a file of about 40 KB.

- [ ] **Step 4: Write the end-to-end test**

`e2e/verse-audio.spec.ts`:

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { OWN_VERSE_FILE } from '../src/shared/verseStarts'
import { stubDialogs } from './support/standIns'

/*
 * Playing from a verse and correcting its start, driving the real app built by `npm run e2e`, with a fresh user-data
 * folder and a folder holding one silent "John 03.mp3" with made-up verse times: verse n starts at n - 0.5 s.
 */

const ROOT = resolve(__dirname, '..')

let app: ElectronApplication
let page: Page
let work: string

async function launch(): Promise<void> {
  app = await _electron.launch({ args: ['.', `--user-data-dir=${join(work, 'user-data')}`], cwd: ROOT })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

const audioBar = () => page.getByRole('group', { name: 'Audio' })
const rightClickVerse = (verse: number) => page.locator(`[data-verse-key="43.3.${verse}"]`).click({ button: 'right' })
const openJohn3 = async () => {
  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.keyboard.press('Enter')
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(audioBar()).toContainText('/ 0:40')
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  const own = join(work, 'recordings')
  mkdirSync(own)
  copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), join(own, 'John 03.mp3'))
  const s = statSync(join(own, 'John 03.mp3'))
  const verses = Array.from({ length: 36 }, (_, i) => i + 0.5)
  writeFileSync(
    join(own, OWN_VERSE_FILE),
    JSON.stringify({ version: 1, files: { 'John 03.mp3': { size: s.size, modified: s.mtime.toISOString(), verses } } }),
  )
  await launch()
  await stubDialogs(app, { open: own })
  await audioBar().getByRole('button', { name: 'Set up audio…' }).click()
  await page.getByRole('region', { name: 'My recordings' }).getByRole('button', { name: 'Choose…' }).click()
  await page.getByRole('button', { name: 'Close audio settings' }).click()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('plays from the verse right-clicked', async () => {
  await openJohn3()
  await rightClickVerse(10)
  await page.getByRole('menuitem', { name: 'Play from verse 10' }).click()
  await expect(audioBar().getByRole('button', { name: 'Pause' })).toBeVisible()
  // Verse 10 starts at 9.5 s; playing begins 0.15 s before.
  await expect(audioBar()).toContainText(/0:(09|1\d) \//)
  await audioBar().getByRole('button', { name: 'Pause' }).click()
})

test('keeps a corrected start after a restart, until the automatic time is chosen again', async () => {
  await rightClickVerse(5)
  await page.getByRole('menuitem', { name: 'Start ½ second later' }).click()
  await rightClickVerse(5)
  await expect(page.getByRole('menuitem', { name: 'Use the automatic time' })).toBeVisible()
  await page.keyboard.press('Escape')

  await app.close()
  await launch()
  await openJohn3()
  await rightClickVerse(5)
  await page.getByRole('menuitem', { name: 'Use the automatic time' }).click()
  await rightClickVerse(5)
  await expect(page.getByRole('menuitem', { name: 'Play from verse 5' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Use the automatic time' })).toHaveCount(0)
  await page.keyboard.press('Escape')
})
```

- [ ] **Step 5: Run it**

Close any running Bible Display windows started by this session first. Do not run this while videos are being recorded.

Run: `npm run e2e -- e2e/verse-audio.spec.ts`
Expected: 2 passed.

If a selector does not match, look at the real markup before changing the test; the menu wording stays as written. Examples are the John 3 reference box placeholder and the "Set up audio…" button.

- [ ] **Step 6: Run everything**

Run: `npm run typecheck && npm test && npm run check-audio`
Expected: typecheck clean; all unit tests pass; "Audio timings are good: … with verse starts for every chapter."

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/HelpPanel.test.tsx "e2e/fixtures/John 03.mp3" e2e/verse-audio.spec.ts
git commit -m "docs(audio): play from a verse; e2e check

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## After the tasks (with the user, not a subagent)

- **The user's Scourby folder:** run `npm run own-verse-times -- "C:\Users\Bob\Documents\Audio Bible Scourby"` in the background, only after the user says yes, because it writes into their folder. It takes about 15–16 hours and can be stopped and run again.
- **Try it in the app.** Then merge, push and build the installer, each only on the user's OK.
