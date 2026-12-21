# Find Verse Times in the App — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can click **Find verse times…** in the audio settings and Bible Display, using a speech pack it downloads once, works out where every verse starts in their own recordings, in the background, with Pause, Stop and carry-on.

**Architecture:** A Python "speech pack" (embedded Python + faster-whisper + the `base.en` model + `find-words.py`) is built by a repo script, hosted on a GitHub release, downloaded and SHA-256-checked by the main process, and unzipped into user data. A `VerseFinder` in the main process runs the pack once per recording as a low-priority child process, aligns the words to the verse text (existing `alignVerses`, plus a new pause placement), and saves entries to the folder's verse-times file (or a fallback file in user data). `AudioService` owns the one job; the renderer shows it in the audio settings through new IPC calls.

**Tech Stack:** Electron 44, electron-vite, React 19, TypeScript, Vitest (node and jsdom), Playwright `_electron`, Node `zlib`/`crypto`/`child_process`, Python 3.11 embeddable + faster-whisper 1.2.1 (pack only).

**Spec:** `docs/superpowers/specs/2026-12-20-find-verse-times-design.md` (read it first). Builds on `docs/superpowers/specs/2026-12-20-verse-audio-design.md`.

## Global Constraints

- Code style: no semicolons, single quotes, 2-space indent, comments only where they say something the code cannot.
- Commands: `npm test -- <paths>` (Vitest runs under Electron-as-Node), `npm run typecheck`, `npm run e2e -- <spec>` (builds, then opens real app windows).
- Git: add files by name only — never `git add -A` or `git add .`. These stay untracked: `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp`, `docs/superpowers/plans/additional features.txt`, `videos/voiceover.html`. End commit messages with a `Co-Authored-By:` line for your model.
- Never run anything on, or write into, `C:\Users\Bob\Documents\Audio Bible Scourby`. A check may copy up to three files from it into a fresh `mktemp -d` folder, and must delete that folder afterwards. Nothing derived from Scourby goes in the repo.
- Never stop processes you did not start; the user's installed BibleDisplay.exe may be running.
- The speech pack is never committed; `release/` is git-ignored. `resources/audio/speech-pack.json` stays the empty placeholder in every task except Task 10.
- Pack version: `SPEECH_PACK_VERSION = 1`; zip name `bible-display-speech-1.zip`; download address `https://github.com/ucrdba/BibleDisplay/releases/download/speech-pack-1/bible-display-speech-1.zip`.
- Model: `base.en` (Systran/faster-whisper-base.en) in the pack; the developer script keeps `small.en`.
- Pause placement: window 1.2 s before to 1.0 s after a start, lead 0.05 s; pauses are quiet stretches ≥ 150 ms, quiet = below 30% of the way from the 10th to the 90th loudness percentile, 10 ms frames.
- Child process: below-normal priority, 30-minute limit per recording, killed on pause, stop and quit.
- User data folder: `app.getPath('userData')` (`%APPDATA%\BibleDisplay`). Pack: `<userData>\speech\1\`. Fallback verse times: `<userData>\verse-times\<first 16 hex of SHA-1 of the lower-cased resolved folder path>.json`.
- Wording shown to teachers is copied verbatim from the tasks below.
- The second screen is "the monitor or projector", never "the TV".

## Decisions made while planning (they refine the spec)

- The pack's finished-marker is `pack.json` (`{"version": 1, "command": ["python.exe", "-I", "find-words.py"]}`), not a `VERSION` file; the command is read from it so the e2e test can install a fake pack that runs Node.
- The download's address, size and SHA-256 live in `resources/audio/speech-pack.json` (shipped as `audio/speech-pack.json`), written by Task 10 after the upload, rather than as TypeScript constants. An empty placeholder means "not set up in this copy".
- "Carry on finding verse times (n chapters left)" is shown whenever some, but not all, recordings have verse times; no run history is stored.
- `data/audio/find-words.py` is one program for both the pack and `own-verse-times` (the script passes `small.en`). `data/audio/transcribe.py` stays as it is for the LibriVox import.

## File map

| File | Responsibility |
|---|---|
| `data/audio/find-words.py` (new) | words with times + pauses for one recording |
| `data/lib/audio/alignVerses.ts` | + `placeAtPauses` |
| `data/lib/audio/findChapters.ts` | `Transcript` gains optional `pauses` |
| `data/own-verse-times.ts` | uses `find-words.py` and `placeAtPauses` |
| `src/main/audio/unzip.ts` (new) | extracts a zip (stored/deflated) safely |
| `src/main/audio/speechPack.ts` (new) | pack info, finding an installed pack, download + check + unzip |
| `scripts/build-speech-pack.ts` (new) | builds the zip into `release/speech/` |
| `resources/audio/speech-pack.json` (new) | the download's address, size, SHA-256 (placeholder until Task 10) |
| `src/main/audio/verseTimesStore.ts` (new) | reads/writes the folder file with the fallback file |
| `src/main/audio/ownVerses.ts` | also reads the fallback file |
| `src/main/audio/audioLibrary.ts` | passes the fallback path; `own.withTimes` |
| `src/main/audio/runChild.ts` (new) | runs one child process: low priority, time limit, abort |
| `src/main/audio/verseFinder.ts` (new) | the per-recording loop with pause/stop/progress |
| `src/shared/audio.ts` | `FinderState`, `AudioState.finder`, `speechAvailable`, `own.withTimes` |
| `src/main/audio/audioService.ts` | owns the finder job |
| `src/main/index.ts`, `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `tests/helpers/fakeControlApi.ts` | wiring |
| `src/renderer/src/control/VerseTimesFinder.tsx` (new) | the finder's part of the audio settings |
| `src/renderer/src/control/AudioSettings.tsx`, `ControlScreen.tsx`, `control.css` | showing it |
| `src/renderer/src/control/HelpPanel.tsx`, `README.md` | docs |
| `e2e/find-verse-times.spec.ts`, `e2e/fixtures/fake-find-words.cjs` (new) | end-to-end check |

---

### Task 1: find-words.py and pause placement

**Files:**
- Create: `data/audio/find-words.py`
- Modify: `data/lib/audio/alignVerses.ts`, `data/lib/audio/findChapters.ts:11-14`, `data/own-verse-times.ts`
- Test: `tests/data/alignVerses.test.ts`

**Interfaces:**
- Produces: `placeAtPauses(starts: number[], pauses: [number, number][]): number[]` and constants `PAUSE_BEFORE = 1.2`, `PAUSE_AFTER = 1.0`, `PAUSE_LEAD = 0.05` exported from `data/lib/audio/alignVerses.ts`; `Transcript.pauses?: [number, number][]`; `find-words.py` usage `python -I find-words.py <recording> <output.json> [model]`, output `{"duration", "words": [{word, start, end}], "pauses": [[start, end], ...]}`.

- [ ] **Step 1: Write the failing tests** — append to `tests/data/alignVerses.test.ts` (add `placeAtPauses` to its import from `../../data/lib/audio/alignVerses`):

```ts
describe('placeAtPauses', () => {
  it('moves each start to just before the end of the nearest pause in reach', () => {
    expect(placeAtPauses([0, 10, 20], [[9, 9.6], [19.5, 20.5]])).toEqual([0, 9.55, 20.45])
  })
  it('leaves a start with no pause ending from 1.2 s before to 1.0 s after it', () => {
    expect(placeAtPauses([10], [[5, 8.7]])).toEqual([10])
    expect(placeAtPauses([10], [[10.5, 11.1]])).toEqual([10])
    expect(placeAtPauses([10], [[8, 8.8]])).toEqual([8.75])
    expect(placeAtPauses([10], [[10.5, 11]])).toEqual([10.95])
  })
  it('picks the closer of two pause ends', () => {
    expect(placeAtPauses([10], [[8, 9], [10, 10.3]])).toEqual([10.25])
  })
  it('never lets the starts stop rising, and never goes below 0', () => {
    // Start 1 would move to 1.55, not before start 2 (1.5), so it stays; start 2 then moves to 1.55.
    expect(placeAtPauses([1, 1.5], [[0.5, 1.6]])).toEqual([1, 1.55])
    expect(placeAtPauses([0.02], [[0, 0.03]])).toEqual([0])
  })
  it('changes nothing without pauses', () => {
    expect(placeAtPauses([0, 3.2, 7], [])).toEqual([0, 3.2, 7])
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/data/alignVerses.test.ts`
Expected: FAIL, `placeAtPauses` is not exported.

- [ ] **Step 3: Implement** — in `data/lib/audio/alignVerses.ts`, after `alignVerses`:

```ts
/** A verse start moves to a pause that ends this long before it at most… */
export const PAUSE_BEFORE = 1.2
/** …or this long after it. */
export const PAUSE_AFTER = 1.0
/** It starts this long before the pause ends, so the first sound is not clipped. */
export const PAUSE_LEAD = 0.05

/**
 * Readers pause between verses, so each start moves to just before the end of the nearest pause that ends from
 * PAUSE_BEFORE before to PAUSE_AFTER after it. A start with no pause in reach, or one whose move would stop the starts
 * rising, stays where it is. Starts and pauses are seconds in the same file.
 */
export function placeAtPauses(starts: number[], pauses: [number, number][]): number[] {
  const out = [...starts]
  for (let i = 0; i < out.length; i++) {
    const s = starts[i]
    let best: number | null = null
    for (const [, end] of pauses) {
      if (end < s - PAUSE_BEFORE || end > s + PAUSE_AFTER) continue
      if (best === null || Math.abs(end - s) < Math.abs(best - s)) best = end
    }
    if (best === null) continue
    const t = round(Math.max(0, best - PAUSE_LEAD))
    const before = i > 0 ? out[i - 1] : -Infinity
    const after = i + 1 < starts.length ? starts[i + 1] : Infinity
    if (t > before && t < after) out[i] = t
  }
  return out
}
```

In `data/lib/audio/findChapters.ts` change the interface to:

```ts
export interface Transcript {
  duration: number
  words: Word[]
  /** Quiet stretches, [start, end] in seconds; written by find-words.py, missing from older transcripts. */
  pauses?: [number, number][]
}
```

- [ ] **Step 4: Run the tests**

Run: `npm test -- tests/data/alignVerses.test.ts`
Expected: PASS.

- [ ] **Step 5: Write `data/audio/find-words.py`**

```python
# Writes the words of one recording, with their times, and the pauses in the reading, as JSON:
# {"duration": s, "words": [{"word", "start", "end"}], "pauses": [[start, end], ...]}
# Usage: python -I find-words.py <recording> <output.json> [model]
# model: a faster-whisper model name (e.g. small.en) or folder. Default: the "model" folder beside this file (the
# speech pack has one), else small.en. Used by the app's speech pack and by npm run own-verse-times. Run with -I, so it
# imports nothing from its own folder.
import json
import os
import sys

import numpy as np
from faster_whisper import WhisperModel, decode_audio

RATE = 16000


def pauses(audio):
    hop = RATE // 100  # 10 ms frames
    n = len(audio) // hop
    if n == 0:
        return []
    frames = audio[: n * hop].reshape(n, hop).astype(np.float32)
    loud = 20 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12) + 1e-9)
    lo, hi = np.percentile(loud, 10), np.percentile(loud, 90)
    quiet = loud < lo + 0.3 * (hi - lo)
    out, i = [], 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * 10 >= 150:
                out.append([round(i / 100, 2), round(j / 100, 2)])
            i = j
        else:
            i += 1
    return out


src, out = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
bundled = os.path.join(here, 'model')
name = sys.argv[3] if len(sys.argv) > 3 else (bundled if os.path.isdir(bundled) else 'small.en')
audio = decode_audio(src, sampling_rate=RATE)
model = WhisperModel(name, device='cpu', compute_type='int8')
segments, _ = model.transcribe(audio, language='en', word_timestamps=True, beam_size=1)
words = [
    {'word': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2)}
    for s in segments
    for w in (s.words or [])
]
tmp = out + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump({'duration': round(len(audio) / RATE, 2), 'words': words, 'pauses': pauses(audio)}, f)
os.replace(tmp, out)
```

- [ ] **Step 6: Make `own-verse-times` use it** — in `data/own-verse-times.ts`:
  - import `placeAtPauses` alongside `alignVerses`;
  - change the spawn line to
    `const run = spawnSync(PY, ['-I', join('data', 'audio', 'find-words.py'), path, words, 'small.en'], { stdio: 'inherit', timeout: 30 * 60 * 1000 })`;
  - change the entry line to
    `data.files[name] = { size: s.size, fingerprint: fingerprintSync(path), verses: placeAtPauses(r.starts, t.pauses ?? []) }`;
  - in the header comment, after "Needs the Python environment…", add: `Starts are moved to the pauses between verses (placeAtPauses).`

- [ ] **Step 7: Check find-words.py for real** (one copied recording, then delete the copy)

```bash
T=$(mktemp -d); cp "/c/Users/Bob/Documents/Audio Bible Scourby/John 03.mp3" "$T/"
data/source/audio/.venv/Scripts/python.exe -I data/audio/find-words.py "$(cygpath -w "$T/John 03.mp3")" "$(cygpath -w "$T/w.json")" small.en
python -c "import json,sys;d=json.load(open(sys.argv[1]));print(d['duration'],len(d['words']),len(d['pauses']))" "$(cygpath -w "$T/w.json")"
npm run own-verse-times -- "$T" | tail -3
rm -rf "$T"
```

Expected: duration about 282, several hundred words, dozens of pauses; the script reports about 35 of 36 verses heard. Then `npm run typecheck` and `npm test -- tests/data` pass.

- [ ] **Step 8: Commit**

```bash
git add data/audio/find-words.py data/lib/audio/alignVerses.ts data/lib/audio/findChapters.ts data/own-verse-times.ts tests/data/alignVerses.test.ts
git commit -m "feat(audio): find-words.py notes the pauses, and verse starts move to them"
```

---

### Task 2: Unzipping

**Files:**
- Create: `src/main/audio/unzip.ts`, `tests/helpers/makeZip.ts`
- Test: `tests/main/unzip.test.ts`

**Interfaces:**
- Produces: `unzip(zipPath: string, dest: string): Promise<number>` (number of files written); throws `Error` with a message for a damaged, encrypted, zip64 or unsafe archive. Test helper `makeZip(entries: { name: string; data?: Buffer | string; deflate?: boolean }[]): Buffer` (a name ending in `/` is a folder).

- [ ] **Step 1: Write the helper** `tests/helpers/makeZip.ts`:

```ts
import { crc32, deflateRawSync } from 'node:zlib'

/** A zip in memory, stored or deflated, for tests. A name ending in "/" is a folder. */
export function makeZip(entries: { name: string; data?: Buffer | string; deflate?: boolean }[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8')
    const raw = Buffer.from(e.data ?? '')
    const body = e.deflate ? deflateRawSync(raw) : raw
    const method = e.deflate ? 8 : 0
    const crc = crc32(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, body)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(body.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += 30 + name.length + body.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cd, end])
}
```

- [ ] **Step 2: Write the failing tests** `tests/main/unzip.test.ts`:

```ts
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { unzip } from '../../src/main/audio/unzip'
import { makeZip } from '../helpers/makeZip'

const dir = () => mkdtempSync(join(tmpdir(), 'unzip-'))
const zipOf = (entries: Parameters<typeof makeZip>[0]) => {
  const d = dir()
  writeFileSync(join(d, 'a.zip'), makeZip(entries))
  return join(d, 'a.zip')
}

describe('unzip', () => {
  it('writes stored and deflated files, and folders', async () => {
    const big = 'in the beginning '.repeat(5000)
    const out = join(dir(), 'out')
    const n = await unzip(zipOf([{ name: 'model/' }, { name: 'model/a.txt', data: 'abc' }, { name: 'b.txt', data: big, deflate: true }]), out)
    expect(n).toBe(2)
    expect(readFileSync(join(out, 'model', 'a.txt'), 'utf8')).toBe('abc')
    expect(readFileSync(join(out, 'b.txt'), 'utf8')).toBe(big)
  })

  it('refuses names that would land outside the folder', async () => {
    for (const name of ['../evil.txt', 'a/../../evil.txt', '/abs.txt', 'C:/x.txt', 'a\\..\\..\\evil.txt']) {
      const out = join(dir(), 'out')
      await expect(unzip(zipOf([{ name, data: 'x' }]), out)).rejects.toThrow(/unsafe/)
      expect(existsSync(join(out, '..', 'evil.txt'))).toBe(false)
    }
  })

  it('refuses a file that is not a zip', async () => {
    const d = dir()
    writeFileSync(join(d, 'not.zip'), 'hello')
    await expect(unzip(join(d, 'not.zip'), join(d, 'out'))).rejects.toThrow(/not a zip/)
  })
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npm test -- tests/main/unzip.test.ts`
Expected: FAIL, cannot find `unzip`.

- [ ] **Step 4: Implement** `src/main/audio/unzip.ts`:

```ts
// Extracts a zip of stored and deflated files (what Python's zipfile writes). No zip64, no encryption.
import { mkdir, open, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { inflateRaw } from 'node:zlib'

const inflate = promisify(inflateRaw)

/** The entry's path inside `dest`, or an error for a name that would land outside it. */
function safePath(dest: string, name: string): string {
  const parts = name.replace(/\\/g, '/').split('/')
  if (name.startsWith('/') || name.startsWith('\\') || name.includes(':') || parts.includes('..')) {
    throw new Error(`The zip has an unsafe file name: ${name}`)
  }
  return join(dest, ...parts.filter(p => p !== ''))
}

/** Writes every file of the zip under `dest`; returns how many files it wrote. */
export async function unzip(zipPath: string, dest: string): Promise<number> {
  const f = await open(zipPath, 'r')
  try {
    const { size } = await f.stat()
    const tailLength = Math.min(size, 22 + 65535)
    const tail = Buffer.alloc(tailLength)
    await f.read(tail, 0, tailLength, size - tailLength)
    let end = -1
    for (let i = tailLength - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        end = i
        break
      }
    }
    if (end < 0) throw new Error('The file is not a zip.')
    const count = tail.readUInt16LE(end + 10)
    const cdSize = tail.readUInt32LE(end + 12)
    const cdOffset = tail.readUInt32LE(end + 16)
    if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('The zip is too large (zip64 is not supported).')
    const cd = Buffer.alloc(cdSize)
    await f.read(cd, 0, cdSize, cdOffset)
    await mkdir(dest, { recursive: true })
    let written = 0
    let p = 0
    for (let k = 0; k < count; k++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip is damaged.')
      const flags = cd.readUInt16LE(p + 8)
      const method = cd.readUInt16LE(p + 10)
      const compSize = cd.readUInt32LE(p + 20)
      const fullSize = cd.readUInt32LE(p + 24)
      const nameLength = cd.readUInt16LE(p + 28)
      const extraLength = cd.readUInt16LE(p + 30)
      const commentLength = cd.readUInt16LE(p + 32)
      const localOffset = cd.readUInt32LE(p + 42)
      const name = cd.toString('utf8', p + 46, p + 46 + nameLength)
      p += 46 + nameLength + extraLength + commentLength
      if (flags & 1) throw new Error('The zip is encrypted.')
      const target = safePath(dest, name)
      if (name.endsWith('/') || name.endsWith('\\')) {
        await mkdir(target, { recursive: true })
        continue
      }
      const local = Buffer.alloc(30)
      await f.read(local, 0, 30, localOffset)
      if (local.readUInt32LE(0) !== 0x04034b50) throw new Error('The zip is damaged.')
      const dataAt = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28)
      const body = Buffer.alloc(compSize)
      await f.read(body, 0, compSize, dataAt)
      let data: Buffer
      if (method === 0) data = body
      else if (method === 8) data = await inflate(body)
      else throw new Error(`The zip uses a packing method this cannot read (${method}).`)
      if (data.length !== fullSize) throw new Error('The zip is damaged.')
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, data)
      written++
    }
    return written
  } finally {
    await f.close()
  }
}
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- tests/main/unzip.test.ts` then `npm run typecheck`
Expected: PASS; typecheck clean.

- [ ] **Step 6: Commit**

```bash
git add src/main/audio/unzip.ts tests/helpers/makeZip.ts tests/main/unzip.test.ts
git commit -m "feat(audio): unzip stored and deflated zips, refusing unsafe names"
```

---

### Task 3: The speech pack: info, installed pack, download

**Files:**
- Create: `src/main/audio/speechPack.ts`, `resources/audio/speech-pack.json`
- Modify: `package.json` (`build.extraResources`)
- Test: `tests/main/speechPack.test.ts`

**Interfaces:**
- Consumes: `unzip` (Task 2); `DownloadOptions`, `DownloadResult` from `src/main/audio/librivoxDownload.ts`.
- Produces (all exported from `src/main/audio/speechPack.ts`):

```ts
export const SPEECH_PACK_VERSION = 1
export interface SpeechPackInfo { version: number; url: string; size: number; sha256: string }
export interface InstalledPack { dir: string; command: string[] }
export type InstallResult = { kind: 'done'; pack: InstalledPack } | { kind: 'canceled' } | { kind: 'error'; message: string }
export function loadSpeechPackInfo(audioDir: string): SpeechPackInfo | null
export function installedPack(root: string): Promise<InstalledPack | null>
export interface InstallOptions {
  root: string
  info: SpeechPackInfo
  download(o: DownloadOptions): Promise<DownloadResult>
  onProgress(bytesDone: number, bytesTotal: number): void
  signal: AbortSignal
  freeBytes?(path: string): Promise<number>
}
export function installPack(o: InstallOptions): Promise<InstallResult>
```

- [ ] **Step 1: Create the placeholder** `resources/audio/speech-pack.json`:

```json
{ "version": 1, "url": "", "size": 0, "sha256": "" }
```

and add to `package.json` `build.extraResources`, after the `librivox-verses.json` entry:

```json
      {
        "from": "resources/audio/speech-pack.json",
        "to": "audio/speech-pack.json"
      },
```

- [ ] **Step 2: Write the failing tests** `tests/main/speechPack.test.ts`:

```ts
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { DownloadOptions, DownloadResult } from '../../src/main/audio/librivoxDownload'
import { installedPack, installPack, loadSpeechPackInfo, type SpeechPackInfo } from '../../src/main/audio/speechPack'
import { makeZip } from '../helpers/makeZip'

const dir = () => mkdtempSync(join(tmpdir(), 'speech-'))
const PACK_JSON = JSON.stringify({ version: 1, command: ['python.exe', '-I', 'find-words.py'] })
const ZIP = makeZip([{ name: 'pack.json', data: PACK_JSON }, { name: 'find-words.py', data: 'print(1)', deflate: true }])
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const INFO: SpeechPackInfo = { version: 1, url: 'https://example.org/rel/bible-display-speech-1.zip', size: ZIP.length, sha256: sha(ZIP) }

/** A download that writes these bytes as the one file asked for. */
const serving = (bytes: Buffer) =>
  vi.fn(async (o: DownloadOptions): Promise<DownloadResult> => {
    mkdirSync(o.folder, { recursive: true })
    writeFileSync(join(o.folder, o.files[0].name), bytes)
    o.onProgress({ filesDone: 1, filesTotal: 1, bytesDone: bytes.length, bytesTotal: bytes.length })
    return { kind: 'done' }
  })
const opts = (root: string, download: ReturnType<typeof serving>) => ({
  root,
  info: INFO,
  download,
  onProgress: vi.fn(),
  signal: new AbortController().signal,
  freeBytes: async () => 10e9,
})

describe('loadSpeechPackInfo', () => {
  it('reads the address, size and checksum, and is null for the placeholder or a damaged file', () => {
    const d = dir()
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify({ version: 1, url: '', size: 0, sha256: '' }))
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify(INFO))
    expect(loadSpeechPackInfo(d)).toEqual(INFO)
    writeFileSync(join(d, 'speech-pack.json'), JSON.stringify({ ...INFO, url: 'http://example.org/x.zip' }))
    expect(loadSpeechPackInfo(d)).toBeNull()
    writeFileSync(join(d, 'speech-pack.json'), '{')
    expect(loadSpeechPackInfo(d)).toBeNull()
  })
})

describe('installPack', () => {
  it('downloads, checks and unpacks the pack, then finds it without downloading again', async () => {
    const root = dir()
    const download = serving(ZIP)
    const r = await installPack(opts(root, download))
    expect(r).toEqual({ kind: 'done', pack: { dir: join(root, '1'), command: ['python.exe', '-I', 'find-words.py'] } })
    expect(download.mock.calls[0][0]).toMatchObject({ baseUrl: 'https://example.org/rel', files: [{ name: 'bible-display-speech-1.zip', size: ZIP.length }] })
    expect(existsSync(join(root, '1', 'find-words.py'))).toBe(true)
    expect(readdirSync(root)).toEqual(['1'])
    expect(await installedPack(root)).toEqual({ dir: join(root, '1'), command: ['python.exe', '-I', 'find-words.py'] })
  })

  it('deletes a download whose checksum is wrong and runs nothing from it', async () => {
    const root = dir()
    const bad = Buffer.from(ZIP)
    bad[bad.length - 30] ^= 0xff
    const r = await installPack(opts(root, serving(bad)))
    expect(r).toEqual({ kind: 'error', message: 'The speech tool did not download correctly. Try again.' })
    expect(readdirSync(root)).toEqual([])
    expect(await installedPack(root)).toBeNull()
  })

  it('says how much room it needs', async () => {
    const root = dir()
    const r = await installPack({ ...opts(root, serving(ZIP)), info: { ...INFO, size: 250e6 }, freeBytes: async () => 100e6 })
    expect(r.kind).toBe('error')
    expect((r as { message: string }).message).toMatch(/^The speech tool needs 1,000 MB free on drive /)
  })

  it('passes on a cancelled or failed download', async () => {
    const root = dir()
    const cancel = vi.fn(async (): Promise<DownloadResult> => ({ kind: 'canceled' }))
    expect(await installPack({ ...opts(root, serving(ZIP)), download: cancel })).toEqual({ kind: 'canceled' })
    const fail = vi.fn(async (): Promise<DownloadResult> => ({ kind: 'error', message: 'offline' }))
    expect(await installPack({ ...opts(root, serving(ZIP)), download: fail })).toEqual({ kind: 'error', message: 'offline' })
  })
})

describe('installedPack', () => {
  it('is null for a missing, damaged or other-version pack', async () => {
    const root = dir()
    expect(await installedPack(root)).toBeNull()
    mkdirSync(join(root, '1'))
    writeFileSync(join(root, '1', 'pack.json'), JSON.stringify({ version: 2, command: ['x'] }))
    expect(await installedPack(root)).toBeNull()
    writeFileSync(join(root, '1', 'pack.json'), JSON.stringify({ version: 1, command: [] }))
    expect(await installedPack(root)).toBeNull()
  })
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npm test -- tests/main/speechPack.test.ts`
Expected: FAIL, cannot find the module.

- [ ] **Step 4: Implement** `src/main/audio/speechPack.ts`:

```ts
// The speech pack: embedded Python, faster-whisper, the base.en model and find-words.py, downloaded once into user data.
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync } from 'node:fs'
import { mkdir, readFile, rename, rm, statfs } from 'node:fs/promises'
import { join, parse } from 'node:path'
import type { DownloadOptions, DownloadResult } from './librivoxDownload'
import { unzip } from './unzip'

export const SPEECH_PACK_VERSION = 1

/** Where this copy downloads the pack from: resources/audio/speech-pack.json, written when the pack is published. */
export interface SpeechPackInfo {
  version: number
  url: string
  size: number
  sha256: string
}

/** A pack on disk: its folder, and the command (pack.json) that runs find-words, relative to the folder. */
export interface InstalledPack {
  dir: string
  command: string[]
}

export type InstallResult = { kind: 'done'; pack: InstalledPack } | { kind: 'canceled' } | { kind: 'error'; message: string }

/** The pack this copy downloads; null when none is set up (the placeholder) or the file is damaged. */
export function loadSpeechPackInfo(audioDir: string): SpeechPackInfo | null {
  try {
    const i = JSON.parse(readFileSync(join(audioDir, 'speech-pack.json'), 'utf8')) as Partial<SpeechPackInfo>
    if (i.version !== SPEECH_PACK_VERSION) return null
    if (typeof i.url !== 'string' || !i.url.startsWith('https://')) return null
    if (!Number.isInteger(i.size) || (i.size as number) <= 0) return null
    if (typeof i.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(i.sha256)) return null
    return { version: i.version, url: i.url, size: i.size as number, sha256: i.sha256 }
  } catch {
    return null
  }
}

/** The finished pack under `root`, or null. Only a pack.json of this version marks a pack as finished. */
export async function installedPack(root: string): Promise<InstalledPack | null> {
  const dir = join(root, String(SPEECH_PACK_VERSION))
  try {
    const p = JSON.parse(await readFile(join(dir, 'pack.json'), 'utf8')) as { version?: unknown; command?: unknown }
    if (p.version !== SPEECH_PACK_VERSION || !Array.isArray(p.command) || p.command.length === 0) return null
    if (!p.command.every(c => typeof c === 'string' && c !== '')) return null
    return { dir, command: p.command as string[] }
  } catch {
    return null
  }
}

export interface InstallOptions {
  root: string
  info: SpeechPackInfo
  download(o: DownloadOptions): Promise<DownloadResult>
  onProgress(bytesDone: number, bytesTotal: number): void
  signal: AbortSignal
  /** Free bytes on the drive; defaults to asking the disk. */
  freeBytes?(path: string): Promise<number>
}

const sha256Of = (path: string) =>
  new Promise<string>((resolve, reject) => {
    const h = createHash('sha256')
    createReadStream(path)
      .on('data', d => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject)
  })

const diskFree = async (path: string) => {
  const s = await statfs(path)
  return s.bavail * s.bsize
}

/** Downloads the pack, checks its SHA-256, and unpacks it into root/<version>. Nothing that fails the check is kept. */
export async function installPack(o: InstallOptions): Promise<InstallResult> {
  await mkdir(o.root, { recursive: true })
  // The zip, then everything unpacked from it (about two and a half times as much), with room to spare.
  const needed = o.info.size * 4
  if ((await (o.freeBytes ?? diskFree)(o.root)) < needed) {
    const mb = Math.ceil(needed / 1e6).toLocaleString('en-US')
    return { kind: 'error', message: `The speech tool needs ${mb} MB free on drive ${parse(o.root).root.replace(/\\$/, '')}.` }
  }
  const slash = o.info.url.lastIndexOf('/')
  const name = o.info.url.slice(slash + 1)
  const downloads = join(o.root, 'download')
  const unpacking = join(o.root, `${o.info.version}.unpacking`)
  const target = join(o.root, String(o.info.version))
  try {
    const r = await o.download({
      baseUrl: o.info.url.slice(0, slash),
      folder: downloads,
      files: [{ name, size: o.info.size }],
      onProgress: p => o.onProgress(p.bytesDone, p.bytesTotal),
      signal: o.signal,
      freeBytes: async () => Number.MAX_SAFE_INTEGER,
    })
    if (r.kind === 'canceled') return { kind: 'canceled' }
    if (r.kind === 'error') return r
    if (r.kind === 'no-space') return { kind: 'error', message: 'There is not enough free space for the speech tool.' }
    if ((await sha256Of(join(downloads, name))) !== o.info.sha256) {
      return { kind: 'error', message: 'The speech tool did not download correctly. Try again.' }
    }
    await rm(unpacking, { recursive: true, force: true })
    await unzip(join(downloads, name), unpacking)
    await rm(target, { recursive: true, force: true })
    await rename(unpacking, target)
    const pack = await installedPack(o.root)
    return pack ? { kind: 'done', pack } : { kind: 'error', message: 'The speech tool is damaged. Try again.' }
  } catch (e) {
    return { kind: 'error', message: `The speech tool could not be set up: ${(e as Error).message}` }
  } finally {
    await rm(downloads, { recursive: true, force: true })
    await rm(unpacking, { recursive: true, force: true })
  }
}
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- tests/main/speechPack.test.ts` then `npm run typecheck`
Expected: PASS; typecheck clean. (The "needs" test: 250e6 × 4 = 1,000 MB.)

- [ ] **Step 6: Commit**

```bash
git add src/main/audio/speechPack.ts resources/audio/speech-pack.json package.json tests/main/speechPack.test.ts
git commit -m "feat(audio): download, check and unpack the speech pack"
```

---

### Task 4: Building the speech pack

**Files:**
- Create: `scripts/build-speech-pack.ts`
- Modify: `package.json` (`scripts`), `scripts/check-audio.ts`

**Interfaces:**
- Consumes: `unzip` (Task 2), `SPEECH_PACK_VERSION` (Task 3), `data/audio/find-words.py` (Task 1).
- Produces: `npm run build-speech-pack` → `release/speech/bible-display-speech-1.zip` and `release/speech/speech-pack.json` (`{version, url, size, sha256}`), and prints them. It does **not** touch `resources/audio/speech-pack.json`.

- [ ] **Step 1: Add the npm script** to `package.json` `scripts`, after `own-verse-times`:

```json
    "build-speech-pack": "esbuild scripts/build-speech-pack.ts --bundle --platform=node --format=cjs --outfile=out/build-speech-pack.cjs && node out/build-speech-pack.cjs",
```

- [ ] **Step 2: Write** `scripts/build-speech-pack.ts`:

```ts
// Builds the speech pack the app downloads for "Find verse times": embedded Python 3.11, faster-whisper and the
// packages it needs at run time (no onnxruntime: voice detection is not used), the base.en model, find-words.py and
// pack.json. Writes release/speech/bible-display-speech-<n>.zip and release/speech/speech-pack.json.
// Usage: npm run build-speech-pack   (needs the Python environment in data/source/audio/.venv and the internet)
// Then upload the zip to the GitHub release speech-pack-<n> and copy speech-pack.json to resources/audio/.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SPEECH_PACK_VERSION } from '../src/main/audio/speechPack'
import { unzip } from '../src/main/audio/unzip'

const PY = resolve('data', 'source', 'audio', '.venv', 'Scripts', 'python.exe')
const PYTHON_ZIP = 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip'
const MODEL = 'Systran/faster-whisper-base.en'
/** Installed in the venv but not needed by find-words.py. */
const LEAVE_OUT = new Set(['onnxruntime', 'flatbuffers', 'protobuf'])
const OUT = resolve('release', 'speech')
const PACK = join(OUT, `pack-${SPEECH_PACK_VERSION}`)
const ZIP_NAME = `bible-display-speech-${SPEECH_PACK_VERSION}.zip`
const URL = `https://github.com/ucrdba/BibleDisplay/releases/download/speech-pack-${SPEECH_PACK_VERSION}/${ZIP_NAME}`

function run(cmd: string, args: string[], capture = false): string {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' })
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.error?.message})`)
  return r.stdout ?? ''
}

function removePycache(dir: string): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue
    const p = join(dir, e.name)
    if (e.name === '__pycache__') rmSync(p, { recursive: true, force: true })
    else removePycache(p)
  }
}

async function main(): Promise<void> {
  if (!existsSync(PY)) throw new Error(`No Python environment at ${PY}; see README "Rebuilding the audio timing table".`)
  rmSync(PACK, { recursive: true, force: true })
  mkdirSync(PACK, { recursive: true })

  console.log('Embedded Python…')
  const res = await fetch(PYTHON_ZIP)
  if (!res.ok) throw new Error(`${PYTHON_ZIP}: ${res.status}`)
  const pyZip = join(OUT, 'python-embed.zip')
  writeFileSync(pyZip, Buffer.from(await res.arrayBuffer()))
  await unzip(pyZip, PACK)
  rmSync(pyZip)
  // The embedded Python's search path: its own library, the pack folder, and the packages.
  writeFileSync(join(PACK, 'python311._pth'), 'python311.zip\r\n.\r\nLib\\site-packages\r\n')

  console.log('Packages…')
  const pins = run(PY, ['-m', 'pip', 'freeze'], true)
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => /^[A-Za-z0-9_.-]+==/.test(l) && !LEAVE_OUT.has(l.split('==')[0].toLowerCase()))
  run(PY, ['-m', 'pip', 'install', '--target', join(PACK, 'Lib', 'site-packages'), '--no-deps', '--only-binary=:all:',
    '--python-version', '3.11', '--platform', 'win_amd64', '--no-compile', ...pins])
  rmSync(join(PACK, 'Lib', 'site-packages', 'bin'), { recursive: true, force: true })
  removePycache(PACK)

  console.log('Model…')
  const snapshot = run(PY, ['-I', '-c', `from huggingface_hub import snapshot_download; print(snapshot_download('${MODEL}'))`], true).trim()
  cpSync(snapshot, join(PACK, 'model'), { recursive: true, dereference: true })

  cpSync(resolve('data', 'audio', 'find-words.py'), join(PACK, 'find-words.py'))
  writeFileSync(join(PACK, 'pack.json'), JSON.stringify({ version: SPEECH_PACK_VERSION, command: ['python.exe', '-I', 'find-words.py'] }))
  writeFileSync(
    join(PACK, 'NOTICE.txt'),
    [
      'Bible Display speech pack ' + SPEECH_PACK_VERSION,
      '',
      'Python 3.11.9 (embeddable package): Python Software Foundation License, see LICENSE.txt.',
      `Model: ${MODEL} (MIT), converted from OpenAI Whisper base.en (MIT).`,
      'Packages (each licence is in its .dist-info folder under Lib\\site-packages):',
      ...pins.map(p => '  ' + p),
      '',
    ].join('\r\n'),
  )

  console.log('Checking it runs…')
  const work = mkdtempSync(join(tmpdir(), 'speech-check-'))
  try {
    run(join(PACK, 'python.exe'), ['-I', join(PACK, 'find-words.py'), resolve('e2e', 'fixtures', 'John 03.mp3'), join(work, 'w.json')])
    const w = JSON.parse(readFileSync(join(work, 'w.json'), 'utf8')) as { duration: number; pauses: unknown[] }
    if (!(w.duration > 30) || !Array.isArray(w.pauses)) throw new Error('find-words.py wrote something unexpected')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  console.log('Zip…')
  const zipBase = join(OUT, ZIP_NAME.replace(/\.zip$/, ''))
  rmSync(zipBase + '.zip', { force: true })
  run(PY, ['-I', '-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])', zipBase, PACK])
  const zip = zipBase + '.zip'
  const size = statSync(zip).size
  const sha256 = createHash('sha256').update(readFileSync(zip)).digest('hex')
  const info = { version: SPEECH_PACK_VERSION, url: URL, size, sha256 }
  writeFileSync(join(OUT, 'speech-pack.json'), JSON.stringify(info, null, 2) + '\n')
  console.log(`\n${zip}\n${(size / 1e6).toFixed(0)} MB, SHA-256 ${sha256}`)
  console.log(`Upload it to the GitHub release speech-pack-${SPEECH_PACK_VERSION}, then copy ${join(OUT, 'speech-pack.json')} to resources/audio/.`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
```

- [ ] **Step 3: Warn in `check-audio` when no pack is set up** — in `scripts/check-audio.ts`, before the final success `console.log`, add:

```ts
import { loadSpeechPackInfo } from '../src/main/audio/speechPack'
```

(at the top, with the other imports) and

```ts
if (!loadSpeechPackInfo(join('resources', 'audio'))) {
  console.warn('Note: no speech pack is set up (resources/audio/speech-pack.json is empty), so "Find verse times" will not be offered.')
}
```

(use whatever `join` import the file already has; add `import { join } from 'node:path'` if it has none).

- [ ] **Step 4: Build it for real** (downloads Python, wheels and the model; a few minutes)

Run: `npm run build-speech-pack`
Expected: "Checking it runs…" passes, then the zip path, its size (expect roughly 150–350 MB) and SHA-256. `git status` shows no change under `resources/`. Report the size in your task report. Then run `npm run check-audio` (expect the note plus the usual success line) and `npm run typecheck`.

- [ ] **Step 5: Commit**

```bash
git add scripts/build-speech-pack.ts scripts/check-audio.ts package.json
git commit -m "feat(audio): a script that builds the speech pack"
```

---

### Task 5: Saving verse times, with the fallback file

**Files:**
- Create: `src/main/audio/verseTimesStore.ts`
- Modify: `src/main/audio/ownVerses.ts`, `src/main/audio/audioLibrary.ts`, `src/shared/audio.ts:192-199`, `tests/helpers/fakeControlApi.ts` (the `own` literal), every other test literal of `AudioState.own` that typecheck reports
- Test: `tests/main/verseTimesStore.test.ts`, `tests/main/ownVerses.test.ts`, `tests/main/audioLibrary.test.ts`

**Interfaces:**
- Consumes: `OWN_VERSE_FILE`, `parseOwnVerseTimes`, `entryFits`, `OwnVerseEntry`, `OwnVerseTimes` from `src/shared/verseStarts.ts`.
- Produces:

```ts
// src/main/audio/verseTimesStore.ts
export function fallbackVerseFile(userData: string, folder: string): string
export class VerseTimesStore {
  static open(folder: string, fallbackFile: string): Promise<VerseTimesStore>
  fits(name: string, size: number, fingerprint: string): boolean
  add(name: string, entry: OwnVerseEntry): void
  save(): Promise<void>
  get usedFallback(): boolean
}
// src/main/audio/ownVerses.ts
export async function readOwnVerses(folder: string, files: Map<string, string>, fallbackFile?: string): Promise<Map<string, OwnVerses>>
// src/main/audio/audioLibrary.ts
constructor(data: LibrivoxData, counts?: VerseCounts, fallbackFor?: (folder: string) => string)
// src/shared/audio.ts — AudioState.own gains: withTimes: number
```

- [ ] **Step 1: Write the failing tests** `tests/main/verseTimesStore.test.ts`:

```ts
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
```

Add to `tests/main/ownVerses.test.ts`:

```ts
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
```

Add to `tests/main/audioLibrary.test.ts`, in the test `gives own verse starts only while the recording is the one they were made for`, after the first `expect(lib.chapterAudio(...)).toMatchObject({ verseStarts: [0.5, 4, 8], ...})`:

```ts
    expect(lib.summary().own.withTimes).toBe(1)
```

and at its end:

```ts
    expect(lib.summary().own.withTimes).toBe(0)
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/main/verseTimesStore.test.ts tests/main/ownVerses.test.ts tests/main/audioLibrary.test.ts`
Expected: FAIL (missing module; `readOwnVerses` ignores the third argument; `withTimes` undefined).

- [ ] **Step 3: Implement** `src/main/audio/verseTimesStore.ts`:

```ts
// The verse-times file a run of "Find verse times" adds to: the one in the recordings folder, or, when that folder
// cannot be written to, one in the settings folder for that recordings folder.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { entryFits, OWN_VERSE_FILE, parseOwnVerseTimes, type OwnVerseEntry } from '../../shared/verseStarts'

/** The settings-folder file for a recordings folder that cannot be written to. */
export function fallbackVerseFile(userData: string, folder: string): string {
  const id = createHash('sha1').update(resolve(folder).toLowerCase()).digest('hex').slice(0, 16)
  return join(userData, 'verse-times', `${id}.json`)
}

async function readEntries(path: string): Promise<Record<string, OwnVerseEntry>> {
  try {
    return parseOwnVerseTimes(await readFile(path, 'utf8'))?.files ?? {}
  } catch {
    return {}
  }
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Writes through a .tmp file; a brief lock (antivirus, indexer, cloud sync) is waited out. */
async function writeEntries(path: string, files: Record<string, OwnVerseEntry>): Promise<void> {
  const tmp = `${path}.tmp`
  await writeFile(tmp, JSON.stringify({ version: 2, files }))
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(tmp, path)
      return
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
        await rm(tmp, { force: true })
        throw e
      }
      await wait(500)
    }
  }
}

export class VerseTimesStore {
  private readonly added: Record<string, OwnVerseEntry> = {}
  private fallback = false

  private constructor(
    private readonly folderFile: string,
    private readonly fallbackFile: string,
    private readonly known: Record<string, OwnVerseEntry>[],
  ) {}

  static async open(folder: string, fallbackFile: string): Promise<VerseTimesStore> {
    const folderFile = join(folder, OWN_VERSE_FILE)
    return new VerseTimesStore(folderFile, fallbackFile, [await readEntries(folderFile), await readEntries(fallbackFile)])
  }

  /** The recording already has verse times, in either file or from this run. */
  fits(name: string, size: number, fingerprint: string): boolean {
    return [this.added, ...this.known].some(files => entryFits(files[name], size, fingerprint))
  }

  add(name: string, entry: OwnVerseEntry): void {
    this.added[name] = entry
  }

  get usedFallback(): boolean {
    return this.fallback
  }

  /** Saves what this run added, keeping every entry already in the file it writes. */
  async save(): Promise<void> {
    if (!this.fallback) {
      try {
        await writeEntries(this.folderFile, { ...(await readEntries(this.folderFile)), ...this.added })
        return
      } catch {
        this.fallback = true
      }
    }
    await mkdir(dirname(this.fallbackFile), { recursive: true })
    await writeEntries(this.fallbackFile, { ...(await readEntries(this.fallbackFile)), ...this.added })
  }
}
```

Rewrite `src/main/audio/ownVerses.ts` below the `OwnVerses` interface so it reads both files (and the misplaced doc comment sits on `readOwnVerses` again):

```ts
const prints = new Map<string, string>()

/** The recording's fingerprint, read once and remembered while the file keeps its size and modified time. */
async function knownPrint(path: string, size: number, modified: number): Promise<string> {
  const key = `${path}|${size}|${modified}`
  let p = prints.get(key)
  if (p === undefined) {
    p = await fingerprint(path)
    prints.set(key, p)
  }
  return p
}

async function entriesIn(path: string | undefined): Promise<Record<string, OwnVerseEntry>> {
  if (!path) return {}
  try {
    return parseOwnVerseTimes(await readFile(path, 'utf8'))?.files ?? {}
  } catch {
    return {}
  }
}

/**
 * The verse starts by chapter key, for the recordings they were made for (same size and fingerprint, so a copy of the
 * recording on another computer fits too), from the folder's verse-times file and then the settings-folder file kept
 * for a folder that cannot be written to. `files`: chapter key → file name, from the folder's scan. Chapters with no
 * fitting entry play as before, from their start.
 */
export async function readOwnVerses(folder: string, files: Map<string, string>, fallbackFile?: string): Promise<Map<string, OwnVerses>> {
  const out = new Map<string, OwnVerses>()
  const sources = [await entriesIn(join(folder, OWN_VERSE_FILE)), await entriesIn(fallbackFile)]
  for (const [key, name] of files) {
    const candidates = sources.map(s => s[name]).filter((e): e is OwnVerseEntry => e !== undefined)
    if (candidates.length === 0) continue
    try {
      const path = join(folder, name)
      const s = await stat(path)
      if (!candidates.some(e => e.size === s.size)) continue
      const print = await knownPrint(path, s.size, s.mtimeMs)
      const fit = candidates.find(e => entryFits(e, s.size, print))
      if (fit) out.set(key, { starts: fit.verses, size: s.size })
    } catch {
      // Gone since the folder was scanned.
    }
  }
  return out
}
```

(Import `type OwnVerseEntry` from `../../shared/verseStarts` with the others.)

In `src/main/audio/audioLibrary.ts`:
- constructor: `constructor(private readonly data: LibrivoxData, private readonly counts: VerseCounts = {}, private readonly fallbackFor?: (folder: string) => string) {}` and extend its doc comment: `fallbackFor: the settings-folder verse-times file for a recordings folder.`;
- in `rescan`: `const ownVerses = ownFolder ? await readOwnVerses(ownFolder, own.files, this.fallbackFor?.(ownFolder)) : new Map<string, OwnVerses>()`;
- in `summary().own` add `withTimes: this.ownVerses.size,` after `count`.

In `src/shared/audio.ts`, `AudioState.own` becomes:

```ts
  /** withTimes: recordings with verse starts. */
  own: { count: number; withTimes: number; summary: string; unmatched: string[]; duplicates: string[] }
```

Add `withTimes: 0` to the `own` literal of `FAKE_AUDIO_STATE` in `tests/helpers/fakeControlApi.ts` and to any other `own:` literal `npm run typecheck` reports.

- [ ] **Step 4: Run the tests**

Run: `npm test -- tests/main` then `npm run typecheck`
Expected: PASS; clean.

- [ ] **Step 5: Commit**

```bash
git add src/main/audio/verseTimesStore.ts src/main/audio/ownVerses.ts src/main/audio/audioLibrary.ts src/shared/audio.ts tests/helpers/fakeControlApi.ts tests/main/verseTimesStore.test.ts tests/main/ownVerses.test.ts tests/main/audioLibrary.test.ts
git commit -m "feat(audio): verse times saved beside the recordings, or in the settings folder when that fails"
```

(Add by name any other test file you had to touch for the `withTimes` literal.)

---

### Task 6: The verse finder

**Files:**
- Create: `src/main/audio/runChild.ts`, `src/main/audio/verseFinder.ts`
- Test: `tests/main/verseFinder.test.ts`, `tests/main/runChild.test.ts`

**Interfaces:**
- Consumes: `VerseTimesStore` (Task 5), `InstalledPack` (Task 3), `alignVerses` + `placeAtPauses` (Task 1), `fingerprint` (`src/main/audio/fingerprint.ts`), `scanRecordings` (`src/shared/audio.ts`).
- Produces:

```ts
// src/main/audio/runChild.ts
export interface RunResult { ok: boolean; message: string }
export interface RunOptions { cwd: string; timeoutMs: number; signal: AbortSignal }
export function runChild(cmd: string, args: string[], o: RunOptions): Promise<RunResult>
// src/main/audio/verseFinder.ts
export const CHAPTER_LIMIT_MS = 30 * 60 * 1000
export interface FinderProgress { done: number; total: number; chapter: string; secondsLeft: number | null; paused: boolean }
export interface FinderOutcome { kind: 'finished' | 'stopped'; found: number; failed: string[]; fallback: boolean }
export interface FinderDeps {
  folder: string
  fallbackFile: string
  pack: InstalledPack
  workDir: string
  verseTexts(chapterKey: string): string[]
  run(cmd: string, args: string[], o: RunOptions): Promise<RunResult>
  onChapter(): Promise<void>
  onProgress(p: FinderProgress): void
  now?(): number
}
export class VerseFinder { constructor(d: FinderDeps); run(): Promise<FinderOutcome>; pause(): void; resume(): void; stop(): void }
```

- [ ] **Step 1: Write the failing finder tests** `tests/main/verseFinder.test.ts`:

```ts
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fingerprintSync } from '../../src/main/audio/fingerprint'
import type { RunOptions, RunResult } from '../../src/main/audio/runChild'
import { VerseFinder, type FinderDeps, type FinderProgress } from '../../src/main/audio/verseFinder'
import { OWN_VERSE_FILE } from '../../src/shared/verseStarts'

const dir = () => mkdtempSync(join(tmpdir(), 'finder-'))
const VERSES = ['In the beginning God created.', 'And God said, Let there be light.']

/** A recordings folder with these files (each a few distinct bytes). */
function recordings(...names: string[]): string {
  const f = dir()
  names.forEach((n, i) => writeFileSync(join(f, n), `audio ${i} ${n}`))
  return f
}

/** A find-words stand-in: writes words for both verses, or fails for names in `failing`. */
function fakeRun(failing: string[] = [], hold?: Promise<void>) {
  return vi.fn(async (_cmd: string, args: string[], o: RunOptions): Promise<RunResult> => {
    const [rec, out] = args.slice(-2)
    if (hold) await Promise.race([hold, new Promise(r => o.signal.addEventListener('abort', r))])
    if (o.signal.aborted) return { ok: false, message: 'stopped' }
    if (failing.some(n => rec.endsWith(n))) return { ok: false, message: 'exit 1' }
    writeFileSync(out, JSON.stringify({
      duration: 10,
      words: [{ word: 'In', start: 1, end: 1.2 }, { word: 'the', start: 1.2, end: 1.3 }, { word: 'And', start: 5, end: 5.2 }, { word: 'God', start: 5.2, end: 5.3 }],
      pauses: [[4.2, 4.9]],
    }))
    return { ok: true, message: '' }
  })
}

function deps(folder: string, patch: Partial<FinderDeps> = {}): FinderDeps & { progress: FinderProgress[] } {
  const progress: FinderProgress[] = []
  return {
    folder,
    fallbackFile: join(dir(), 'fb.json'),
    pack: { dir: 'C:\\pack', command: ['python.exe', '-I', 'find-words.py'] },
    workDir: dir(),
    verseTexts: () => VERSES,
    run: fakeRun(),
    onChapter: vi.fn(async () => {}),
    onProgress: p => progress.push(p),
    progress,
    ...patch,
  }
}

const saved = (folder: string) => JSON.parse(readFileSync(join(folder, OWN_VERSE_FILE), 'utf8')).files

describe('VerseFinder', () => {
  it('finds the verse starts of each recording without times, saving and re-reading after each', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'notes.txt')
    const d = deps(f)
    const out = await new VerseFinder(d).run()
    expect(out).toEqual({ kind: 'finished', found: 2, failed: [], fallback: false })
    expect(saved(f)['Genesis 01.mp3']).toEqual({ size: 22, fingerprint: fingerprintSync(join(f, 'Genesis 01.mp3')), verses: [1, 4.85] })
    expect(Object.keys(saved(f))).toEqual(['Genesis 01.mp3', 'Genesis 02.mp3'])
    expect(d.onChapter).toHaveBeenCalledTimes(2)
    expect(d.run.mock.calls[0][0]).toBe(join('C:\\pack', 'python.exe'))
    expect(d.run.mock.calls[0][1].slice(0, 2)).toEqual(['-I', 'find-words.py'])
    expect(d.run.mock.calls[0][2]).toMatchObject({ cwd: 'C:\\pack', timeoutMs: 30 * 60 * 1000 })
    expect(d.progress.map(p => [p.done, p.total, p.chapter])).toEqual([[0, 2, 'Genesis 01'], [1, 2, 'Genesis 02']])
  })

  it('skips recordings that already have verse times', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    writeFileSync(join(f, OWN_VERSE_FILE), JSON.stringify({ version: 2, files: {
      'Genesis 01.mp3': { size: 22, fingerprint: fingerprintSync(join(f, 'Genesis 01.mp3')), verses: [0, 3] },
    } }))
    const d = deps(f)
    expect(await new VerseFinder(d).run()).toMatchObject({ found: 1 })
    expect(d.run).toHaveBeenCalledTimes(1)
    expect(saved(f)['Genesis 01.mp3'].verses).toEqual([0, 3])
  })

  it('lists a recording it could not read and goes on', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    const out = await new VerseFinder(deps(f, { run: fakeRun(['Genesis 01.mp3']) })).run()
    expect(out).toEqual({ kind: 'finished', found: 1, failed: ['Genesis 01.mp3'], fallback: false })
  })

  it('stops: the chapter under way is not saved', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3')
    let release!: () => void
    const d = deps(f, { run: fakeRun([], new Promise<void>(r => (release = r))) })
    const finder = new VerseFinder(d)
    const running = finder.run()
    await vi.waitFor(() => expect(d.run).toHaveBeenCalledTimes(1))
    finder.stop()
    expect(await running).toEqual({ kind: 'stopped', found: 0, failed: [], fallback: false })
    release()
  })

  it('pauses and resumes, starting the paused chapter again', async () => {
    const f = recordings('Genesis 01.mp3')
    let release!: () => void
    const hold = new Promise<void>(r => (release = r))
    const d = deps(f, { run: fakeRun([], hold) })
    const finder = new VerseFinder(d)
    const running = finder.run()
    await vi.waitFor(() => expect(d.run).toHaveBeenCalledTimes(1))
    finder.pause()
    await vi.waitFor(() => expect(d.progress.at(-1)?.paused).toBe(true))
    release()
    finder.resume()
    expect(await running).toMatchObject({ kind: 'finished', found: 1 })
    expect(d.run).toHaveBeenCalledTimes(2)
  })

  it('estimates the time left from the time and bytes so far, once three chapters are done', async () => {
    const f = recordings('Genesis 01.mp3', 'Genesis 02.mp3', 'Genesis 03.mp3', 'Genesis 04.mp3', 'Genesis 05.mp3')
    let t = 0
    const run = fakeRun()
    const d = deps(f, { now: () => t, run: vi.fn(async (c: string, a: string[], o: RunOptions) => { t += 10_000; return run(c, a, o) }) })
    await new VerseFinder(d).run()
    expect(d.progress.map(p => p.secondsLeft)).toEqual([null, null, null, 20, 10])
  })

  it('saves to the fallback file when the folder cannot be written to', async () => {
    const f = recordings('Genesis 01.mp3')
    const d = deps(f)
    writeFileSync(join(f, OWN_VERSE_FILE), 'x')
    const { chmodSync } = await import('node:fs')
    chmodSync(join(f, OWN_VERSE_FILE), 0o444)
    const out = await new VerseFinder(d).run()
    chmodSync(join(f, OWN_VERSE_FILE), 0o666)
    expect(out).toMatchObject({ found: 1, fallback: true })
    expect(Object.keys(JSON.parse(readFileSync(d.fallbackFile, 'utf8')).files)).toEqual(['Genesis 01.mp3'])
  })
})
```

Notes for these values: the words put verse 1 at 1 s and verse 2 at 5 s (its first two words, "And God", are heard); the pause ending at 4.9 moves verse 2 to 4.85; verse 1 has no pause in reach. All five fake recordings are 22 bytes, so after three chapters 30 s for 66 bytes gives 20 s for the two left, then 10 s.

- [ ] **Step 2: Write the failing runChild test** `tests/main/runChild.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { runChild } from '../../src/main/audio/runChild'

// The tests run under Electron with ELECTRON_RUN_AS_NODE=1, which the child inherits, so this runs as Node.
const node = process.execPath
const opts = (patch = {}) => ({ cwd: process.cwd(), timeoutMs: 10_000, signal: new AbortController().signal, ...patch })

describe('runChild', () => {
  it('is ok when the program exits with 0, and gives its last error output otherwise', async () => {
    expect(await runChild(node, ['-e', 'process.exit(0)'], opts())).toEqual({ ok: true, message: '' })
    const r = await runChild(node, ['-e', 'console.error("bad file"); process.exit(3)'], opts())
    expect(r.ok).toBe(false)
    expect(r.message).toContain('bad file')
  })

  it('stops a program that runs too long, or when asked', async () => {
    expect(await runChild(node, ['-e', 'setTimeout(() => {}, 60000)'], opts({ timeoutMs: 300 }))).toEqual({ ok: false, message: 'It took too long.' })
    const ac = new AbortController()
    const r = runChild(node, ['-e', 'setTimeout(() => {}, 60000)'], opts({ signal: ac.signal }))
    setTimeout(() => ac.abort(), 200)
    expect(await r).toEqual({ ok: false, message: 'Stopped.' })
  })
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npm test -- tests/main/verseFinder.test.ts tests/main/runChild.test.ts`
Expected: FAIL, modules missing.

- [ ] **Step 4: Implement** `src/main/audio/runChild.ts`:

```ts
// Runs one program to the end, at below-normal priority so the app stays responsive, with a time limit.
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'

export interface RunResult {
  ok: boolean
  /** Why it failed: the end of its error output, or that it was stopped or took too long. */
  message: string
}

export interface RunOptions {
  cwd: string
  timeoutMs: number
  signal: AbortSignal
}

export function runChild(cmd: string, args: string[], o: RunOptions): Promise<RunResult> {
  return new Promise(resolve => {
    if (o.signal.aborted) return resolve({ ok: false, message: 'Stopped.' })
    const child = spawn(cmd, args, { cwd: o.cwd, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    let ended: RunResult | null = null
    child.stderr?.on('data', d => (err = (err + String(d)).slice(-2000)))
    if (child.pid !== undefined) {
      try {
        setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      } catch {
        // It may have ended already.
      }
    }
    const kill = (why: string) => {
      ended ??= { ok: false, message: why }
      child.kill()
    }
    const timer = setTimeout(() => kill('It took too long.'), o.timeoutMs)
    const onAbort = () => kill('Stopped.')
    o.signal.addEventListener('abort', onAbort)
    const done = (r: RunResult) => {
      clearTimeout(timer)
      o.signal.removeEventListener('abort', onAbort)
      resolve(ended ?? r)
    }
    child.on('error', e => done({ ok: false, message: e.message }))
    child.on('close', code => done(code === 0 ? { ok: true, message: '' } : { ok: false, message: err.trim() || `It ended with code ${code}.` }))
  })
}
```

Implement `src/main/audio/verseFinder.ts`:

```ts
// "Find verse times": runs the speech pack on each recording that has no verse times yet, one at a time, and saves
// the verse starts it finds. No Electron here; the service gives it what it needs.
import { readdir, readFile, rm, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { alignVerses, placeAtPauses } from '../../../data/lib/audio/alignVerses'
import type { Transcript } from '../../../data/lib/audio/findChapters'
import { scanRecordings } from '../../shared/audio'
import { fingerprint } from './fingerprint'
import type { RunOptions, RunResult } from './runChild'
import type { InstalledPack } from './speechPack'
import { VerseTimesStore } from './verseTimesStore'

export const CHAPTER_LIMIT_MS = 30 * 60 * 1000
/** The time left is shown once this many chapters are done. */
const ESTIMATE_AFTER = 3

export interface FinderProgress {
  /** Chapters done (found or failed) of `total`; `chapter` is the recording being read, without ".mp3". */
  done: number
  total: number
  chapter: string
  secondsLeft: number | null
  paused: boolean
}

export interface FinderOutcome {
  kind: 'finished' | 'stopped'
  found: number
  failed: string[]
  /** The verse times went to the settings folder, because the recordings folder could not be written to. */
  fallback: boolean
}

export interface FinderDeps {
  folder: string
  fallbackFile: string
  pack: InstalledPack
  /** Where find-words writes its output; the finder empties nothing else. */
  workDir: string
  verseTexts(chapterKey: string): string[]
  run(cmd: string, args: string[], o: RunOptions): Promise<RunResult>
  /** A chapter was saved: read the verse times again, so it offers Play from verse at once. */
  onChapter(): Promise<void>
  onProgress(p: FinderProgress): void
  now?(): number
}

interface Todo {
  key: string
  name: string
  size: number
}

export class VerseFinder {
  private current: AbortController | null = null
  private paused = false
  private stopped = false
  private wake: (() => void) | null = null

  constructor(private readonly d: FinderDeps) {}

  pause(): void {
    this.paused = true
    this.current?.abort()
  }

  resume(): void {
    this.paused = false
    this.wake?.()
  }

  stop(): void {
    this.stopped = true
    this.current?.abort()
    this.wake?.()
  }

  async run(): Promise<FinderOutcome> {
    const now = this.d.now ?? Date.now
    const store = await VerseTimesStore.open(this.d.folder, this.d.fallbackFile)
    const names = (await readdir(this.d.folder, { withFileTypes: true })).filter(e => e.isFile()).map(e => e.name)
    const todo: Todo[] = []
    for (const [key, name] of scanRecordings(names).files) {
      const path = join(this.d.folder, name)
      const { size } = await stat(path)
      if (!store.fits(name, size, await fingerprint(path))) todo.push({ key, name, size })
    }
    const [cmd, ...rest] = this.d.pack.command
    const program = isAbsolute(cmd) ? cmd : join(this.d.pack.dir, cmd)
    const words = join(this.d.workDir, 'words.json')
    const failed: string[] = []
    let found = 0
    let spentMs = 0
    let bytesDone = 0
    const bytesTotal = todo.reduce((n, t) => n + t.size, 0)

    for (let i = 0; i < todo.length && !this.stopped; ) {
      const t = todo[i]
      const secondsLeft = i >= ESTIMATE_AFTER && bytesDone > 0 ? Math.round(((spentMs / bytesDone) * (bytesTotal - bytesDone)) / 1000) : null
      const progress = { done: i, total: todo.length, chapter: t.name.replace(/\.mp3$/i, ''), secondsLeft }
      if (this.paused) {
        this.d.onProgress({ ...progress, paused: true })
        await new Promise<void>(r => (this.wake = r))
        this.wake = null
        continue
      }
      this.d.onProgress({ ...progress, paused: false })
      const ac = new AbortController()
      this.current = ac
      const started = now()
      await rm(words, { force: true })
      const r = await this.d.run(program, [...rest, join(this.d.folder, t.name), words], { cwd: this.d.pack.dir, timeoutMs: CHAPTER_LIMIT_MS, signal: ac.signal })
      this.current = null
      if (ac.signal.aborted) continue // paused (the chapter starts again) or stopped (the loop ends)
      try {
        if (!r.ok) throw new Error(r.message)
        const transcript = JSON.parse(await readFile(words, 'utf8')) as Transcript
        const aligned = alignVerses(transcript.words, this.d.verseTexts(t.key), 0, transcript.duration)
        const path = join(this.d.folder, t.name)
        store.add(t.name, { size: t.size, fingerprint: await fingerprint(path), verses: placeAtPauses(aligned.starts, transcript.pauses ?? []) })
        await store.save()
        found++
        await this.d.onChapter()
      } catch (e) {
        console.error(`Could not find the verse times of ${t.name}:`, (e as Error).message)
        failed.push(t.name)
      }
      spentMs += now() - started
      bytesDone += t.size
      i++
    }
    await rm(words, { force: true })
    return { kind: this.stopped ? 'stopped' : 'finished', found, failed, fallback: store.usedFallback }
  }
}
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- tests/main/verseFinder.test.ts tests/main/runChild.test.ts` then `npm run typecheck`
Expected: PASS; clean. If `checkVerseList` rejects the two-verse result for the "Genesis" chapters, that does not matter here (the finder saves what `alignVerses` gives; the library checks verse counts when reading).

- [ ] **Step 6: Commit**

```bash
git add src/main/audio/runChild.ts src/main/audio/verseFinder.ts tests/main/verseFinder.test.ts tests/main/runChild.test.ts
git commit -m "feat(audio): the verse finder works through the recordings with pause, stop and the time left"
```

---

### Task 7: The service, IPC and main-process wiring

**Files:**
- Modify: `src/shared/audio.ts`, `src/main/audio/audioService.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/audioService.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 3, 5 and 6.
- Produces:

```ts
// src/shared/audio.ts
export type FinderState =
  | { kind: 'idle' }
  | { kind: 'downloading'; bytesDone: number; bytesTotal: number }
  | { kind: 'running'; done: number; total: number; chapter: string; secondsLeft: number | null; paused: boolean }
  | { kind: 'finished' | 'stopped'; found: number; failed: string[]; fallback: boolean }
  | { kind: 'error'; message: string }
// AudioState gains: finder: FinderState; speechAvailable: boolean
// src/main/audio/audioService.ts
export interface Finder { run(): Promise<FinderOutcome>; pause(): void; resume(): void; stop(): void }
export interface SpeechDeps {
  available: boolean
  installed(): Promise<InstalledPack | null>
  install(onProgress: (bytesDone: number, bytesTotal: number) => void, signal: AbortSignal): Promise<InstallResult>
  finder(o: { folder: string; pack: InstalledPack; onProgress(p: FinderProgress): void; onChapter(): Promise<void> }): Finder
  keepAwake(on: boolean): void
}
// AudioServiceDeps gains: speech?: SpeechDeps; onFinder?(f: FinderState): void
// AudioService gains: startFinder(): void; pauseFinder(paused: boolean): void; stopFinder(): Promise<void>; running includes the finder
// IPC: startVerseFinder 'audio:finder-start', pauseVerseFinder 'audio:finder-pause', stopVerseFinder 'audio:finder-stop', evtFinderProgress 'event:finder-progress'
// ControlApi: startVerseFinder(): Promise<void>; pauseVerseFinder(paused: boolean): Promise<void>; stopVerseFinder(): Promise<void>; onFinderProgress(cb: (f: FinderState) => void): Unsubscribe
```

- [ ] **Step 1: Write the failing tests** — append to `tests/main/audioService.test.ts` (read the file's `setup` helper first; the new tests build their own service so they can pass `speech`):

```ts
describe('AudioService: finding verse times', () => {
  function withSpeech(o: { installed?: InstalledPack | null; install?: SpeechDeps['install']; outcome?: FinderOutcome } = {}) {
    let saved: AudioPrefs = { ...DEFAULT_AUDIO_PREFS, ownFolder: mkdtempSync(join(tmpdir(), 'own-')) }
    const finders: { pause: ReturnType<typeof vi.fn>; resume: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; finish(): void; report(p: FinderProgress): void }[] = []
    const awake: boolean[] = []
    const states: FinderState[] = []
    const pack = { dir: 'C:\\pack', command: ['python.exe'] }
    const speech: SpeechDeps = {
      available: true,
      installed: vi.fn(async () => (o.installed === undefined ? pack : o.installed)),
      install: o.install ?? vi.fn(async () => ({ kind: 'done' as const, pack })),
      finder: vi.fn(f => {
        let finish!: () => void
        const done = new Promise<void>(r => (finish = r))
        const handle = { pause: vi.fn(), resume: vi.fn(), stop: vi.fn(() => finish()), finish, report: f.onProgress }
        finders.push(handle)
        return { ...handle, run: async () => (await done, o.outcome ?? { kind: 'finished' as const, found: 2, failed: [], fallback: false }) }
      }),
      keepAwake: on => awake.push(on),
    }
    const service = new AudioService({
      store: { getAudioPrefs: () => saved, setAudioPrefs: p => (saved = p) },
      library: new AudioLibrary({ list: LIST, timings: null }),
      list: LIST,
      defaultLibrivoxFolder: mkdtempSync(join(tmpdir(), 'lv-')),
      download: endless,
      onState: () => {},
      onProgress: () => {},
      speech,
      onFinder: f => states.push(f),
    })
    return { service, speech, finders, awake, states, setPrefs: (p: Partial<AudioPrefs>) => service.setPrefs(p) }
  }

  it('says whether finding verse times is offered', () => {
    expect(withSpeech().service.state()).toMatchObject({ speechAvailable: true, finder: { kind: 'idle' } })
  })

  it('runs the finder with the installed pack, keeping Windows awake, and ends with its outcome', async () => {
    const t = withSpeech()
    t.service.startFinder()
    await vi.waitFor(() => expect(t.finders).toHaveLength(1))
    expect(t.awake).toEqual([true])
    t.finders[0].report({ done: 1, total: 2, chapter: 'Genesis 02', secondsLeft: null, paused: false })
    expect(t.service.state().finder).toEqual({ kind: 'running', done: 1, total: 2, chapter: 'Genesis 02', secondsLeft: null, paused: false })
    t.finders[0].finish()
    await vi.waitFor(() => expect(t.service.state().finder).toEqual({ kind: 'finished', found: 2, failed: [], fallback: false }))
    expect(t.awake).toEqual([true, false])
    expect(t.service.running).toBe(false)
  })

  it('downloads the pack first when there is none, and reports the download', async () => {
    const install = vi.fn(async (onProgress: (d: number, t: number) => void) => {
      onProgress(5, 10)
      return { kind: 'error' as const, message: 'The speech tool did not download correctly. Try again.' }
    })
    const t = withSpeech({ installed: null, install })
    t.service.startFinder()
    await vi.waitFor(() => expect(t.service.state().finder).toEqual({ kind: 'error', message: 'The speech tool did not download correctly. Try again.' }))
    expect(t.states).toContainEqual({ kind: 'downloading', bytesDone: 5, bytesTotal: 10 })
    expect(t.speech.finder).not.toHaveBeenCalled()
  })

  it('pauses and resumes, letting Windows sleep while paused', async () => {
    const t = withSpeech()
    t.service.startFinder()
    await vi.waitFor(() => expect(t.finders).toHaveLength(1))
    t.finders[0].report({ done: 0, total: 2, chapter: 'Genesis 01', secondsLeft: null, paused: false })
    t.service.pauseFinder(true)
    expect(t.finders[0].pause).toHaveBeenCalled()
    expect(t.service.state().finder).toMatchObject({ kind: 'running', paused: true })
    t.service.pauseFinder(false)
    expect(t.finders[0].resume).toHaveBeenCalled()
    expect(t.awake).toEqual([true, false, true])
  })

  it('stops when asked, when the recordings folder changes, and before quitting', async () => {
    const t = withSpeech({ outcome: { kind: 'stopped', found: 0, failed: [], fallback: false } })
    t.service.startFinder()
    await vi.waitFor(() => expect(t.finders).toHaveLength(1))
    await t.service.stopFinder()
    expect(t.finders[0].stop).toHaveBeenCalled()
    expect(t.service.state().finder).toMatchObject({ kind: 'stopped' })
    t.service.startFinder()
    await vi.waitFor(() => expect(t.finders).toHaveLength(2))
    await t.setPrefs({ ownFolder: null })
    expect(t.finders[1].stop).toHaveBeenCalled()
  })
})
```

Add the imports the block needs at the top of the file: `FinderState` from `../../src/shared/audio`; `type FinderOutcome, type FinderProgress` from `../../src/main/audio/verseFinder`; `type InstalledPack` from `../../src/main/audio/speechPack`; `type SpeechDeps` from `../../src/main/audio/audioService`. If `AudioLibrary` needs a different first argument in this file's existing tests, copy how the file's own `setup` builds it.

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/main/audioService.test.ts`
Expected: FAIL (`startFinder` missing, `speechAvailable` missing).

- [ ] **Step 3: Shared types** — in `src/shared/audio.ts`, after `DownloadState`:

```ts
/** "Find verse times" for the teacher's own recordings. */
export type FinderState =
  | { kind: 'idle' }
  | { kind: 'downloading'; bytesDone: number; bytesTotal: number }
  | { kind: 'running'; done: number; total: number; chapter: string; secondsLeft: number | null; paused: boolean }
  | { kind: 'finished' | 'stopped'; found: number; failed: string[]; fallback: boolean }
  | { kind: 'error'; message: string }
```

and in `AudioState` add, after `download`:

```ts
  finder: FinderState
  /** This copy can find verse times (a speech pack is set up or already downloaded). */
  speechAvailable: boolean
```

- [ ] **Step 4: The service** — in `src/main/audio/audioService.ts`:

Imports: add `type FinderState` to the `../../shared/audio` import; add

```ts
import type { InstallResult, InstalledPack } from './speechPack'
import type { FinderOutcome, FinderProgress } from './verseFinder'
```

After `AudioServiceDeps`'s existing fields add:

```ts
  /** Finding verse times; without it the feature is not offered. */
  speech?: SpeechDeps
  /** The finder moved on (each chapter, or the download about twice a second). */
  onFinder?(finder: FinderState): void
```

and above `AudioServiceDeps`:

```ts
export interface Finder {
  run(): Promise<FinderOutcome>
  pause(): void
  resume(): void
  stop(): void
}

export interface SpeechDeps {
  /** A pack is set up for download, or one is already installed. */
  available: boolean
  installed(): Promise<InstalledPack | null>
  install(onProgress: (bytesDone: number, bytesTotal: number) => void, signal: AbortSignal): Promise<InstallResult>
  finder(o: { folder: string; pack: InstalledPack; onProgress(p: FinderProgress): void; onChapter(): Promise<void> }): Finder
  /** Keeps Windows from sleeping while a run is going. */
  keepAwake(on: boolean): void
}
```

Class fields, after `private job`:

```ts
  private finder: FinderState = { kind: 'idle' }
  private finderJob: Promise<void> | null = null
  private finderRun: Finder | null = null
  private finderAbort: AbortController | null = null
```

Replace `get running()` with:

```ts
  get running(): boolean {
    return this.job !== null || this.finderJob !== null
  }
```

`state()` returns, in addition: `finder: this.finder, speechAvailable: this.d.speech?.available ?? false`.

In `setPrefs`, after the `librivox` cancel line: `if (after.own !== before.own) await this.stopFinder()`.

Add these methods after `cancelDownload`:

```ts
  private finderMoved(f: FinderState): void {
    this.finder = f
    this.d.onFinder?.(f)
  }

  /** Finds verse times for the recordings that have none, downloading the speech pack first if needed. */
  startFinder(): void {
    const speech = this.d.speech
    const folder = this.prefs().ownFolder
    if (this.finderJob || !speech || !folder) return
    const abort = new AbortController()
    this.finderAbort = abort
    // The job never rejects, so stopping it (e.g. when the app quits) always finishes.
    this.finderJob = (async () => {
      try {
        let pack = await speech.installed()
        if (!pack) {
          this.finderMoved({ kind: 'downloading', bytesDone: 0, bytesTotal: 0 })
          const r = await speech.install((bytesDone, bytesTotal) => this.finderMoved({ kind: 'downloading', bytesDone, bytesTotal }), abort.signal)
          if (r.kind !== 'done') {
            this.finder = r.kind === 'canceled' ? { kind: 'idle' } : { kind: 'error', message: r.message }
            return
          }
          pack = r.pack
        }
        if (abort.signal.aborted) {
          this.finder = { kind: 'idle' }
          return
        }
        speech.keepAwake(true)
        this.finderRun = speech.finder({
          folder,
          pack,
          onProgress: p => this.finderMoved({ kind: 'running', ...p }),
          onChapter: async () => {
            await this.rescan()
            this.changed()
          },
        })
        this.finder = await this.finderRun.run()
      } catch (e) {
        this.finder = { kind: 'error', message: (e as Error).message }
      } finally {
        speech.keepAwake(false)
        this.finderRun = null
        this.finderAbort = null
        this.finderJob = null
      }
      try {
        await this.rescan()
        this.changed()
      } catch (e) {
        console.error('The audio state could not be sent:', e)
      }
    })()
  }

  pauseFinder(paused: boolean): void {
    const run = this.finderRun
    if (!run || this.finder.kind !== 'running') return
    if (paused) run.pause()
    else run.resume()
    this.d.speech?.keepAwake(!paused)
    this.finderMoved({ ...this.finder, paused })
  }

  async stopFinder(): Promise<void> {
    const job = this.finderJob
    if (!job) return
    this.finderAbort?.abort()
    this.finderRun?.stop()
    await job
  }
```

Note `keepAwake(false)` in `finally` also runs when the run ended while paused; that is harmless.

- [ ] **Step 5: IPC, preload, API, fake** —
  - `src/shared/ipc.ts`, after `setVerseFix`: `startVerseFinder: 'audio:finder-start',`, `pauseVerseFinder: 'audio:finder-pause',`, `stopVerseFinder: 'audio:finder-stop',`; after `evtAudioState`: `evtFinderProgress: 'event:finder-progress',`.
  - `src/shared/api.ts`: import `FinderState`; after `setVerseFix` add
    ```ts
      /** Finds verse times for the own recordings that have none (downloading the speech tool first if needed). */
      startVerseFinder(): Promise<void>
      pauseVerseFinder(paused: boolean): Promise<void>
      stopVerseFinder(): Promise<void>
    ```
    and after `onDownloadProgress`: `onFinderProgress(cb: (finder: FinderState) => void): Unsubscribe`.
  - `src/preload/index.ts`: `startVerseFinder: () => ipcRenderer.invoke(IPC.startVerseFinder),`, `pauseVerseFinder: paused => ipcRenderer.invoke(IPC.pauseVerseFinder, paused),`, `stopVerseFinder: () => ipcRenderer.invoke(IPC.stopVerseFinder),`, `onFinderProgress: cb => subscribe(IPC.evtFinderProgress, cb),`.
  - `src/main/ipc.ts`, after the `cancelLibrivoxDownload` handler:
    ```ts
      ipcMain.handle(IPC.startVerseFinder, () => ctx.audio.startFinder())
      ipcMain.handle(IPC.pauseVerseFinder, (_e, paused: unknown) => ctx.audio.pauseFinder(paused === true))
      ipcMain.handle(IPC.stopVerseFinder, () => ctx.audio.stopFinder())
    ```
  - `tests/helpers/fakeControlApi.ts`: in `FAKE_AUDIO_STATE` add `finder: { kind: 'idle' }, speechAvailable: false,`; in the fake API add `startVerseFinder: vi.fn(async () => {}),`, `pauseVerseFinder: vi.fn(async () => {}),`, `stopVerseFinder: vi.fn(async () => {}),` and `onFinderProgress: vi.fn(() => nothing),`. Fix any other `AudioState` literal typecheck reports by adding the same two fields.

- [ ] **Step 6: Main-process wiring** — in `src/main/index.ts`:
  - imports: `powerSaveBlocker` from `electron` (add to the existing electron import); `mkdtempSync` from `node:fs` (add to the existing import or a new one); `tmpdir` from `node:os`; `installedPack, installPack, loadSpeechPackInfo` from `./audio/speechPack`; `VerseFinder` from `./audio/verseFinder`; `runChild` from `./audio/runChild`; `fallbackVerseFile` from `./audio/verseTimesStore`; `parseChapterKey` from `../shared/audio`.
  - before `const audio = new AudioService({`:
    ```ts
        const userData = app.getPath('userData')
        const speechRoot = join(userData, 'speech')
        const speechInfo = loadSpeechPackInfo(audioDir())
        let awakeId: number | null = null
        const verseTexts = (key: string): string[] => {
          const c = parseChapterKey(key)
          if (!c) return []
          return bible.getVerses({ bookId: c.bookId, startChapter: c.chapter, startVerse: 1, endChapter: c.chapter, endVerse: 999 }).map(v => v.text)
        }
        // The startup callback is not async, so this only looks for the pack's marker; installedPack() checks it properly later.
        const speechInstalled = existsSync(join(speechRoot, String(SPEECH_PACK_VERSION), 'pack.json'))
    ```
    (import `existsSync` from `node:fs` and `SPEECH_PACK_VERSION` from `./audio/speechPack` too).
  - `new AudioLibrary(librivox, bible.verseCounts())` becomes `new AudioLibrary(librivox, bible.verseCounts(), folder => fallbackVerseFile(userData, folder))`.
  - add to the `AudioService` deps:
    ```ts
          onFinder: f => control?.webContents.send(IPC.evtFinderProgress, f),
          speech: {
            available: speechInfo !== null || speechInstalled,
            installed: () => installedPack(speechRoot),
            install: (onProgress, signal) =>
              speechInfo
                ? installPack({ root: speechRoot, info: speechInfo, onProgress, signal, download: o => downloadFiles({ ...o, fetchImpl: (url, init) => net.fetch(url, init) }) })
                : Promise.resolve({ kind: 'error' as const, message: 'The speech tool is not available in this copy of Bible Display.' }),
            finder: o =>
              new VerseFinder({
                ...o,
                fallbackFile: fallbackVerseFile(userData, o.folder),
                workDir: mkdtempSync(join(tmpdir(), 'bible-display-words-')),
                verseTexts,
                run: runChild,
              }),
            keepAwake: on => {
              if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-app-suspension')
              if (!on && awakeId !== null) {
                powerSaveBlocker.stop(awakeId)
                awakeId = null
              }
            },
          },
    ```
  - in `before-quit`, `void Promise.all([exports.cancel(), audio.cancelDownload()])` becomes `void Promise.all([exports.cancel(), audio.cancelDownload(), audio.stopFinder()])`, and the comment above it gains "and finding verse times".

- [ ] **Step 7: Run everything**

Run: `npm test` then `npm run typecheck`
Expected: all pass; clean.

- [ ] **Step 8: Commit**

```bash
git add src/shared/audio.ts src/main/audio/audioService.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/main/ipc.ts src/main/index.ts tests/helpers/fakeControlApi.ts tests/main/audioService.test.ts
git commit -m "feat(audio): the audio service runs Find verse times, with pause, stop and the download"
```

(Add by name any other test file you touched for `AudioState` literals.)

---

### Task 8: The audio settings

**Files:**
- Create: `src/renderer/src/control/VerseTimesFinder.tsx`
- Modify: `src/renderer/src/control/AudioSettings.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/VerseTimesFinder.test.tsx`, `tests/renderer/AudioSettings.test.tsx`

**Interfaces:**
- Consumes: `AudioState` with `finder`, `speechAvailable`, `own.withTimes` (Tasks 5, 7); `ControlApi.startVerseFinder/pauseVerseFinder/stopVerseFinder/onFinderProgress` (Task 7).
- Produces: `VerseTimesFinder({ state, onStart, onPause, onStop })`; `AudioSettings` gains props `onFindVerseTimes(): void`, `onPauseFinder(paused: boolean): void`, `onStopFinder(): void`; `formatTimeLeft(seconds: number): string` exported from `VerseTimesFinder.tsx`.

- [ ] **Step 1: Write the failing tests** `tests/renderer/VerseTimesFinder.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatTimeLeft, VerseTimesFinder } from '../../src/renderer/src/control/VerseTimesFinder'
import type { AudioState, FinderState } from '../../src/shared/audio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'

let root: Root | null = null
let host: HTMLElement
const base: AudioState = {
  ...FAKE_AUDIO_STATE,
  prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'D:\\Scourby' },
  own: { ...FAKE_AUDIO_STATE.own, count: 1163, withTimes: 0 },
  speechAvailable: true,
}
const state = (patch: Partial<AudioState> = {}, finder: FinderState = { kind: 'idle' }): AudioState => ({ ...base, ...patch, finder })

function render(s: AudioState) {
  const h = { onStart: vi.fn(), onPause: vi.fn(), onStop: vi.fn() }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<VerseTimesFinder state={s} {...h} />))
  return h
}
const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)
const click = (text: string) => act(() => button(text)!.click())
const text = () => host.textContent ?? ''

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('VerseTimesFinder', () => {
  it('shows nothing without a folder of recordings', () => {
    render(state({ prefs: { ...base.prefs, ownFolder: null } }))
    expect(text()).toBe('')
    render(state({ own: { ...base.own, count: 0 } }))
    expect(text()).toBe('')
  })

  it('explains first, then starts', () => {
    const h = render(state())
    click('Find verse times…')
    expect(text()).toContain('several hours for a whole Bible')
    expect(text()).toContain('about 250 MB, once')
    click('Cancel')
    expect(button('Find verse times…')).toBeDefined()
    click('Find verse times…')
    click('Start')
    expect(h.onStart).toHaveBeenCalled()
  })

  it('offers to carry on, or says all recordings are done', () => {
    const h = render(state({ own: { ...base.own, withTimes: 312 } }))
    click('Carry on finding verse times (851 chapters left)')
    expect(h.onStart).toHaveBeenCalled()
    render(state({ own: { ...base.own, withTimes: 1163 } }))
    expect(button('Find verse times for new recordings')!.disabled).toBe(true)
    expect(text()).toContain('All your recordings have verse times.')
  })

  it('shows the download and the run, with pause, resume and stop', () => {
    let h = render(state({}, { kind: 'downloading', bytesDone: 120e6, bytesTotal: 250e6 }))
    expect(text()).toContain('Downloading the speech tool: 120 of 250 MB')
    click('Cancel')
    expect(h.onStop).toHaveBeenCalled()
    h = render(state({}, { kind: 'running', done: 311, total: 1163, chapter: 'John 03', secondsLeft: 3 * 3600 + 600, paused: false }))
    expect(text()).toContain('Finding verse times: chapter 312 of 1,163 (John 03) — about 3 hours left')
    click('Pause')
    expect(h.onPause).toHaveBeenCalledWith(true)
    click('Stop')
    expect(h.onStop).toHaveBeenCalled()
    h = render(state({}, { kind: 'running', done: 1, total: 1163, chapter: 'Genesis 02', secondsLeft: null, paused: true }))
    expect(text()).toContain('Paused: chapter 2 of 1,163 (Genesis 02) — working out the time left…')
    click('Resume')
    expect(h.onPause).toHaveBeenCalledWith(false)
  })

  it('says how the run ended', () => {
    render(state({ own: { ...base.own, withTimes: 1160 } }, { kind: 'finished', found: 1160, failed: ['a.mp3', 'b.mp3', 'c.mp3'], fallback: true }))
    expect(text()).toContain('Verse times found for 1,160 chapters.')
    expect(text()).toContain('3 recordings could not be read:')
    expect(text()).toContain('b.mp3')
    expect(text()).toContain('They play from the start of the chapter.')
    expect(text()).toContain("Your recordings folder can't be written to, so the verse times are kept on this computer only.")
    render(state({}, { kind: 'error', message: 'The speech tool did not download correctly. Try again.' }))
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('The speech tool did not download correctly. Try again.')
  })

  it('says when this copy cannot find verse times', () => {
    render(state({ speechAvailable: false }))
    expect(text()).toBe('Finding verse times is not set up in this copy of Bible Display.')
  })
})

describe('formatTimeLeft', () => {
  it('rounds to hours, or minutes under an hour and a half', () => {
    expect(formatTimeLeft(3 * 3600 + 600)).toBe('about 3 hours left')
    expect(formatTimeLeft(5400)).toBe('about 2 hours left')
    expect(formatTimeLeft(4000)).toBe('about 67 minutes left')
    expect(formatTimeLeft(20)).toBe('about 1 minute left')
  })
})
```

In `tests/renderer/AudioSettings.test.tsx`, change `handlers` to:

```ts
const handlers = () => ({
  onPrefs: vi.fn(), onChooseFolder: vi.fn(), onDownload: vi.fn(), onCancel: vi.fn(), onClose: vi.fn(),
  onFindVerseTimes: vi.fn(), onPauseFinder: vi.fn(), onStopFinder: vi.fn(),
})
```

and add a test:

```ts
  it('offers to find verse times for own recordings', () => {
    const h = render({ ...FAKE_AUDIO_STATE, prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'D:\\Scourby' }, own: { ...FAKE_AUDIO_STATE.own, count: 3, withTimes: 1 }, speechAvailable: true })
    act(() => button('Carry on finding verse times (2 chapters left)').click())
    expect(h.onFindVerseTimes).toHaveBeenCalled()
  })
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/renderer/VerseTimesFinder.test.tsx tests/renderer/AudioSettings.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement** `src/renderer/src/control/VerseTimesFinder.tsx`:

```tsx
import { useState } from 'react'
import type { AudioState } from '../../../shared/audio'

interface Props {
  state: AudioState
  onStart(): void
  onPause(paused: boolean): void
  onStop(): void
}

const count = (n: number) => n.toLocaleString('en-US')
const mb = (n: number) => Math.round(n / 1e6).toLocaleString('en-US')

export function formatTimeLeft(seconds: number): string {
  const minutes = seconds / 60
  if (minutes >= 90) return `about ${Math.round(minutes / 60)} hours left`
  const m = Math.max(1, Math.round(minutes))
  return `about ${m} ${m === 1 ? 'minute' : 'minutes'} left`
}

/** "Find verse times" in the My recordings part of the audio settings. */
export function VerseTimesFinder({ state, onStart, onPause, onStop }: Props) {
  const [asking, setAsking] = useState(false)
  const { prefs, own, finder } = state
  if (!prefs.ownFolder || own.count === 0) return null
  if (!state.speechAvailable) return <p className="muted">Finding verse times is not set up in this copy of Bible Display.</p>

  if (finder.kind === 'downloading') {
    return (
      <div className="audio-settings__download">
        <progress max={finder.bytesTotal || 1} value={finder.bytesDone} />
        <span>
          Downloading the speech tool: {mb(finder.bytesDone)} of {mb(finder.bytesTotal)} MB
        </span>
        <button type="button" className="btn" onClick={onStop}>
          Cancel
        </button>
      </div>
    )
  }

  if (finder.kind === 'running') {
    const where = `chapter ${count(finder.done + 1)} of ${count(finder.total)} (${finder.chapter})`
    const left = finder.secondsLeft === null ? 'working out the time left…' : formatTimeLeft(finder.secondsLeft)
    return (
      <div className="audio-settings__download">
        <progress max={finder.total || 1} value={finder.done} />
        <span>
          {finder.paused ? 'Paused' : 'Finding verse times'}: {where} — {left}
        </span>
        <button type="button" className="btn" onClick={() => onPause(!finder.paused)}>
          {finder.paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="btn" onClick={onStop}>
          Stop
        </button>
      </div>
    )
  }

  const left = own.count - own.withTimes
  const ended = finder.kind === 'finished' || finder.kind === 'stopped' ? finder : null
  return (
    <div className="audio-settings__finder">
      {finder.kind === 'finished' && <p>Verse times found for {count(finder.found)} chapters.</p>}
      {ended && ended.failed.length > 0 && (
        <>
          <p>
            {ended.failed.length} {ended.failed.length === 1 ? 'recording' : 'recordings'} could not be read:
          </p>
          <ul className="audio-settings__unmatched">
            {ended.failed.map(n => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p>They play from the start of the chapter.</p>
        </>
      )}
      {ended?.fallback && <p className="muted">Your recordings folder can&apos;t be written to, so the verse times are kept on this computer only.</p>}
      {finder.kind === 'error' && (
        <p className="error-text" role="alert">
          {finder.message}
        </p>
      )}
      {asking ? (
        <div className="audio-settings__ask">
          <p>
            Bible Display listens to each recording and notes where every verse starts, so you can play from any verse. It
            takes several hours for a whole Bible (overnight on most laptops). You can keep using Bible Display, pause while
            you teach, stop, and carry on later. The first time, it downloads the speech tool (about 250 MB, once).
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setAsking(false)
              onStart()
            }}
          >
            Start
          </button>
          <button type="button" className="btn" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </div>
      ) : left === 0 ? (
        <>
          <button type="button" className="btn" disabled>
            Find verse times for new recordings
          </button>
          <p className="muted">All your recordings have verse times.</p>
        </>
      ) : own.withTimes > 0 ? (
        <button type="button" className="btn" onClick={onStart}>
          Carry on finding verse times ({count(left)} {left === 1 ? 'chapter' : 'chapters'} left)
        </button>
      ) : (
        <button type="button" className="btn" onClick={() => setAsking(true)}>
          Find verse times…
        </button>
      )}
    </div>
  )
}
```

In `src/renderer/src/control/AudioSettings.tsx`:
- import `{ VerseTimesFinder } from './VerseTimesFinder'`;
- add to `Props`: `onFindVerseTimes(): void`, `onPauseFinder(paused: boolean): void`, `onStopFinder(): void`, and to the destructured parameters;
- the folder **Choose…** button gets `disabled={state.finder.kind === 'running' || state.finder.kind === 'downloading'}`;
- after `{own.duplicates.length > 0 && …}` (still inside the My recordings section) add:
  ```tsx
            <VerseTimesFinder state={state} onStart={onFindVerseTimes} onPause={onPauseFinder} onStop={onStopFinder} />
  ```

In `src/renderer/src/control/ControlScreen.tsx`:
- next to the `onDownloadProgress` subscription add `api().onFinderProgress(finder => setAudioState(s => (s ? { ...s, finder } : s))),` (inside the same array/cleanup structure as its neighbour);
- on `<AudioSettings`, add
  ```tsx
              onFindVerseTimes={() => void api().startVerseFinder()}
              onPauseFinder={paused => void api().pauseVerseFinder(paused)}
              onStopFinder={() => void api().stopVerseFinder()}
  ```

In `src/renderer/src/control/control.css`, after the `.audio-settings__download progress` rule:

```css
.audio-settings__finder,
.audio-settings__ask {
  margin-top: 8px;
}

.audio-settings__ask .btn {
  margin-right: 8px;
}
```

- [ ] **Step 4: Run the tests**

Run: `npm test -- tests/renderer` then `npm run typecheck`
Expected: PASS; clean.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/control/VerseTimesFinder.tsx src/renderer/src/control/AudioSettings.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/VerseTimesFinder.test.tsx tests/renderer/AudioSettings.test.tsx
git commit -m "feat(audio): Find verse times in the audio settings"
```

---

### Task 9: Help, README and the end-to-end check

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx:549-598`, `README.md` (Listening, Development), `tests/renderer/HelpPanel.test.tsx`
- Create: `e2e/fixtures/fake-find-words.cjs`, `e2e/find-verse-times.spec.ts`

**Interfaces:**
- Consumes: everything above; the e2e uses the pack layout `<user-data>/speech/1/pack.json` with an absolute command.

- [ ] **Step 1: Update the Help test** — in `tests/renderer/HelpPanel.test.tsx`, in the test `has its own topic for starting the audio on a verse…`, replace the list of strings with:

```ts
      '<h3>Starting the audio on a verse</h3>',
      'When a verse starts in the wrong place',
      'Use the automatic time',
      'Find verse times…',
      'Caution — this takes a long time.',
      'overnight on most laptops',
      'about 250 MB',
      'Carry on finding verse times',
      'Bible Display verse times.json',
      'Sharing with other teachers',
      'not its date',
      'npm run own-verse-times',
```

Run: `npm test -- tests/renderer/HelpPanel.test.tsx` — expected FAIL.

- [ ] **Step 2: Rewrite the Help part** — in `HelpPanel.tsx`, replace everything from `<h4>Verse times for your own recordings</h4>` up to (not including) `<h3>Saving and printing</h3>` with:

```tsx
        <h4>Verse times for your own recordings</h4>
        <p className="help-caution">
          <strong>Caution — this takes a long time.</strong> Bible Display listens to every recording, one after another. A
          whole Bible takes several hours: about 5 hours on a fast desktop computer, and overnight on most laptops.
        </p>
        <ol>
          <li>
            Open the audio settings (the gear on the audio bar). Under <strong>My recordings</strong>, choose your folder of
            recordings if you have not already.
          </li>
          <li>
            Plug the computer in, and set Windows not to sleep while it is plugged in (Settings → System → Power → Screen and
            sleep). Bible Display also keeps Windows awake while it works.
          </li>
          <li>
            Click <strong>Find verse times…</strong>, read the note, and click <strong>Start</strong>. The first time, it
            downloads the speech tool (about 250 MB, once); this needs the internet.
          </li>
          <li>
            It shows which chapter it is on and, after a few chapters, about how long is left. You can keep using Bible
            Display; each chapter offers <strong>Play from verse</strong> as soon as it is done.
          </li>
          <li>
            Before you teach, click <strong>Pause</strong> (it makes the computer work hard), and <strong>Resume</strong>{' '}
            afterwards. <strong>Stop</strong>, or closing Bible Display, ends the run without losing what is done; next time
            the audio settings offer <strong>Carry on finding verse times</strong>.
          </li>
          <li>
            When it finishes, it says how many chapters have verse times, and lists any recording it could not read (those
            play from the start of the chapter).
          </li>
          <li>
            The verse times are saved in <code>Bible Display verse times.json</code> in your recordings folder; nothing else
            there is changed. If the folder can&apos;t be written to (a read-only drive, say), they are kept in Bible
            Display&apos;s settings on this computer instead, and it says so.
          </li>
          <li>
            When you copy the recordings to another computer, such as the church laptop, copy the whole folder,{' '}
            <code>Bible Display verse times.json</code> included; the verse times then work there too, with no waiting.
          </li>
          <li>
            <strong>Sharing with other teachers:</strong> the verse times work with any copy of the same recordings, however
            it was copied, downloaded or bought, because each recording is recognized by its contents, not its date. Give
            them <code>Bible Display verse times.json</code> to put in their recordings folder. A different reading of the
            Bible is not recognized; those chapters simply play from their start. Your corrections stay on your own computer
            and are not in the file.
          </li>
          <li>
            If you replace a recording with a different file, that chapter plays from its start again until you find verse
            times again (only the replaced recordings are done).
          </li>
          <li>
            For developers: <code>npm run own-verse-times -- &quot;your recordings folder&quot;</code> makes the same file
            with a larger speech model. It is a little more accurate and about three times slower.
          </li>
        </ol>

```

Run: `npm test -- tests/renderer/HelpPanel.test.tsx` — expected PASS.

- [ ] **Step 3: README** — in `README.md`:
  - replace the whole `- **Verse times for your own recordings**…` bullet (Listening section) with:

```markdown
- **Verse times for your own recordings** (e.g. Scourby): audio settings → My recordings → **Find verse times…**. The first time it downloads the speech pack (about 250 MB: embedded Python, faster-whisper and the `base.en` model) into `%APPDATA%\BibleDisplay\speech`, checks its SHA-256, and keeps it. It then reads each recording without verse times in the background, at low priority, with Pause, Stop and carry-on; **a whole Bible takes several hours (about 5 on a fast desktop, overnight on most laptops)**. Verse starts are found from the words heard and moved to the pauses between verses. They are saved in `Bible Display verse times.json` beside the recordings (or, if that folder can't be written to, in `%APPDATA%\BibleDisplay\verse-times`). Recordings are matched by size and a fingerprint of their first and last 64 KB (`src/main/audio/fingerprint.ts`), not their date, so the file can be given to any teacher with the same recordings. Developers can make the same file with the larger `small.en` model: `npm run own-verse-times -- "<recordings folder>"` (about 15–16 hours for a whole Bible).
```

  - in the Development section, after the `npm run dist` line's code block, add:

```markdown
### Publishing the speech pack

`npm run build-speech-pack` builds `release/speech/bible-display-speech-1.zip` (embedded Python 3.11, faster-whisper without onnxruntime, the `base.en` model, `data/audio/find-words.py`) and checks that it runs. Upload the zip to the GitHub release `speech-pack-1`, then copy `release/speech/speech-pack.json` to `resources/audio/` and commit it; the app downloads from the address in that file and checks its SHA-256. Until then "Find verse times" is not offered (`npm run check-audio` notes this).
```

- [ ] **Step 4: The fake speech program** `e2e/fixtures/fake-find-words.cjs`:

```js
// Stands in for find-words.py in the e2e test: no words heard, so verse starts are shared out by verse length.
// Usage: node fake-find-words.cjs <recording> <output.json>; waits FAKE_FIND_WORDS_MS first (default 0).
const { writeFileSync } = require('node:fs')
const [, , , out] = process.argv
setTimeout(() => writeFileSync(out, JSON.stringify({ duration: 40, words: [], pauses: [] })), Number(process.env.FAKE_FIND_WORDS_MS ?? 0))
```

- [ ] **Step 5: Write the e2e test** `e2e/find-verse-times.spec.ts`:

```ts
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { OWN_VERSE_FILE } from '../src/shared/verseStarts'
import { stubDialogs } from './support/standIns'

/*
 * Find verse times, driving the real app built by `npm run e2e`, with a fresh user-data folder holding a fake speech
 * pack (a Node script that hears no words), and a recordings folder with two silent chapters.
 */

const ROOT = resolve(__dirname, '..')

let app: ElectronApplication
let page: Page
let work: string
let own: string

async function launch(): Promise<void> {
  app = await _electron.launch({
    args: ['.', `--user-data-dir=${join(work, 'user-data')}`],
    cwd: ROOT,
    env: { ...process.env, FAKE_FIND_WORDS_MS: '2500' },
  })
  page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await expect(page.getByRole('button', { name: 'Genesis', exact: true })).toBeVisible()
}

const audioBar = () => page.getByRole('group', { name: 'Audio' })
const recordings = () => page.getByRole('region', { name: 'My recordings' })
const openSettings = () => audioBar().getByRole('button', { name: /^(Set up audio…|Audio settings)$/ }).click()

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  work = mkdtempSync(join(tmpdir(), 'bible-display-e2e-'))
  own = join(work, 'recordings')
  mkdirSync(own)
  for (const n of ['John 03.mp3', 'John 04.mp3']) copyFileSync(join(ROOT, 'e2e', 'fixtures', 'John 03.mp3'), join(own, n))
  const pack = join(work, 'user-data', 'speech', '1')
  mkdirSync(pack, { recursive: true })
  writeFileSync(join(pack, 'pack.json'), JSON.stringify({ version: 1, command: [process.execPath, join(ROOT, 'e2e', 'fixtures', 'fake-find-words.cjs')] }))
  await launch()
  await stubDialogs(app, { open: own })
  await openSettings()
  await recordings().getByRole('button', { name: 'Choose…' }).click()
})

test.afterAll(async () => {
  await app?.close()
  rmSync(work, { recursive: true, force: true })
})

test('finds verse times for each recording, and the chapters then play from a verse', async () => {
  await recordings().getByRole('button', { name: 'Find verse times…' }).click()
  await expect(recordings()).toContainText('several hours for a whole Bible')
  await recordings().getByRole('button', { name: 'Start' }).click()
  await expect(recordings()).toContainText('chapter 1 of 2 (John 03)')
  await expect(recordings()).toContainText('Verse times found for 2 chapters.', { timeout: 20_000 })
  expect(Object.keys(JSON.parse(readFileSync(join(own, OWN_VERSE_FILE), 'utf8')).files).sort()).toEqual(['John 03.mp3', 'John 04.mp3'])
  await expect(recordings().getByRole('button', { name: 'Find verse times for new recordings' })).toBeDisabled()
  await page.getByRole('button', { name: 'Close audio settings' }).click()

  await page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('jn 3')
  await page.keyboard.press('Enter')
  await expect(audioBar().getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(audioBar()).toContainText('/ 0:40')
  await page.locator('[data-verse-key="43.3.3"]').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Play from verse 3' })).toBeVisible()
  await page.keyboard.press('Escape')
})

test('stopping keeps what is done, and the settings offer to carry on, also after a restart', async () => {
  rmSync(join(own, OWN_VERSE_FILE))
  await openSettings()
  await recordings().getByRole('button', { name: 'Find verse times…' }).click()
  await recordings().getByRole('button', { name: 'Start' }).click()
  await expect(recordings()).toContainText('chapter 2 of 2 (John 04)', { timeout: 20_000 })
  await recordings().getByRole('button', { name: 'Stop' }).click()
  await expect(recordings().getByRole('button', { name: 'Carry on finding verse times (1 chapter left)' })).toBeVisible()
  expect(existsSync(join(own, OWN_VERSE_FILE))).toBe(true)

  await app.close()
  await launch()
  await openSettings()
  await expect(recordings().getByRole('button', { name: 'Carry on finding verse times (1 chapter left)' })).toBeVisible()
  await page.getByRole('button', { name: 'Close audio settings' }).click()
})
```

- [ ] **Step 6: Run the checks**

Run: `npm test` then `npm run typecheck` then `npm run e2e -- e2e/find-verse-times.spec.ts e2e/verse-audio.spec.ts`
Expected: all unit tests pass; clean; e2e 4 passed. (If the e2e app does not see the recordings folder's chapters on reopening the settings, check that opening the audio settings asks for `getAudioState(true)`; do not add sleeps.)

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/HelpPanel.tsx tests/renderer/HelpPanel.test.tsx README.md e2e/fixtures/fake-find-words.cjs e2e/find-verse-times.spec.ts
git commit -m "docs(audio): Find verse times in Help and README; e2e check with a fake speech pack"
```

---

### Task 10: The real pack (controller, with the user)

Not for a subagent: it uses copies of Scourby recordings and ends in a publish step that needs the user's OK.

- [ ] **Step 1: Build** — `npm run build-speech-pack`; note the size and SHA-256.
- [ ] **Step 2: Real check on copies of three chapters** —

```bash
T=$(mktemp -d); for c in "Genesis 01" "Ruth 01" "John 03"; do cp "/c/Users/Bob/Documents/Audio Bible Scourby/$c.mp3" "$T/"; done
for c in "Genesis 01" "Ruth 01" "John 03"; do release/speech/pack-1/python.exe -I release/speech/pack-1/find-words.py "$(cygpath -w "$T/$c.mp3")" "$(cygpath -w "$T/$c.json")"; done
```

Then align each with `alignVerses` + `placeAtPauses` (a throwaway script in the job's tmp folder) and compare the verses heard with the measurement (base.en: about 93% heard); delete `$T`.
- [ ] **Step 3: Ask the user** before uploading: "Upload `bible-display-speech-1.zip` (N MB) to a new GitHub release `speech-pack-1` on ucrdba/BibleDisplay?" Only on yes: `gh release create speech-pack-1 release/speech/bible-display-speech-1.zip --title "Speech pack 1" --notes "Speech tool for Find verse times (Bible Display). Python 3.11, faster-whisper, base.en."`, then confirm it downloads: `curl -sIL <url> | grep -i content-length`.
- [ ] **Step 4:** Copy `release/speech/speech-pack.json` to `resources/audio/speech-pack.json`, run `npm run check-audio` (no note now), commit `resources/audio/speech-pack.json` ("chore(audio): point the app at speech pack 1").
- [ ] **Step 5:** Try it in the app (`npm run dev`) on a copy of a few recordings in a temporary folder, with a temporary user-data folder, so the real download, check and unpack run once end to end.
