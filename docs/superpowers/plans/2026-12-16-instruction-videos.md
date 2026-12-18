# Instruction Videos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make 16 narrated instruction videos of Bible Display automatically (the app drives itself on camera, with a visible
pointer) and play them offline from Help inside the app.

**Architecture:** A recording tool in `videos/tool/` launches the built app with Playwright's `_electron`, seeds a demo
settings folder, and runs one script per video (`videos/scripts/`). A hidden recorder window inside the running app captures
the study window and the display window with Electron's window capture (getUserMedia on `BrowserWindow.getMediaSourceId()`,
recorded with MediaRecorder). An assembly step drives ffmpeg to cut scenes, add the "On the monitor or projector" inset, lay the user's
recorded voice under each scene, and write finished MP4s, per-scene clips and captions. The app serves the bundled videos
over a private `app-video:` scheme and plays them in a player over the Help panel.

**Tech Stack:** Electron 44, electron-vite, React 19, TypeScript, Playwright `@playwright/test` (`_electron`), Vitest
(jsdom where noted), Node 24 built-ins (`node:sqlite`, `node:child_process`), ffmpeg/ffprobe (on the PATH, not bundled),
`@resvg/resvg-js` (already a devDependency) for the title card and label pictures, esbuild for the tool's command-line
entries (the repo's existing pattern for scripts).

**Spec:** `docs/superpowers/specs/2026-12-16-instruction-videos-design.md`

## Before starting

- The spec's order of work puts the lessons feature first: `feature/lessons` must be merged into `main` (the open Page
  Down question and Task 11 of the lessons plan settled) before this plan starts, so lesson videos show final behaviour.
- Work on a new branch from `main`: `git checkout main && git pull && git checkout -b feature/videos`.
- ffmpeg and ffprobe must be on the PATH (`ffmpeg -version`). On this machine they are installed through winget.
- The LibriVox recordings used by video 08 are in `data/source/audio/` (git-ignored); see Task 6.
- Never use the user's real settings folder: every run uses a fresh temporary `--user-data-dir`.

## Global Constraints

- Code style: no semicolons, single quotes, 2-space indent, lines up to about 130 columns. Keep each file's existing line
  endings (most files are CRLF).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Untracked `.idea/`, `commands.txt`, `videoGenerationCommands.txt`, `.videoGenerationCommands.txt.swp` and
  `docs/superpowers/plans/additional features.txt` stay untracked: never `git add -A` or `git add .`; add files by name.
- Commands: `npm test` (Vitest, all must pass), `npm run typecheck` (must be clean), `npm run e2e` (must still pass).
- Frame: 1920×1080, 30 fps. Captured windows: the study window's content is exactly 1920×1080; the display window's content
  is 1920×1080, as an ordinary window, never full screen.
- The second screen is called "the monitor or projector" in narration, labels and titles, never "the TV" (user, 2026-12-17).
- Words-per-minute estimate: 150 words a minute, minimum 2 s per scene.
- Silence trimming: leading and trailing silence longer than 0.5 s is cut down to 0.5 s.
- Audio files: `videos/audio/<NN>-<SS>.wav` or `.mp3` (two-digit video and scene numbers), one per scene.
- Title card: 2 seconds, the video's name and the Bible Display logo; no music.
- "On the monitor or projector" inset: the display recording scaled to a quarter of the frame width (480×270 including a 2 px white border),
  bottom right, 40 px from the edges, with a small "On the monitor or projector" label above it; fades in and out (0.4 s).
- Captions: WebVTT and SRT, separate files, never burned in; on by default in the in-app player.
- Encoding: H.264, tuned for sharp text (`-crf 20 -tune animation -preset slow`), AAC audio. Size warning when all
  finished videos together pass 400 MB.
- Outputs: `videos/out/<id>.mp4` with `<id>.vtt` and `<id>.srt` beside it; `videos/out/scenes/<NN>/<NN>-<SS>.mp4` with
  captions; `videos/out/catalog.json`. Git-ignored: `videos/audio/`, `videos/recordings/`, `videos/out/`.
- In-app scheme: `app-video:`, read-only, limited to the bundled videos folder, with range requests; it refuses anything
  else. The player never plays on the display window; app shortcuts do not act while it is open; Esc closes it.
- Without videos: the Help Videos section says exactly `Videos aren't included in this copy.` and no Watch how links show.
- Narration style: friendly, second person, short sentences, one idea per scene, button names exactly as on screen, no
  jargon. Each topic video opens with one line on what it shows and ends with where to find the topic in Help.
- Demo data only: the demo lesson, Recent entries and highlights are made up; never copy the user's user.db.

## File structure

```
src/shared/videos.ts               Help topic keys, catalog entry type, catalog validation, length formatting, URLs
src/main/serveFile.ts              serves a file with Range support (moved out of audioProtocol.ts)
src/main/videoFiles.ts             reads the bundled catalog; maps app-video: addresses to files
src/renderer/src/control/VideoPlayer.tsx   the player over the Help panel
videos/list.ts                     the 16 videos: number, slug, title, target length, Help topics
videos/README.md                   how to record the voice and make the videos
videos/voiceover.md                generated: what to record, scene by scene
videos/scripts/index.ts            id -> script
videos/scripts/NN-slug.ts          one script per video
videos/tool/model.ts               Scene, VideoScript, Director interface, recording log types
videos/tool/timing.ts              scene lengths and holds (pure)
videos/tool/captions.ts            caption cues, VTT, SRT (pure)
videos/tool/audio.ts               finding and trimming the user's audio files
videos/tool/ffmpeg.ts              running ffmpeg/ffprobe
videos/tool/voiceover.ts           renders voiceover.md (pure)
videos/tool/write-voiceover.ts     CLI: npm run videos:voiceover
videos/tool/checkVideos.ts         what a release is missing (pure)
videos/tool/layout.ts              monitor choice and frame crop (pure)
videos/tool/demo.ts                demo files and seeding through the app's API
videos/tool/app.ts                 launching and arranging the app for recording
videos/tool/capture.ts             the hidden recorder window
videos/tool/pointer.ts             the on-screen pointer overlay (self-contained DOM functions)
videos/tool/director.ts            Director implementation: actions, pointer, captures
videos/tool/record.ts              records one video (recordVideo)
videos/tool/cli-record.ts          CLI: npm run videos:record
videos/tool/assemble.ts            ffmpeg argument builders (pure)
videos/tool/titleCard.ts           title card and label pictures
videos/tool/build.ts               builds one video (buildVideo)
videos/tool/cli-build.ts           CLI: npm run videos:build
videos/tool/check.ts               CLI: npm run videos:check (records and builds a short test video)
scripts/check-videos.ts            release check (npm run dist)
e2e/support/standIns.ts            dialog and clipboard stand-ins shared by e2e and the recording tool
tests/videos/*.test.ts             tool tests
```

---

### Task 1: Video list, scene model, timing and captions

**Files:**
- Create: `src/shared/videos.ts`, `videos/list.ts`, `videos/tool/model.ts`, `videos/tool/timing.ts`, `videos/tool/captions.ts`
- Modify: `tsconfig.json` (include `videos`)
- Test: `tests/videos/list.test.ts`, `tests/videos/timing.test.ts`, `tests/videos/captions.test.ts`

**Interfaces:**
- Produces:
  - `src/shared/videos.ts`: `HELP_TOPICS`, `type HelpTopic`
  - `videos/list.ts`: `interface VideoInfo { number: number; slug: string; title: string; target: string; topics: HelpTopic[] }`,
    `VIDEOS: VideoInfo[]`, `pad2(n: number): string`, `videoId(v: VideoInfo): string`, `sceneId(v: VideoInfo, index: number): string`,
    `findVideo(arg: string): VideoInfo | undefined`
  - `videos/tool/model.ts`: `Target`, `Director`, `Scene`, `VideoScript`, `SceneLog`, `WindowLog`, `RecordingLog`
  - `videos/tool/timing.ts`: `WORDS_PER_MINUTE`, `MIN_SCENE_SECONDS`, `TAIL_SECONDS`, `wordCount`, `estimateSeconds`,
    `narrationSeconds`, `holdUntil`, `interface Cut`, `cutScene`
  - `videos/tool/captions.ts`: `interface Cue`, `LINE`, `splitCaption`, `wrap`, `sceneCues`, `timestamp`, `toVtt`, `toSrt`

- [ ] **Step 1: Add `videos` to the TypeScript project**

In `tsconfig.json`, change the `include` line to:

```json
  "include": ["src", "tests", "data/**/*.ts", "electron.vite.config.ts", "vitest.config.ts", "e2e", "playwright.config.ts", "videos", "scripts/*.ts"]
```

(`scripts/*.ts` covers `scripts/check-videos.ts` in Task 5; the existing `scripts/check-audio.ts` and `check-crossrefs.ts`
must still typecheck. If they do not, leave `scripts/*.ts` out here and add only `scripts/check-videos.ts` in Task 5.)

- [ ] **Step 2: Write the failing tests**

`tests/videos/list.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from '../../src/shared/videos'
import { findVideo, sceneId, VIDEOS, videoId } from '../../videos/list'

describe('the video list', () => {
  it('has the 16 videos of the spec, numbered 0 to 15 in order', () => {
    expect(VIDEOS.map(v => v.number)).toEqual([...Array(16).keys()])
    expect(VIDEOS.map(videoId)).toEqual([
      '00-overview', '01-first-start', '02-finding-verses', '03-searching', '04-browsing', '05-reading',
      '06-presenting', '07-maps', '08-audio', '09-cross-references', '10-highlights', '11-lessons-build',
      '12-lessons-ai', '13-lessons-teach', '14-saving', '15-settings',
    ])
  })

  it('links every video but the overview to Help topics that exist', () => {
    for (const v of VIDEOS.slice(1)) expect(v.topics.length).toBeGreaterThan(0)
    for (const v of VIDEOS) for (const t of v.topics) expect(HELP_TOPICS).toContain(t)
  })

  it('names scenes by video and scene number, counting scenes from 1', () => {
    expect(sceneId(VIDEOS[13], 0)).toBe('13-01')
    expect(sceneId(VIDEOS[2], 10)).toBe('02-11')
  })

  it('finds a video by number or by id', () => {
    expect(findVideo('13')?.slug).toBe('lessons-teach')
    expect(findVideo('7')?.slug).toBe('maps')
    expect(findVideo('13-lessons-teach')?.number).toBe(13)
    expect(findVideo('16')).toBeUndefined()
    expect(findVideo('lessons')).toBeUndefined()
  })
})
```

`tests/videos/timing.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { cutScene, estimateSeconds, holdUntil, narrationSeconds, wordCount } from '../../videos/tool/timing'

const words = (n: number) => Array(n).fill('word').join(' ')

describe('scene timing', () => {
  it('counts words, ignoring extra spaces', () => {
    expect(wordCount('  Click   Present, then press N. ')).toBe(5)
    expect(wordCount('')).toBe(0)
  })

  it('estimates 150 words a minute, at least 2 seconds, to a tenth of a second', () => {
    expect(estimateSeconds(words(150))).toBe(60)
    expect(estimateSeconds(words(25))).toBe(10)
    expect(estimateSeconds(words(3))).toBe(2)
    expect(estimateSeconds(words(26))).toBe(10.4)
  })

  it('uses the real audio length when there is one', () => {
    expect(narrationSeconds(words(25), 7.25)).toBe(7.25)
    expect(narrationSeconds(words(25), null)).toBe(10)
  })

  it('holds the screen until the narration ends, or a short tail after the actions when they run longer', () => {
    expect(holdUntil(10_000, 12_000, 5)).toEqual({ until: 15_000, overrun: false })
    expect(holdUntil(10_000, 16_000, 5)).toEqual({ until: 16_600, overrun: true })
  })

  it('cuts a scene from its recording, padding with the last frame when new audio is longer than what was recorded', () => {
    const scene = { id: '13-01', start: 11_000, actionsEnd: 12_000, end: 16_000, tv: false }
    expect(cutScene(scene, 10_000, 5)).toEqual({ from: 1, length: 5, recorded: 5, pad: 0, overrun: false })
    expect(cutScene(scene, 10_000, 3)).toEqual({ from: 1, length: 3, recorded: 3, pad: 0, overrun: false })
    expect(cutScene(scene, 10_000, 8)).toEqual({ from: 1, length: 8, recorded: 5, pad: 3, overrun: false })
    // Never cut into the actions: 1 s of actions plus the 0.6 s tail.
    expect(cutScene(scene, 10_000, 0.5)).toEqual({ from: 1, length: 1.6, recorded: 1.6, pad: 0, overrun: true })
  })
})
```

`tests/videos/captions.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { sceneCues, splitCaption, timestamp, toSrt, toVtt, wrap } from '../../videos/tool/captions'

describe('captions', () => {
  it('keeps short sentences whole and breaks long ones at words, at most two lines of 42 characters', () => {
    expect(splitCaption('Click Present. Press N for the next step!')).toEqual(['Click Present.', 'Press N for the next step!'])
    const long = 'The note strip above the text shows where you are in the lesson and the note you wrote for this step of it.'
    const parts = splitCaption(long)
    expect(parts.length).toBe(2)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(84)
    expect(parts.join(' ')).toBe(long)
  })

  it('wraps a caption into at most two lines', () => {
    expect(wrap('Short one.')).toBe('Short one.')
    const w = wrap('The note strip above the text shows where you are in the lesson.')
    expect(w.split('\n').length).toBe(2)
    for (const line of w.split('\n')) expect(line.length).toBeLessThanOrEqual(42)
  })

  it('shares a scene\'s time among its captions by length, ending exactly with the scene', () => {
    const cues = sceneCues('Click Present. Press N for the next step!', 2, 8)
    expect(cues.map(c => c.text)).toEqual(['Click Present.', 'Press N for the next step!'])
    expect(cues[0].start).toBe(2)
    expect(cues[0].end).toBeCloseTo(2 + (8 * 14) / 40, 3)
    expect(cues[1].start).toBe(cues[0].end)
    expect(cues[1].end).toBe(10)
  })

  it('writes timestamps with milliseconds', () => {
    expect(timestamp(3723.5, '.')).toBe('01:02:03.500')
    expect(timestamp(0.0004, ',')).toBe('00:00:00,000')
  })

  it('writes WebVTT and SRT', () => {
    const cues = [{ start: 0, end: 1.5, text: 'Click Present.' }, { start: 1.5, end: 3, text: 'Press N.' }]
    expect(toVtt(cues)).toBe('WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nClick Present.\n\n00:00:01.500 --> 00:00:03.000\nPress N.\n')
    expect(toSrt(cues)).toBe('1\n00:00:00,000 --> 00:00:01,500\nClick Present.\n\n2\n00:00:01,500 --> 00:00:03,000\nPress N.\n')
  })
})
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npx vitest run tests/videos` — Expected: FAIL (modules not found). (Use `npm test -- tests/videos` if `npx vitest`
fails to load better-sqlite3; the tool tests do not touch it.)

- [ ] **Step 4: Write `src/shared/videos.ts`**

```ts
/** The Help sections a video can be linked from ("Watch how"), by key. */
export const HELP_TOPICS = [
  'window', 'reading', 'typing', 'shortcuts', 'lessons', 'search', 'regex', 'browse', 'highlights', 'strongs',
  'crossrefs', 'maps', 'audio', 'saving', 'export', 'settings', 'style', 'presenting',
] as const

export type HelpTopic = (typeof HELP_TOPICS)[number]
```

- [ ] **Step 5: Write `videos/list.ts`**

```ts
import type { HelpTopic } from '../src/shared/videos'

/** One instruction video. `target` is the length to aim for, as said in the voice-over document. */
export interface VideoInfo {
  number: number
  slug: string
  title: string
  target: string
  topics: HelpTopic[]
}

export const VIDEOS: VideoInfo[] = [
  { number: 0, slug: 'overview', title: 'Overview', target: '4–5 min', topics: [] },
  { number: 1, slug: 'first-start', title: 'Installing and first start', target: '1½ min', topics: ['window'] },
  { number: 2, slug: 'finding-verses', title: 'Finding verses', target: '2 min', topics: ['typing'] },
  { number: 3, slug: 'searching', title: 'Searching words and phrases', target: '2 min', topics: ['search', 'regex'] },
  { number: 4, slug: 'browsing', title: 'Browsing books and chapters', target: '1½ min', topics: ['browse'] },
  { number: 5, slug: 'reading', title: 'Reading', target: '2 min', topics: ['reading', 'style', 'strongs'] },
  { number: 6, slug: 'presenting', title: 'Presenting on a monitor or projector', target: '2½ min', topics: ['presenting'] },
  { number: 7, slug: 'maps', title: 'Bible maps', target: '2 min', topics: ['maps'] },
  { number: 8, slug: 'audio', title: 'Chapter audio', target: '1½ min', topics: ['audio'] },
  { number: 9, slug: 'cross-references', title: 'Cross-references', target: '1½ min', topics: ['crossrefs'] },
  { number: 10, slug: 'highlights', title: 'Highlights', target: '1 min', topics: ['highlights'] },
  { number: 11, slug: 'lessons-build', title: 'Lessons 1: building a lesson', target: '2½ min', topics: ['lessons'] },
  { number: 12, slug: 'lessons-ai', title: 'Lessons 2: having a chatbot write one', target: '2 min', topics: ['lessons'] },
  { number: 13, slug: 'lessons-teach', title: 'Lessons 3: teaching from a lesson', target: '2 min', topics: ['lessons'] },
  { number: 14, slug: 'saving', title: 'Saving, printing and exporting', target: '1½ min', topics: ['saving', 'export'] },
  { number: 15, slug: 'settings', title: 'Settings and keyboard shortcuts', target: '1½ min', topics: ['settings', 'shortcuts'] },
]

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const videoId = (v: VideoInfo) => `${pad2(v.number)}-${v.slug}`
/** Scenes are counted from 1: the first scene of video 13 is 13-01. */
export const sceneId = (v: VideoInfo, index: number) => `${pad2(v.number)}-${pad2(index + 1)}`

/** A video by its number ("13", "7") or its id ("13-lessons-teach"). */
export function findVideo(arg: string): VideoInfo | undefined {
  if (/^\d{1,2}$/.test(arg)) return VIDEOS.find(v => v.number === Number(arg))
  return VIDEOS.find(v => videoId(v) === arg)
}
```

- [ ] **Step 6: Write `videos/tool/model.ts`**

```ts
import type { ElectronApplication, Locator, Page } from '@playwright/test'

/** What an action works on: a locator, or a string naming a button in the study window exactly. */
export type Target = Locator | string

/**
 * What a video script can do. Every action moves the visible pointer first and pauses briefly after, so viewers can
 * follow. A failing action (e.g. a button that is not there) throws, which stops the video with the scene's id.
 */
export interface Director {
  readonly app: ElectronApplication
  /** The study window. */
  readonly page: Page
  /** A folder for this video's demo files (lesson files and the like). */
  readonly work: string
  click(target: Target, o?: { right?: boolean; double?: boolean }): Promise<void>
  /** Moves the pointer to the target without clicking, to draw the eye to it. */
  point(target: Target): Promise<void>
  /** Clicks the box, clears it and types at a readable speed; `enter` presses Enter after. */
  type(target: Target, text: string, o?: { enter?: boolean }): Promise<void>
  /** Presses a key (Playwright key names: 'n', 'PageDown', 'Control+Enter'); a label shows which key it was. */
  press(key: string): Promise<void>
  drag(from: Target, to: Target): Promise<void>
  pause(ms: number): Promise<void>
  /** Replaces the open/save dialogs: each answers with this path, or as if cancelled when null. */
  stubDialogs(o: { open?: string | null; save?: string | null }): Promise<void>
  /** Sets the stand-in clipboard the app reads and writes. */
  setClipboard(text: string): Promise<void>
}

export interface Scene {
  /** The exact words the user records for this scene. */
  narration: string
  /** Show the "On the monitor or projector" inset during this scene. */
  tv?: boolean
  /** What happens on screen; runs from the start of the scene. */
  run?(d: Director): Promise<void>
}

export interface VideoScript {
  /** Runs before recording starts (not filmed): open files, set the scene. */
  setup?(d: Director): Promise<void>
  scenes: Scene[]
}

/** Times are milliseconds since 1970 (Date.now()), on the recording machine's clock. */
export interface SceneLog {
  id: string
  start: number
  actionsEnd: number
  end: number
  tv: boolean
}

export interface WindowLog {
  /** File name inside the video's recordings folder, e.g. "study.webm". */
  file: string
  /** When the recorder started. */
  t0: number
  /** When it stopped (the window may close before the end, e.g. after Stop presenting). */
  stoppedAt: number | null
  /** The window's content size in DIPs and its monitor's scale factor, for cropping off the window frame. */
  content: { width: number; height: number }
  scale: number
}

export interface RecordingLog {
  video: string
  recordedAt: string
  study: WindowLog
  display: WindowLog | null
  scenes: SceneLog[]
}
```

- [ ] **Step 7: Write `videos/tool/timing.ts`**

```ts
import type { SceneLog } from './model'

export const WORDS_PER_MINUTE = 150
export const MIN_SCENE_SECONDS = 2
/** How long the screen stays still after a scene's last action when the narration is shorter than the actions. */
export const TAIL_SECONDS = 0.6

const round3 = (n: number) => Math.round(n * 1000) / 1000

export function wordCount(text: string): number {
  return text.trim() === '' ? 0 : text.trim().split(/\s+/).length
}

/** How long the narration should take to say, before it is recorded. */
export function estimateSeconds(narration: string): number {
  return Math.max(MIN_SCENE_SECONDS, Math.round((wordCount(narration) * 600) / WORDS_PER_MINUTE) / 10)
}

export function narrationSeconds(narration: string, audioSeconds: number | null): number {
  return audioSeconds ?? estimateSeconds(narration)
}

/** While recording: when the scene may end. `overrun` means the actions took longer than the narration. */
export function holdUntil(start: number, actionsEnd: number, seconds: number): { until: number; overrun: boolean } {
  const byNarration = start + seconds * 1000
  const byActions = actionsEnd + TAIL_SECONDS * 1000
  return { until: Math.max(byNarration, byActions), overrun: byActions > byNarration }
}

/** Seconds, relative to the recording's start. `pad` is how long the last frame is held after `recorded`. */
export interface Cut {
  from: number
  length: number
  recorded: number
  pad: number
  overrun: boolean
}

/**
 * While building: which part of the recording a scene uses, given the narration's length now (the audio may have been
 * recorded after the screen). The scene never ends before its actions plus the tail.
 */
export function cutScene(scene: SceneLog, t0: number, seconds: number): Cut {
  const actions = (scene.actionsEnd - scene.start) / 1000
  const available = (scene.end - scene.start) / 1000
  const length = round3(Math.max(seconds, actions + TAIL_SECONDS))
  const recorded = round3(Math.min(length, available))
  return {
    from: round3((scene.start - t0) / 1000),
    length,
    recorded,
    pad: round3(length - recorded),
    overrun: actions + TAIL_SECONDS > seconds,
  }
}
```

- [ ] **Step 8: Write `videos/tool/captions.ts`**

```ts
/** One caption on screen, in seconds from the start of the video (or scene). */
export interface Cue {
  start: number
  end: number
  text: string
}

/** Characters per caption line; a caption has at most two lines. */
export const LINE = 42

/** Breaks narration into captions: whole sentences, long ones broken at words, each at most two lines. */
export function splitCaption(narration: string): string[] {
  const out: string[] = []
  for (const sentence of narration.trim().split(/(?<=[.!?])\s+/)) {
    if (sentence === '') continue
    let cur = ''
    for (const word of sentence.split(/\s+/)) {
      const next = cur === '' ? word : `${cur} ${word}`
      if (next.length > LINE * 2 && cur !== '') {
        out.push(cur)
        cur = word
      } else cur = next
    }
    if (cur !== '') out.push(cur)
  }
  return out
}

/** Wraps a caption at words into lines of at most LINE characters (two for anything splitCaption makes). */
export function wrap(text: string, width = LINE): string {
  const lines: string[] = []
  let cur = ''
  for (const word of text.split(/\s+/)) {
    const next = cur === '' ? word : `${cur} ${word}`
    if (next.length > width && cur !== '') {
      lines.push(cur)
      cur = word
    } else cur = next
  }
  if (cur !== '') lines.push(cur)
  return lines.join('\n')
}

/** A scene's captions, sharing its time by length; the last one ends exactly at start + seconds. */
export function sceneCues(narration: string, start: number, seconds: number): Cue[] {
  const parts = splitCaption(narration)
  const total = parts.reduce((n, p) => n + p.length, 0)
  let t = start
  return parts.map((text, i) => {
    const end = i === parts.length - 1 ? start + seconds : t + (seconds * text.length) / total
    const cue = { start: t, end, text }
    t = end
    return cue
  })
}

export function timestamp(seconds: number, sep: '.' | ','): string {
  const ms = Math.round(seconds * 1000)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`
}

export function toVtt(cues: Cue[]): string {
  const body = cues.map(c => `${timestamp(c.start, '.')} --> ${timestamp(c.end, '.')}\n${wrap(c.text)}`).join('\n\n')
  return `WEBVTT\n\n${body}\n`
}

export function toSrt(cues: Cue[]): string {
  return `${cues.map((c, i) => `${i + 1}\n${timestamp(c.start, ',')} --> ${timestamp(c.end, ',')}\n${wrap(c.text)}`).join('\n\n')}\n`
}
```

- [ ] **Step 9: Run the tests and typecheck**

Run: `npx vitest run tests/videos` — Expected: PASS. Run: `npm run typecheck` — Expected: clean.

- [ ] **Step 10: Commit**

```bash
git add tsconfig.json src/shared/videos.ts videos/list.ts videos/tool/model.ts videos/tool/timing.ts videos/tool/captions.ts tests/videos/list.test.ts tests/videos/timing.test.ts tests/videos/captions.test.ts
git commit -m "feat(videos): video list, scene model, timing and captions"
```

---

### Task 2: Audio files, ffmpeg helpers and the voice-over document

**Files:**
- Create: `videos/tool/audio.ts`, `videos/tool/ffmpeg.ts`, `videos/tool/voiceover.ts`, `videos/tool/write-voiceover.ts`,
  `videos/scripts/index.ts`, `videos/README.md`, `videos/voiceover.md` (generated)
- Modify: `package.json` (script `videos:voiceover`), `.gitignore`
- Test: `tests/videos/audio.test.ts`, `tests/videos/voiceover.test.ts`

**Interfaces:**
- Consumes: `VIDEOS`, `VideoInfo`, `videoId`, `sceneId` (Task 1); `VideoScript` (Task 1); `estimateSeconds` (Task 1)
- Produces:
  - `videos/tool/audio.ts`: `findSceneAudio(names: string[], scene: string): string | null`,
    `trimSilenceFilter(keep?: number): string`, `parseDuration(out: string): number`,
    `prepareAudio(audioDir: string, workDir: string, scenes: string[]): Map<string, { file: string; seconds: number }>`
  - `videos/tool/ffmpeg.ts`: `requireTools(): void`, `ffmpeg(args: string[]): void`, `parseDuration(out: string): number`, `probeSeconds(file: string): number`,
    `probeVideo(file: string): { width: number; height: number; seconds: number; hasAudio: boolean }`
  - `videos/tool/voiceover.ts`: `renderVoiceover(videos: VideoInfo[], scripts: Record<string, VideoScript>): string`
  - `videos/scripts/index.ts`: `SCRIPTS: Record<string, VideoScript>` keyed by video id
  - Paths: every command-line file is bundled into `out/`, so it finds the repo as `ROOT = resolve(__dirname, '..')`
    and the videos folder as `join(ROOT, 'videos')` (Task 6 exports `ROOT` from `app.ts` for the later files).

- [ ] **Step 1: Write the failing tests**

`tests/videos/audio.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { findSceneAudio, parseDuration, trimSilenceFilter } from '../../videos/tool/audio'

describe('scene audio files', () => {
  it('finds a scene\'s WAV or MP3, preferring WAV, ignoring case and other files', () => {
    expect(findSceneAudio(['13-01.mp3', '13-02.WAV', 'notes.txt'], '13-01')).toBe('13-01.mp3')
    expect(findSceneAudio(['13-01.mp3', '13-02.WAV'], '13-02')).toBe('13-02.WAV')
    expect(findSceneAudio(['13-01.mp3', '13-01.wav'], '13-01')).toBe('13-01.wav')
    expect(findSceneAudio(['13-011.wav', 'x13-01.wav'], '13-01')).toBeNull()
  })

  it('trims leading and trailing silence over half a second, keeping half a second', () => {
    const f = trimSilenceFilter()
    expect(f).toBe(
      'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.5,areverse,' +
        'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.5,areverse',
    )
  })

  it('reads ffprobe\'s duration', () => {
    expect(parseDuration('12.345000\r\n')).toBe(12.345)
    expect(() => parseDuration('N/A')).toThrow(/duration/)
  })
})
```

`tests/videos/voiceover.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { VIDEOS } from '../../videos/list'
import { renderVoiceover } from '../../videos/tool/voiceover'

const words = (n: number) => Array(n).fill('word').join(' ')

describe('the voice-over document', () => {
  const doc = renderVoiceover(VIDEOS.slice(12, 14), {
    '13-lessons-teach': { scenes: [{ narration: 'Click Present.' }, { narration: words(25), tv: true }] },
  })

  it('lists each scene with the file to save and its narration', () => {
    expect(doc).toContain('## 13 · Lessons 3: teaching from a lesson (aim for 2 min)')
    expect(doc).toContain('### 13-01 · about 2 s\n\nSave as `videos/audio/13-01.wav` (or .mp3)\n\n> Click Present.')
    expect(doc).toContain('### 13-02 · about 10 s')
  })

  it('says which videos have no script yet', () => {
    expect(doc).toContain('## 12 · Lessons 2: having a chatbot write one (aim for 2 min)\n\nNo script yet.')
  })

  it('gives the totals and how to record', () => {
    expect(doc).toContain('2 scenes, about 12 s of narration')
    expect(doc).toMatch(/one file per scene/i)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run tests/videos/audio.test.ts tests/videos/voiceover.test.ts` — Expected: FAIL (modules not found).

- [ ] **Step 3: Write `videos/tool/ffmpeg.ts`**

```ts
import { spawnSync } from 'node:child_process'

function run(cmd: string, args: string[]): string {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status}): ${r.stderr.trim().split('\n').slice(-5).join('\n')}`)
  return r.stdout
}

/** Stops with a clear message when ffmpeg or ffprobe is not on the PATH. */
export function requireTools(): void {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const r = spawnSync(tool, ['-version'], { encoding: 'utf8' })
    if (r.error || r.status !== 0) {
      throw new Error(`${tool} was not found on the PATH. Install it with: winget install Gyan.FFmpeg (then open a new terminal)`)
    }
  }
}

export function ffmpeg(args: string[]): void {
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])
}

export function parseDuration(out: string): number {
  const n = Number(out.trim())
  if (out.trim() === '' || !Number.isFinite(n)) throw new Error(`ffprobe gave no duration: ${out.trim()}`)
  return n
}

export function probeSeconds(file: string): number {
  return parseDuration(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]))
}

export function probeVideo(file: string): { width: number; height: number; seconds: number; hasAudio: boolean } {
  const out = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', file])
  const streams = (JSON.parse(out) as { streams: { codec_type: string; width?: number; height?: number }[] }).streams
  const video = streams.find(s => s.codec_type === 'video')
  if (!video?.width || !video.height) throw new Error(`No video stream in ${file}`)
  return { width: video.width, height: video.height, seconds: probeSeconds(file), hasAudio: streams.some(s => s.codec_type === 'audio') }
}
```

(Note: a WebM straight from MediaRecorder has no duration in its header; `probeSeconds` can report N/A for it. Only call
`probeSeconds` on files ffmpeg wrote; for recordings use `probeVideo` only for width and height, and see Task 6 for how
the check measures a recording's length.)

- [ ] **Step 4: Write `videos/tool/audio.ts`**

```ts
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ffmpeg, probeSeconds } from './ffmpeg'

export { parseDuration } from './ffmpeg'

/** The scene's audio file among the folder's names: "<scene>.wav" first, then "<scene>.mp3"; case is ignored. */
export function findSceneAudio(names: string[], scene: string): string | null {
  for (const ext of ['.wav', '.mp3']) {
    const hit = names.find(n => n.toLowerCase() === `${scene}${ext}`)
    if (hit) return hit
  }
  return null
}

const SILENCE = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence='

/** ffmpeg audio filter: cuts leading and trailing silence down to `keep` seconds (reversing to reach the end). */
export function trimSilenceFilter(keep = 0.5): string {
  return `${SILENCE}${keep},areverse,${SILENCE}${keep},areverse`
}

/**
 * Trims each scene's audio into workDir (48 kHz stereo WAV, so every scene clip has the same audio format) and measures it.
 * Scenes with no file are left out of the map.
 */
export function prepareAudio(audioDir: string, workDir: string, scenes: string[]): Map<string, { file: string; seconds: number }> {
  const names = existsSync(audioDir) ? readdirSync(audioDir) : []
  const out = new Map<string, { file: string; seconds: number }>()
  mkdirSync(workDir, { recursive: true })
  for (const scene of scenes) {
    const name = findSceneAudio(names, scene)
    if (!name) continue
    const file = join(workDir, `${scene}.wav`)
    ffmpeg(['-i', join(audioDir, name), '-af', trimSilenceFilter(), '-ar', '48000', '-ac', '2', file])
    out.set(scene, { file, seconds: probeSeconds(file) })
  }
  return out
}
```

- [ ] **Step 5: Write `videos/tool/voiceover.ts`**

```ts
import { sceneId, videoId, type VideoInfo } from '../list'
import type { VideoScript } from './model'
import { estimateSeconds } from './timing'

const HOW_TO = [
  'Record one file per scene and save it in `videos/audio/` with the name shown (WAV or MP3).',
  'Read the words as written; a short breath of silence at each end is fine (longer silences are trimmed to half a second).',
  'To redo a line, record that one scene again and run `npm run videos:build`.',
].join('\n')

const secs = (n: number) => `${Math.round(n)} s`

export function renderVoiceover(videos: VideoInfo[], scripts: Record<string, VideoScript>): string {
  let scenes = 0
  let seconds = 0
  const parts: string[] = []
  for (const v of videos) {
    const head = `## ${String(v.number).padStart(2, '0')} · ${v.title} (aim for ${v.target})`
    const script = scripts[videoId(v)]
    if (!script) {
      parts.push(`${head}\n\nNo script yet.`)
      continue
    }
    const body = script.scenes.map((s, i) => {
      const id = sceneId(v, i)
      const est = estimateSeconds(s.narration)
      scenes++
      seconds += est
      return `### ${id} · about ${secs(est)}\n\nSave as \`videos/audio/${id}.wav\` (or .mp3)\n\n> ${s.narration}`
    })
    parts.push([head, ...body].join('\n\n'))
  }
  return `# Bible Display videos: voice-over script\n\n${HOW_TO}\n\n${scenes} scenes, about ${secs(seconds)} of narration.\n\n${parts.join('\n\n')}\n`
}
```

- [ ] **Step 6: Write `videos/scripts/index.ts`, the CLI, the npm script and `.gitignore`**

`videos/scripts/index.ts`:

```ts
import type { VideoScript } from '../tool/model'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {}
```

`videos/tool/write-voiceover.ts`:

```ts
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { VIDEOS } from '../list'
import { SCRIPTS } from '../scripts'
import { renderVoiceover } from './voiceover'

// Bundled into out/, so the repo is one folder up.
const ROOT = resolve(__dirname, '..')
const file = join(ROOT, 'videos', 'voiceover.md')
writeFileSync(file, renderVoiceover(VIDEOS, SCRIPTS))
console.log(`Wrote ${file}`)
```

In `package.json` `scripts`, add after `"e2e"`:

```json
    "videos:voiceover": "esbuild videos/tool/write-voiceover.ts --bundle --platform=node --format=cjs --external:@playwright/test --outfile=out/videos-voiceover.cjs && node out/videos-voiceover.cjs",
```

Append to `.gitignore`:

```
videos/audio/
videos/recordings/
videos/out/
```

- [ ] **Step 7: Write `videos/README.md`**

```markdown
# Instruction videos

The videos are made from the scripts in `scripts/`: the app drives itself while it is recorded, and your voice is laid
under each scene.

1. `npm run videos:voiceover` writes `voiceover.md`: every scene's words and the file name to save.
2. Record one file per scene into `videos/audio/` (WAV or MP3), named as listed, e.g. `13-01.wav`.
3. `npm run videos` records the screen and builds the videos (`npm run videos:record` and `npm run videos:build` do
   one half each; add a video number to do only that one, e.g. `npm run videos:build -- 13`).
4. The finished videos are in `videos/out/`; each scene is also in `videos/out/scenes/`.

Scenes with no audio yet are built silent, with captions, at an estimated length, so you can check the pacing first.
After re-recording a line, `npm run videos:build` is enough; the screen does not need recording again.

ffmpeg must be installed: `winget install Gyan.FFmpeg`. Don't touch the mouse or keyboard while `videos:record` runs.
```

- [ ] **Step 8: Run the tests, typecheck and the CLI**

Run: `npx vitest run tests/videos` — Expected: PASS. Run: `npm run typecheck` — clean.
Run: `npm run videos:voiceover` — Expected: `Wrote ...videos\voiceover.md`; the file lists all 16 videos with "No script yet."

- [ ] **Step 9: Commit**

```bash
git add package.json .gitignore videos/tool/audio.ts videos/tool/ffmpeg.ts videos/tool/voiceover.ts videos/tool/write-voiceover.ts videos/scripts/index.ts videos/README.md videos/voiceover.md tests/videos/audio.test.ts tests/videos/voiceover.test.ts
git commit -m "feat(videos): audio files, ffmpeg helpers and the voice-over document"
```

---

### Task 3: Serving the videos in the app

**Files:**
- Create: `src/main/serveFile.ts`, `src/main/videoFiles.ts`
- Modify: `src/shared/videos.ts`, `src/main/audio/audioProtocol.ts`, `src/main/index.ts`, `src/main/ipc.ts`,
  `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `tests/helpers/fakeControlApi.ts`, `src/renderer/index.html`
- Test: `tests/shared/videos.test.ts`, `tests/main/videoFiles.test.ts`, `tests/main/serveFile.test.ts`

**Interfaces:**
- Consumes: `HelpTopic`, `HELP_TOPICS` (Task 1)
- Produces:
  - `src/shared/videos.ts`: `interface VideoEntry { id: string; number: number; title: string; seconds: number; topics: HelpTopic[] }`,
    `VIDEO_ID: RegExp`, `validateVideoCatalog(raw: unknown): VideoEntry[]`, `formatLength(seconds: number): string`,
    `videosForTopic(videos: VideoEntry[], topic: HelpTopic): VideoEntry[]`, `videoUrl(id: string, kind: 'mp4' | 'vtt'): string`
  - `src/main/serveFile.ts`: `serveFile(path: string, range: string | null, type: string, extra?: Record<string, string>): Promise<Response>`
  - `src/main/videoFiles.ts`: `loadVideoCatalog(dir: string): VideoEntry[]`, `videoFilePath(url: string, dir: string, ids: Set<string>): { path: string; type: string } | null`
  - `ControlApi.getVideoCatalog(): Promise<VideoEntry[]>` (IPC channel `videos:catalog`)
  - Catalog file format (written by Task 8): `{ "videos": VideoEntry[] }` in `catalog.json`

- [ ] **Step 1: Write the failing tests**

`tests/shared/videos.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { formatLength, validateVideoCatalog, videosForTopic, videoUrl } from '../../src/shared/videos'

const entry = (id: string, number: number, topics: string[] = ['lessons']) => ({ id, number, title: `Video ${number}`, seconds: 95, topics })

describe('the video catalog', () => {
  it('keeps good entries in number order and drops bad ones', () => {
    const raw = {
      videos: [
        entry('13-lessons-teach', 13),
        entry('00-overview', 0, []),
        { ...entry('../evil', 1) },
        { ...entry('02-finding', 2), seconds: -1 },
        { ...entry('03-x', 3), topics: ['nope'] },
        'junk',
      ],
    }
    expect(validateVideoCatalog(raw).map(v => v.id)).toEqual(['00-overview', '13-lessons-teach'])
  })

  it('treats anything that is not a catalog as no videos', () => {
    expect(validateVideoCatalog(null)).toEqual([])
    expect(validateVideoCatalog({ videos: 'x' })).toEqual([])
  })

  it('formats lengths as minutes and seconds', () => {
    expect(formatLength(95)).toBe('1:35')
    expect(formatLength(59.6)).toBe('1:00')
    expect(formatLength(5)).toBe('0:05')
  })

  it('finds the videos for a Help topic', () => {
    const list = [entry('11-a', 11), entry('07-maps', 7, ['maps']), entry('13-b', 13)]
    expect(videosForTopic(list, 'lessons').map(v => v.id)).toEqual(['11-a', '13-b'])
    expect(videosForTopic(list, 'audio')).toEqual([])
  })

  it('builds app-video addresses', () => {
    expect(videoUrl('13-lessons-teach', 'mp4')).toBe('app-video://local/13-lessons-teach.mp4')
    expect(videoUrl('13-lessons-teach', 'vtt')).toBe('app-video://local/13-lessons-teach.vtt')
  })
})
```

`tests/main/videoFiles.test.ts`:

```ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadVideoCatalog, videoFilePath } from '../../src/main/videoFiles'

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'videos-'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}

const catalog = (ids: string[]) =>
  JSON.stringify({ videos: ids.map((id, i) => ({ id, number: Number(id.slice(0, 2)), title: `V${i}`, seconds: 60, topics: [] })) })

describe('the bundled videos', () => {
  it('lists only catalog videos whose MP4 is there', () => {
    const dir = folder({ 'catalog.json': catalog(['00-overview', '13-lessons-teach']), '13-lessons-teach.mp4': 'x' })
    expect(loadVideoCatalog(dir).map(v => v.id)).toEqual(['13-lessons-teach'])
  })

  it('has no videos when the folder or catalog is missing or broken', () => {
    expect(loadVideoCatalog(join(tmpdir(), 'no-such-videos-folder'))).toEqual([])
    expect(loadVideoCatalog(folder({ 'catalog.json': '{oops' }))).toEqual([])
  })

  it('maps an address to a known video\'s MP4 or captions, and refuses anything else', () => {
    const dir = 'C:\\videos'
    const ids = new Set(['13-lessons-teach'])
    expect(videoFilePath('app-video://local/13-lessons-teach.mp4', dir, ids)).toEqual({
      path: join(dir, '13-lessons-teach.mp4'),
      type: 'video/mp4',
    })
    expect(videoFilePath('app-video://local/13-lessons-teach.vtt', dir, ids)?.type).toBe('text/vtt')
    for (const url of [
      'app-video://local/00-overview.mp4',
      'app-video://local/13-lessons-teach.srt',
      'app-video://local/..%2F..%2Fuser.db',
      'app-video://local/sub/13-lessons-teach.mp4',
      'app-video://other/13-lessons-teach.mp4',
      'app-video://local/catalog.json',
      'not a url',
    ]) {
      expect(videoFilePath(url, dir, ids)).toBeNull()
    }
  })
})
```

`tests/main/serveFile.test.ts`:

```ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { serveFile } from '../../src/main/serveFile'

describe('serveFile', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'serve-')), 'a.mp4')
  writeFileSync(file, '0123456789')

  it('sends the given type and extra headers, and honours a range', async () => {
    const r = await serveFile(file, 'bytes=2-4', 'video/mp4', { 'Access-Control-Allow-Origin': '*' })
    expect(r.status).toBe(206)
    expect(r.headers.get('Content-Type')).toBe('video/mp4')
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(r.headers.get('Content-Range')).toBe('bytes 2-4/10')
    expect(await r.text()).toBe('234')
  })

  it('answers 404 for a missing file', async () => {
    expect((await serveFile(join(tmpdir(), 'missing.mp4'), null, 'video/mp4')).status).toBe(404)
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/shared/videos.test.ts tests/main/videoFiles.test.ts tests/main/serveFile.test.ts` — Expected: FAIL.

- [ ] **Step 3: Extend `src/shared/videos.ts`**

Append:

```ts
/** A finished video as listed in the bundled catalog.json ({ "videos": VideoEntry[] }). */
export interface VideoEntry {
  id: string
  number: number
  title: string
  seconds: number
  topics: HelpTopic[]
}

/** "13-lessons-teach": two digits, a dash, lowercase words joined by dashes. */
export const VIDEO_ID = /^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

function isEntry(v: unknown): v is VideoEntry {
  if (typeof v !== 'object' || v === null) return false
  const e = v as Record<string, unknown>
  return (
    typeof e.id === 'string' && VIDEO_ID.test(e.id) &&
    typeof e.number === 'number' && Number.isInteger(e.number) && e.number >= 0 &&
    typeof e.title === 'string' && e.title.trim() !== '' &&
    typeof e.seconds === 'number' && Number.isFinite(e.seconds) && e.seconds > 0 &&
    Array.isArray(e.topics) && e.topics.every(t => (HELP_TOPICS as readonly unknown[]).includes(t))
  )
}

/** The catalog's good entries, in number order; anything malformed is dropped. */
export function validateVideoCatalog(raw: unknown): VideoEntry[] {
  const list = (raw as { videos?: unknown } | null)?.videos
  if (!Array.isArray(list)) return []
  return list.filter(isEntry).sort((a, b) => a.number - b.number)
}

export function formatLength(seconds: number): string {
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function videosForTopic(videos: VideoEntry[], topic: HelpTopic): VideoEntry[] {
  return videos.filter(v => v.topics.includes(topic))
}

export const videoUrl = (id: string, kind: 'mp4' | 'vtt') => `app-video://local/${id}.${kind}`
```

- [ ] **Step 4: Move the file serving into `src/main/serveFile.ts`**

Create `src/main/serveFile.ts` with the body of today's `serveAudio` (from `src/main/audio/audioProtocol.ts`), generalised:

```ts
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'

/** The file as an HTTP-like response of the given type, honouring a Range header so players can jump about. */
export async function serveFile(path: string, range: string | null, type: string, extra: Record<string, string> = {}): Promise<Response> {
  let size: number
  try {
    const s = await stat(path)
    if (!s.isFile()) throw new Error('not a file')
    size = s.size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...extra }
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

In `src/main/audio/audioProtocol.ts`, delete the old `serveAudio` body and its now-unused imports (`createReadStream`,
`stat`, `Readable`), and replace it with:

```ts
import { serveFile } from '../serveFile'

/** The recording as an HTTP-like response, honouring a Range header so the player can jump about. */
export const serveAudio = (path: string, range: string | null) => serveFile(path, range, 'audio/mpeg')
```

`tests/main/audioProtocol.test.ts` must pass unchanged.

- [ ] **Step 5: Write `src/main/videoFiles.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateVideoCatalog, VIDEO_ID, type VideoEntry } from '../shared/videos'

const TYPES = { mp4: 'video/mp4', vtt: 'text/vtt' } as const

/** The bundled videos whose MP4 is present; none when the folder or its catalog.json is missing or unreadable. */
export function loadVideoCatalog(dir: string): VideoEntry[] {
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8'))
  } catch {
    return []
  }
  return validateVideoCatalog(raw).filter(v => existsSync(join(dir, `${v.id}.mp4`)))
}

/** The file an app-video://local/<id>.mp4|vtt address stands for; null unless <id> is one of the listed videos. */
export function videoFilePath(url: string, dir: string, ids: Set<string>): { path: string; type: string } | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.hostname !== 'local') return null
  const m = /^\/([^/]+)\.(mp4|vtt)$/.exec(u.pathname)
  if (!m || !VIDEO_ID.test(m[1]) || !ids.has(m[1])) return null
  const kind = m[2] as keyof typeof TYPES
  return { path: join(dir, `${m[1]}.${kind}`), type: TYPES[kind] }
}
```

- [ ] **Step 6: Wire the scheme, the IPC call and the page's security policy**

`src/main/index.ts`:
- Add `import { loadVideoCatalog, videoFilePath } from './videoFiles'` and `import { serveFile } from './serveFile'`.
- Next to `audioDir()`:

```ts
function videosDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'videos') : join(app.getAppPath(), 'videos', 'out')
}
```

- Change the comment above `registerSchemesAsPrivileged` to mention `app-video://local/<id>.mp4` and add the scheme
  (corsEnabled, because the page loads the captions from another origin):

```ts
  { scheme: 'app-video', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
```

- After the `bible-audio` handler:

```ts
    const videos = loadVideoCatalog(videosDir())
    const videoIds = new Set(videos.map(v => v.id))
    protocol.handle('app-video', request => {
      const file = videoFilePath(request.url, videosDir(), videoIds)
      return file
        ? serveFile(file.path, request.headers.get('Range'), file.type, { 'Access-Control-Allow-Origin': '*' })
        : new Response('Not found', { status: 404 })
    })
```

- Pass `videos` into `registerIpc({ ... })`.

`src/main/ipc.ts`: add `videos: VideoEntry[]` to the context interface next to `maps: MapEntry[]` (import the type from
`../shared/videos`), and next to the `getMapCatalog` handler:

```ts
  ipcMain.handle(IPC.getVideoCatalog, () => ctx.videos)
```

`src/shared/ipc.ts`: add `getVideoCatalog: 'videos:catalog',` after `getMapCatalog`.

`src/shared/api.ts`: import `VideoEntry` and add after `getMapCatalog`:

```ts
  /** The bundled instruction videos; [] when this copy has none. */
  getVideoCatalog(): Promise<VideoEntry[]>
```

`src/preload/index.ts`: after `getMapCatalog`: `getVideoCatalog: () => ipcRenderer.invoke(IPC.getVideoCatalog),`

`tests/helpers/fakeControlApi.ts`: after `getMapCatalog`: `getVideoCatalog: vi.fn(async (): Promise<VideoEntry[]> => []),`
(import the type).

`src/renderer/index.html`: the policy's `media-src bible-audio:` becomes `media-src bible-audio: app-video:`.

- [ ] **Step 7: Run the tests and typecheck**

Run: `npm test` — Expected: all pass (including `tests/main/audioProtocol.test.ts`). Run: `npm run typecheck` — clean.

- [ ] **Step 8: Commit**

```bash
git add src/shared/videos.ts src/main/serveFile.ts src/main/videoFiles.ts src/main/audio/audioProtocol.ts src/main/index.ts src/main/ipc.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts tests/helpers/fakeControlApi.ts src/renderer/index.html tests/shared/videos.test.ts tests/main/videoFiles.test.ts tests/main/serveFile.test.ts
git commit -m "feat(videos): serve bundled videos over app-video: and list them for the study window"
```

---

### Task 4: Videos in Help, Watch how links, and the player

**Files:**
- Create: `src/renderer/src/control/VideoPlayer.tsx`
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/control.css`
- Test: `tests/renderer/VideoPlayer.test.tsx`, `tests/renderer/HelpPanel.test.tsx`, `tests/renderer/HelpVideos.test.tsx`

**Interfaces:**
- Consumes: `VideoEntry`, `formatLength`, `videosForTopic`, `videoUrl` (Task 3); `ControlApi.getVideoCatalog` (Task 3)
- Produces: `HelpPanel` props `{ version: string; videos?: VideoEntry[]; onClose(): void }`;
  `VideoPlayer` props `{ video: VideoEntry; onClose(): void }`

- [ ] **Step 1: Write the failing tests**

Add to `tests/renderer/HelpPanel.test.tsx` (inside the existing `describe`):

```tsx
  const vids = [
    { id: '00-overview', number: 0, title: 'Overview', seconds: 270, topics: [] },
    { id: '07-maps', number: 7, title: 'Bible maps', seconds: 118, topics: ['maps' as const] },
    { id: '11-lessons-build', number: 11, title: 'Lessons 1: building a lesson', seconds: 150, topics: ['lessons' as const] },
    { id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: ['lessons' as const] },
  ]

  it('lists the videos with their lengths near the top', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" videos={vids} onClose={() => {}} />)
    expect(out.indexOf('Videos')).toBeLessThan(out.indexOf('The window'))
    for (const text of ['Overview', '4:30', 'Bible maps', '1:58', 'Lessons 3: teaching from a lesson', '2:01']) expect(out).toContain(text)
  })

  it('links Help sections to their videos', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" videos={vids} onClose={() => {}} />)
    expect(out).toContain('aria-label="Watch how: Bible maps"')
    expect(out).toContain('aria-label="Watch how: Lessons 1: building a lesson"')
    expect(out).toContain('aria-label="Watch how: Lessons 3: teaching from a lesson"')
    expect(out).not.toContain('Watch how: Overview')
  })

  it('says when this copy has no videos, and shows no Watch how links', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    expect(out).toContain('Videos aren&#x27;t included in this copy.')
    expect(out).not.toContain('Watch how')
  })
```

`tests/renderer/VideoPlayer.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VideoPlayer } from '../../src/renderer/src/control/VideoPlayer'

const video = { id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: [] }
let host: HTMLElement

function open(onClose = vi.fn()) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  const root = createRoot(host)
  act(() => root.render(<VideoPlayer video={video} onClose={onClose} />))
  return { root, onClose }
}

afterEach(() => document.body.replaceChildren())

describe('VideoPlayer', () => {
  it('plays the video from app-video: with English captions on', () => {
    open()
    const v = host.querySelector('video')!
    expect(v.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
    expect(v.hasAttribute('controls')).toBe(true)
    const track = v.querySelector('track')!
    expect(track.getAttribute('src')).toBe('app-video://local/13-lessons-teach.vtt')
    expect(track.getAttribute('kind')).toBe('captions')
    expect(track.hasAttribute('default')).toBe(true)
    expect(host.textContent).toContain('Lessons 3: teaching from a lesson')
  })

  it('closes with Esc or ✕, and keeps Esc from reaching the rest of the window', () => {
    const { onClose } = open()
    const later = vi.fn()
    window.addEventListener('keydown', later)
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(e)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(e.defaultPrevented).toBe(true)
    expect(later).not.toHaveBeenCalled()
    window.removeEventListener('keydown', later)
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Close video"]')!.click())
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('leaves Esc to the browser while the video is full screen', () => {
    const { onClose } = open()
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => host.querySelector('video') })
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    expect(onClose).not.toHaveBeenCalled()
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => null })
  })
})
```

`tests/renderer/HelpVideos.test.tsx` (the whole study window; copy the `vi.mock` block for `useSearch` from
`tests/renderer/StudyWindow.test.tsx` exactly):

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, press } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const VIDEOS = [{ id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: ['lessons' as const] }]

describe('videos in Help', () => {
  it('plays a video over Help; shortcuts do nothing meanwhile; Esc closes the video, then Help', async () => {
    const api = await openStudyWindow({ getVideoCatalog: vi.fn(async () => VIDEOS) })
    await click(button('? Help'))
    await settle()
    const play = [...document.querySelectorAll<HTMLButtonElement>('.help-videos button')].find(b => b.textContent?.includes('Lessons 3'))
    await click(play)
    expect(find('video')?.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
    const presentCalls = vi.mocked(api.present).mock.calls.length
    await press('b')
    await press('n')
    await press('PageDown')
    expect(vi.mocked(api.present).mock.calls.length).toBe(presentCalls)
    await press('Escape')
    expect(find('video')).toBeNull()
    expect(find('.help-panel')).not.toBeNull()
    await press('Escape')
    expect(find('.help-panel')).toBeNull()
  })

  it('plays from a Watch how link', async () => {
    await openStudyWindow({ getVideoCatalog: vi.fn(async () => VIDEOS) })
    await click(button('? Help'))
    await settle()
    await click(document.querySelector<HTMLElement>('[aria-label="Watch how: Lessons 3: teaching from a lesson"]'))
    expect(find('video')?.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
  })
})
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx tests/renderer/VideoPlayer.test.tsx tests/renderer/HelpVideos.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Write `src/renderer/src/control/VideoPlayer.tsx`**

```tsx
import { useEffect } from 'react'
import { videoUrl, type VideoEntry } from '../../../shared/videos'

interface Props {
  video: VideoEntry
  onClose(): void
}

/** Plays an instruction video over the Help panel, in this window only (never on the display). */
export function VideoPlayer({ video, onClose }: Props) {
  useEffect(() => {
    // Capture phase on window: runs before the study window's own key handler, which ignores handled keys.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'F1') return
      // In full screen, Esc belongs to the browser (it leaves full screen).
      if (e.key === 'Escape' && document.fullscreenElement) return
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div
      className="video-player"
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="video-player__box">
        <div className="video-player__bar">
          <h3>{video.title}</h3>
          <button type="button" className="icon-btn" aria-label="Close video" onClick={onClose}>
            ✕
          </button>
        </div>
        {/* crossOrigin: the captions come from app-video:, another origin than the page. */}
        <video src={videoUrl(video.id, 'mp4')} controls autoPlay crossOrigin="anonymous">
          <track kind="captions" src={videoUrl(video.id, 'vtt')} srcLang="en" label="English" default />
        </video>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Add the Videos section, the Watch how links and the player to `HelpPanel.tsx`**

- Imports: `import { useState } from 'react'`, `import { formatLength, videosForTopic, type HelpTopic, type VideoEntry } from '../../../shared/videos'`,
  `import { VideoPlayer } from './VideoPlayer'`.
- Props become:

```tsx
interface Props {
  version: string
  /** The bundled instruction videos; none in a copy without them. */
  videos?: VideoEntry[]
  onClose(): void
}
```

- Add above `HelpPanel`:

```tsx
/** "▶ Watch how" links under a Help heading, one per video on that topic; nothing when there are none. */
function WatchHow({ topic, videos, onPlay }: { topic: HelpTopic; videos: VideoEntry[]; onPlay(v: VideoEntry): void }) {
  const list = videosForTopic(videos, topic)
  if (list.length === 0) return null
  return (
    <p className="watch-how">
      {list.map(v => (
        <button key={v.id} type="button" className="link-btn" aria-label={`Watch how: ${v.title}`} onClick={() => onPlay(v)}>
          ▶ Watch how{list.length > 1 ? `: ${v.title}` : ''}
        </button>
      ))}
    </p>
  )
}
```

- In `HelpPanel({ version, videos = [], onClose })`: `const [playing, setPlaying] = useState<VideoEntry | null>(null)` and
  `const watch = (topic: HelpTopic) => <WatchHow topic={topic} videos={videos} onPlay={setPlaying} />`.
- Right after the close button and before `<h3>The window</h3>`:

```tsx
        <h3>Videos</h3>
        {videos.length === 0 ? (
          <p className="muted">Videos aren&apos;t included in this copy.</p>
        ) : (
          <ul className="help-videos">
            {videos.map(v => (
              <li key={v.id}>
                <button type="button" className="link-btn" onClick={() => setPlaying(v)}>
                  ▶ {v.title}
                </button>{' '}
                <span className="muted">{formatLength(v.seconds)}</span>
              </li>
            ))}
          </ul>
        )}
```

- After each of these headings add `{watch('<topic>')}` on the next line: The window → `window`; Reading → `reading`;
  Typing verses → `typing`; Keyboard shortcuts → `shortcuts`; Lessons and the Recent list → `lessons`; Search → `search`;
  Regex searches, step by step → `regex`; Browse → `browse`; Highlight words → `highlights`; Strong's concordance →
  `strongs`; Cross-references → `crossrefs`; Maps → `maps`; Listening to the Bible → `audio`; Saving and printing →
  `saving`; Exporting the Bible → `export`; Settings → `settings`; Text style → `style`; Presenting on a second monitor →
  `presenting`.
- Before the closing `</div>` of `.help-overlay` (after `.help-panel`): `{playing && <VideoPlayer video={playing} onClose={() => setPlaying(null)} />}`

- [ ] **Step 5: Load the catalog in `ControlScreen.tsx`**

Next to the other state (near `const [helpOpen, setHelpOpen] = useState(false)`):

```tsx
  const [videos, setVideos] = useState<VideoEntry[]>([])
  useEffect(() => {
    window.bible.control
      .getVideoCatalog()
      .then(setVideos)
      .catch(e => console.error('The video list could not be read:', e))
  }, [])
```

(Use whatever name this file already uses for the API object; if it reads `api` from a hook or module, use that.) Change
the Help line to `{helpOpen && <HelpPanel version={__APP_VERSION__} videos={videos} onClose={() => setHelpOpen(false)} />}`.

- [ ] **Step 6: Styles in `control.css`**

```css
.help-videos {
  list-style: none;
  padding: 0;
  columns: 2;
}
.help-videos li {
  break-inside: avoid;
  margin: 0.15rem 0;
}
.watch-how {
  margin: -0.25rem 0 0.5rem;
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}
.video-player {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(0, 0, 0, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
}
.video-player__box {
  width: min(92vw, calc(85vh * 16 / 9));
  background: var(--panel-bg, #1e1e1e);
  border-radius: 8px;
  padding: 0.5rem;
}
.video-player__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.video-player__bar h3 {
  margin: 0 0.5rem;
}
.video-player video {
  width: 100%;
  display: block;
  background: #000;
}
```

If `link-btn` does not exist in `control.css`, add a plain text-button style for it (no border or background, the theme's
link colour, underline on hover). Check the z-index of `.help-overlay` and put `.video-player` above it.

- [ ] **Step 7: Run the tests and typecheck**

Run: `npm test` — Expected: all pass. Run: `npm run typecheck` — clean.

- [ ] **Step 8: Commit**

```bash
git add src/renderer/src/control/VideoPlayer.tsx src/renderer/src/control/HelpPanel.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/control.css tests/renderer/VideoPlayer.test.tsx tests/renderer/HelpPanel.test.tsx tests/renderer/HelpVideos.test.tsx
git commit -m "feat(videos): Videos in Help, Watch how links, and a player over Help"
```

---

### Task 5: Bundling the videos and the release check

**Files:**
- Create: `videos/tool/checkVideos.ts`, `scripts/check-videos.ts`
- Modify: `package.json` (`files`, `extraResources`, scripts `check-videos` and `dist`), `README.md` (one paragraph)
- Test: `tests/videos/checkVideos.test.ts`

**Interfaces:**
- Consumes: `VIDEOS`, `videoId` (Task 1); `validateVideoCatalog` (Task 3)
- Produces: `missingVideos(catalogText: string | null, files: string[], expected: string[]): string[]`

- [ ] **Step 1: Write the failing test**

`tests/videos/checkVideos.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { missingVideos } from '../../videos/tool/checkVideos'

const catalog = (ids: string[]) =>
  JSON.stringify({ videos: ids.map(id => ({ id, number: Number(id.slice(0, 2)), title: id, seconds: 60, topics: [] })) })

describe('the release check for videos', () => {
  it('passes when every expected video, its captions and its catalog entry are there', () => {
    expect(missingVideos(catalog(['00-a', '01-b']), ['00-a.mp4', '00-a.vtt', '01-b.mp4', '01-b.vtt', 'catalog.json'], ['00-a', '01-b'])).toEqual([])
  })

  it('names what is missing', () => {
    expect(missingVideos(catalog(['00-a']), ['00-a.mp4', '01-b.mp4', '01-b.vtt'], ['00-a', '01-b'])).toEqual([
      '00-a.vtt',
      '01-b (not in catalog.json)',
    ])
    expect(missingVideos(null, [], ['00-a'])).toEqual(['catalog.json'])
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/videos/checkVideos.test.ts` — Expected: FAIL.

- [ ] **Step 3: Write `videos/tool/checkVideos.ts`**

```ts
import { validateVideoCatalog } from '../../src/shared/videos'

/** What a release is missing from videos/out: the catalog, a video's MP4 or captions, or its catalog entry. */
export function missingVideos(catalogText: string | null, files: string[], expected: string[]): string[] {
  if (catalogText === null) return ['catalog.json']
  let listed: Set<string>
  try {
    listed = new Set(validateVideoCatalog(JSON.parse(catalogText)).map(v => v.id))
  } catch {
    return ['catalog.json (unreadable)']
  }
  const have = new Set(files.map(f => f.toLowerCase()))
  const out: string[] = []
  for (const id of expected) {
    for (const ext of ['mp4', 'vtt']) if (!have.has(`${id}.${ext}`)) out.push(`${id}.${ext}`)
    if (!listed.has(id)) out.push(`${id} (not in catalog.json)`)
  }
  return out
}
```

- [ ] **Step 4: Write `scripts/check-videos.ts`**

```ts
// Run before building an installer: warns (does not stop) when the instruction videos are incomplete.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { VIDEOS, videoId } from '../videos/list'
import { missingVideos } from '../videos/tool/checkVideos'

const dir = join('videos', 'out')
// electron-builder needs the folder to exist even in a build without videos.
mkdirSync(dir, { recursive: true })
const catalog = join(dir, 'catalog.json')
const missing = missingVideos(existsSync(catalog) ? readFileSync(catalog, 'utf8') : null, readdirSync(dir), VIDEOS.map(videoId))
if (missing.length > 0) {
  console.warn(`WARNING: this installer will not have all the instruction videos. Missing: ${missing.join(', ')}`)
  console.warn('Make them with: npm run videos')
} else console.log(`All ${VIDEOS.length} instruction videos are present.`)
```

- [ ] **Step 5: Package the videos**

In `package.json`:
- `files`: add `videos` to the excluded folders: `"!{src,data,tests,docs,resources,videos,e2e,.superpowers,.claude,release}/**"`.
- `extraResources`: add

```json
      {
        "from": "videos/out",
        "to": "videos",
        "filter": [
          "catalog.json",
          "*.mp4",
          "*.vtt"
        ]
      }
```

- `scripts`: add `"check-videos": "esbuild scripts/check-videos.ts --bundle --platform=node --format=cjs --outfile=out/check-videos.cjs && node out/check-videos.cjs",`
  and in `dist` insert `npm run check-videos && ` right after `npm run check-crossrefs && `.

(Only top-level `*.mp4`/`*.vtt` match the filter, so `videos/out/scenes/` stays out of the installer.)

- [ ] **Step 6: Mention the videos in `README.md`**

Add a short paragraph where the README describes Help: "Help has instruction videos (Help → Videos, and ▶ Watch how links
under each topic). Developers: see `videos/README.md` for making them."

- [ ] **Step 7: Run the tests, typecheck and the check**

Run: `npm test` — all pass. `npm run typecheck` — clean. `npm run check-videos` — Expected: a WARNING listing
`catalog.json` (no videos made yet), exit code 0.

- [ ] **Step 8: Commit**

```bash
git add videos/tool/checkVideos.ts scripts/check-videos.ts package.json README.md tests/videos/checkVideos.test.ts
git commit -m "feat(videos): bundle the videos in the installer; the release check warns when any is missing"
```

---

### Task 6: Launching the app for recording and capturing its windows

**Files:**
- Create: `e2e/support/standIns.ts`, `videos/tool/layout.ts`, `videos/tool/demo.ts`, `videos/tool/app.ts`,
  `videos/tool/capture.ts`, `videos/tool/check.ts`
- Modify: `e2e/lessons.spec.ts` (use the shared stand-ins), `package.json` (script `videos:check`)
- Test: `tests/videos/layout.test.ts`; the real check: `npm run videos:check`; `npm run e2e` still passes

**Interfaces:**
- Consumes: `ffmpeg`, `probeVideo`, `requireTools` (Task 2)
- Produces:
  - `e2e/support/standIns.ts`: `installClipboardStandIn(app: ElectronApplication): Promise<void>`,
    `stubDialogs(app: ElectronApplication, o: { save?: string | null; open?: string | null }): Promise<void>`,
    `setClipboard(app, text): Promise<void>`, `getClipboard(app): Promise<string>`, `dialogsAsked(app): Promise<unknown[]>`
  - `videos/tool/layout.ts`: `FRAME`, `interface Rect`, `interface Monitor`, `chooseMonitor(monitors: Monitor[]): { monitor: Monitor; warning: string | null }`,
    `contentCrop(frame: { width: number; height: number }, content: { width: number; height: number }, scale: number): Rect`
  - `videos/tool/demo.ts`: `DEMO_RECENT`, `DEMO_LESSON`, `writeDemoLesson(dir: string): string`, `seedDemo(page: Page): Promise<void>`,
    `findDemoAudio(root: string, documents: string): string | null`
  - `videos/tool/app.ts`: `interface VideoApp { app; page; userData; work; monitor; close(): Promise<void> }`,
    `launchVideoApp(): Promise<VideoApp>`, `displayWindow(v: VideoApp): Promise<Page | null>`, `placeDisplay(v: VideoApp): Promise<void>`
  - `videos/tool/capture.ts`: `openRecorder(app): Promise<Page>`, `startCapture(app, recorder, which: 'study' | 'display', file: string): Promise<{ t0: number; content: { width: number; height: number }; scale: number }>`,
    `stopCapture(recorder, which): Promise<{ stoppedAt: number | null }>`

- [ ] **Step 1: Move the e2e dialog and clipboard stand-ins into `e2e/support/standIns.ts`**

Read `e2e/lessons.spec.ts`: the clipboard replacement is inside `launch()` (the `app.evaluate(({ ipcMain, clipboard }, channel) => …)`
block, which also records the present channel), and `stubDialogs`, `dialogs`, `setClipboard` and `getClipboard` are
top-level helpers. Move the dialog stub and the clipboard replacement, unchanged in behaviour, into
`e2e/support/standIns.ts` as the functions named under Interfaces, each taking the `ElectronApplication` as its first
argument and sharing the `globalThis.e2e` record the spec uses today (keep the `WithE2e` type there and export it). Leave
the present-channel recording in the spec. Change the spec to call the shared functions (its own small helpers become
one-line wrappers or are replaced at the call sites). Do not change any test step.

Run: `npm run e2e` — Expected: 11 passed.

- [ ] **Step 2: Write the failing layout test**

`tests/videos/layout.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { chooseMonitor, contentCrop } from '../../videos/tool/layout'

const mon = (id: number, width: number, height: number, scaleFactor: number) => ({
  id,
  bounds: { x: id * 4000, y: 0, width, height },
  workArea: { x: id * 4000, y: 0, width, height: height - 40 },
  scaleFactor,
})

describe('recording layout', () => {
  it('records on the first monitor at 100% scale that is at least 1920 wide', () => {
    const r = chooseMonitor([mon(0, 1707, 960, 1.5), mon(1, 1920, 1080, 1), mon(2, 1920, 1080, 1)])
    expect(r.monitor.id).toBe(1)
    expect(r.warning).toBeNull()
  })

  it('falls back to the first monitor, with a warning, when none fits', () => {
    const r = chooseMonitor([mon(0, 1707, 960, 1.5)])
    expect(r.monitor.id).toBe(0)
    expect(r.warning).toMatch(/1920/)
  })

  it('crops the window frame off a capture: equal side and bottom borders, the title bar on top', () => {
    // A 1920x1080 content area in a 1934x1118 capture: 7 px borders, a 31 px title bar.
    expect(contentCrop({ width: 1934, height: 1118 }, { width: 1920, height: 1080 }, 1)).toEqual({ x: 7, y: 31, width: 1920, height: 1080 })
    // The same at 150%: everything in pixels.
    expect(contentCrop({ width: 2882, height: 1664 }, { width: 1920, height: 1080 }, 1.5)).toEqual({ x: 1, y: 43, width: 2880, height: 1620 })
  })
})
```

Run: `npx vitest run tests/videos/layout.test.ts` — Expected: FAIL.

- [ ] **Step 3: Write `videos/tool/layout.ts`**

```ts
export const FRAME = { width: 1920, height: 1080 }

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Monitor {
  id: number
  bounds: Rect
  workArea: Rect
  scaleFactor: number
}

/** The monitor to record on: the first at 100% scale and at least 1920 wide (so captures are 1:1 pixels), else the first. */
export function chooseMonitor(monitors: Monitor[]): { monitor: Monitor; warning: string | null } {
  const fit = monitors.find(m => m.scaleFactor === 1 && m.bounds.width >= FRAME.width)
  if (fit) return { monitor: fit, warning: null }
  return {
    monitor: monitors[0],
    warning: 'No monitor at 100% scale is 1920 wide; recording on the first monitor, and the videos are scaled to 1920×1080.',
  }
}

/**
 * Where the window's content is inside a capture of the whole window, in captured pixels. Window captures include the
 * frame: the same border on the left, right and bottom, and the title bar on top.
 */
export function contentCrop(frame: { width: number; height: number }, content: { width: number; height: number }, scale: number): Rect {
  const width = Math.round(content.width * scale)
  const height = Math.round(content.height * scale)
  const side = Math.max(0, Math.floor((frame.width - width) / 2))
  return { x: side, y: Math.max(0, frame.height - height - side), width, height }
}
```

Run the test — Expected: PASS.

- [ ] **Step 4: Write `videos/tool/demo.ts`**

```ts
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'

/** Made-up Recent entries: never the user's own. */
export const DEMO_RECENT = ['rom 8:28', 'isa 40:31', 'mt 5:3-12', 'ps 23']

/** A sample lesson for the lesson videos. */
export const DEMO_LESSON = [
  'Lesson: The Good Shepherd',
  'ps 23',
  '> Read it together, slowly.',
  'jn 10:11-16',
  '> Ask: what does a good shepherd do for his sheep?',
  'map: Palestine in the time of Christ',
  '> Point out Bethlehem, where David kept his father\'s sheep.',
  'lk 15:3-7',
  '> The shepherd goes after the one that is lost.',
].join('\r\n')

/** Writes the sample lesson as "The Good Shepherd.txt" in dir and returns its path. */
export function writeDemoLesson(dir: string): string {
  const file = join(dir, 'The Good Shepherd.txt')
  writeFileSync(file, `${DEMO_LESSON}\r\n`)
  return file
}

/** Adds the demo Recent entries and highlights through the app's own API, then reloads so the window shows them. */
export async function seedDemo(page: Page): Promise<void> {
  await page.evaluate(async recent => {
    const api = (window as unknown as { bible: { control: import('../../src/shared/api').ControlApi } }).bible.control
    for (const input of recent) await api.addRecent(input)
    // Genesis 1:1 "In the beginning" and John 3:16 "God" (character positions within the verse).
    await api.addHighlights([{ bookId: 1, chapter: 1, verse: 1, start: 0, end: 16 }], '#ffd84a')
    await api.addHighlights([{ bookId: 43, chapter: 3, verse: 16, start: 4, end: 7 }], '#8fd18f')
  }, DEMO_RECENT)
  await page.reload()
}

/** The LibriVox recording holding Psalm 23 (public domain), for video 08; null when it is not on this machine. */
export function findDemoAudio(root: string, documents: string): string | null {
  const name = 'bible_052_kjv_64kb.mp3'
  for (const dir of [join(root, 'data', 'source', 'audio'), join(documents, 'Bible Display Audio')]) {
    if (existsSync(join(dir, name))) return join(dir, name)
  }
  return null
}

/** Copies the recording into <work>/audio and returns that folder. */
export function copyDemoAudio(file: string, work: string): string {
  const dir = join(work, 'audio')
  mkdirSync(dir, { recursive: true })
  copyFileSync(file, join(dir, 'bible_052_kjv_64kb.mp3'))
  return dir
}
```

Check the highlight call against `VerseRange` in `src/shared/types.ts` and `addHighlights` in `src/shared/api.ts`; use the
real field names (the ones above are a guess at the shape: book, chapter, verse, start and end offsets). Check the lesson
format against `src/shared/lesson.ts` (`parseLesson`): a `> note` line belongs to the step before it, and the map step is
`map: <exact map name>`; the map name must be in `resources/maps/catalog.json`.

- [ ] **Step 5: Write `videos/tool/app.ts`**

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, type ElectronApplication, type Page } from '@playwright/test'
import { installClipboardStandIn } from '../../e2e/support/standIns'
import { seedDemo } from './demo'
import { chooseMonitor, FRAME, type Monitor } from './layout'

// Bundled into out/, so the repo is one folder up.
export const ROOT = resolve(__dirname, '..')

export interface VideoApp {
  app: ElectronApplication
  page: Page
  /** The fresh settings folder this run uses. */
  userData: string
  /** A folder for demo files. */
  work: string
  monitor: Monitor
  close(): Promise<void>
}

const isDisplay = (url: string) => url.includes('#/display')

/** Starts the built app on a fresh settings folder, with demo data, the study window at 1920×1080 on the chosen monitor. */
export async function launchVideoApp(): Promise<VideoApp> {
  const userData = mkdtempSync(join(tmpdir(), 'bd-video-data-'))
  const work = mkdtempSync(join(tmpdir(), 'bd-video-work-'))
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`], cwd: ROOT })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: 'Genesis', exact: true }).waitFor({ timeout: 30_000 })
  await installClipboardStandIn(app)
  await seedDemo(page)
  await page.getByRole('button', { name: 'Genesis', exact: true }).waitFor({ timeout: 30_000 })

  const monitors = await app.evaluate(({ screen }) =>
    screen.getAllDisplays().map(d => ({ id: d.id, bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor })),
  )
  const { monitor, warning } = chooseMonitor(monitors)
  if (warning) console.warn(warning)
  const size = await app.evaluate(({ BrowserWindow }, { m, frame }) => {
    const win = BrowserWindow.getAllWindows().find(w => !w.webContents.getURL().includes('#/display'))!
    if (win.isMaximized()) win.unmaximize()
    win.setPosition(m.workArea.x, m.workArea.y)
    win.setContentSize(frame.width, frame.height)
    win.focus()
    return win.getContentSize()
  }, { m: monitor, frame: FRAME })
  if (size[0] !== FRAME.width || size[1] !== FRAME.height) {
    await app.close()
    throw new Error(`The study window could not be made 1920×1080 (it is ${size[0]}×${size[1]}).`)
  }
  // The display opens as an ordinary window on this monitor, never full screen over another.
  await page.evaluate(id => (window as unknown as { bible: { control: { setDisplayMonitor(id: number): Promise<void> } } }).bible.control.setDisplayMonitor(id), monitor.id)
  return { app, page, userData, work, monitor, close: () => app.close() }
}

/** The display window's page, when it is open. */
export async function displayWindow(v: VideoApp): Promise<Page | null> {
  return v.app.windows().find(w => isDisplay(w.url())) ?? null
}

/** Puts the open display window's content at 1920×1080 on the recording monitor, behind the study window. */
export async function placeDisplay(v: VideoApp): Promise<void> {
  await v.app.evaluate(({ BrowserWindow }, { m, frame }) => {
    const all = BrowserWindow.getAllWindows()
    const display = all.find(w => w.webContents.getURL().includes('#/display'))
    const study = all.find(w => !w.webContents.getURL().includes('#/display') && !w.webContents.getURL().startsWith('data:'))
    if (!display) return
    display.setPosition(m.workArea.x, m.workArea.y)
    display.setContentSize(frame.width, frame.height)
    study?.focus()
  }, { m: v.monitor, frame: FRAME })
}
```

(`isDisplay` duplicates the check written inline inside `app.evaluate`: functions passed to `evaluate` run in the main
process and cannot use this module's helpers.)

- [ ] **Step 6: Write `videos/tool/capture.ts`**

```ts
import type { ElectronApplication, Page } from '@playwright/test'

type Which = 'study' | 'display'

/** Opens a hidden window inside the app that records the other windows. Node is enabled there to write the files. */
export async function openRecorder(app: ElectronApplication): Promise<Page> {
  await app.evaluate(({ BrowserWindow }) => {
    const rec = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false, backgroundThrottling: false },
    })
    void rec.loadURL('data:text/html,<title>recorder</title>')
  })
  let page: Page | undefined
  for (let i = 0; i < 100 && !page; i++) {
    page = app.windows().find(w => w.url().startsWith('data:'))
    if (!page) await new Promise(r => setTimeout(r, 100))
  }
  if (!page) throw new Error('The recorder window did not open.')
  await page.waitForLoadState('domcontentloaded')
  return page
}

/** Starts recording a window to a WebM file; returns when recording has started, with the window's size for cropping. */
export async function startCapture(app: ElectronApplication, recorder: Page, which: Which, file: string) {
  const win = await app.evaluate(({ BrowserWindow, screen }, which) => {
    const w = BrowserWindow.getAllWindows().find(b => {
      const url = b.webContents.getURL()
      if (url.startsWith('data:')) return false
      return which === 'display' ? url.includes('#/display') : !url.includes('#/display')
    })
    if (!w) return null
    const [width, height] = w.getContentSize()
    return { sourceId: w.getMediaSourceId(), content: { width, height }, scale: screen.getDisplayMatching(w.getBounds()).scaleFactor }
  }, which)
  if (!win) throw new Error(`There is no ${which} window to record.`)
  const t0 = await recorder.evaluate(
    async ({ which, sourceId, file }) => {
      const g = window as unknown as { require(m: string): any; __captures?: Record<string, unknown> }
      const fs = g.require('fs')
      const { Buffer } = g.require('buffer')
      fs.writeFileSync(file, Buffer.alloc(0))
      const constraints = { audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxFrameRate: 30 } } }
      const stream = await navigator.mediaDevices.getUserMedia(constraints as unknown as MediaStreamConstraints)
      const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 16_000_000 })
      const state = { rec, stream, queue: Promise.resolve(), t0: 0, stoppedAt: null as number | null }
      // Chunks are written in order: each waits for the one before.
      rec.ondataavailable = e => {
        state.queue = state.queue.then(async () => fs.appendFileSync(file, Buffer.from(await e.data.arrayBuffer())))
      }
      rec.onstop = () => {
        state.stoppedAt ??= Date.now()
      }
      // The window closed (e.g. the display after Stop): stop recording it.
      stream.getVideoTracks()[0].onended = () => {
        if (rec.state !== 'inactive') rec.stop()
      }
      ;(g.__captures ??= {})[which] = state
      await new Promise<void>(res => {
        rec.onstart = () => {
          state.t0 = Date.now()
          res()
        }
        rec.start(1000)
      })
      return state.t0
    },
    { which, sourceId: win.sourceId, file },
  )
  return { t0, content: win.content, scale: win.scale }
}

/** Stops a recording and waits until its file is fully written. */
export async function stopCapture(recorder: Page, which: Which): Promise<{ stoppedAt: number | null }> {
  const stoppedAt = await recorder.evaluate(async which => {
    const s = (window as unknown as { __captures: Record<string, any> }).__captures[which]
    if (s.rec.state !== 'inactive') {
      await new Promise(res => {
        s.rec.addEventListener('stop', res, { once: true })
        s.rec.stop()
      })
    }
    await s.queue
    for (const t of s.stream.getTracks()) t.stop()
    return s.stoppedAt as number | null
  }, which)
  return { stoppedAt }
}
```

If `getUserMedia` with `chromeMediaSource: 'desktop'` is refused in this Electron version, switch to Electron's display
media handler instead: in `openRecorder`, call `session.defaultSession.setDisplayMediaRequestHandler` from
`app.evaluate`, answering with the `desktopCapturer.getSources({ types: ['window'] })` source whose `id` equals the
wanted window's `getMediaSourceId()` (pass the wanted id through a global set just before the request), and use
`navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })` in the recorder page. Record which one you used in
the report.

- [ ] **Step 7: Write the check `videos/tool/check.ts` and its npm script**

```ts
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launchVideoApp, placeDisplay, ROOT } from './app'
import { openRecorder, startCapture, stopCapture } from './capture'
import { ffmpeg, probeSeconds, probeVideo, requireTools } from './ffmpeg'
import { contentCrop } from './layout'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Records both windows for a few seconds and checks the files: size, length, and that the frame crops to 1920×1080. */
async function main(): Promise<void> {
  requireTools()
  const dir = join(ROOT, 'videos', 'recordings', 'check')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const v = await launchVideoApp()
  try {
    await v.page.getByRole('button', { name: 'Present ▶' }).click()
    for (let i = 0; i < 50 && !v.app.windows().some(w => w.url().includes('#/display')); i++) await sleep(100)
    await placeDisplay(v)
    const recorder = await openRecorder(v.app)
    const study = await startCapture(v.app, recorder, 'study', join(dir, 'study.webm'))
    const display = await startCapture(v.app, recorder, 'display', join(dir, 'display.webm'))
    await sleep(1000)
    await v.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').fill('ps 23')
    await v.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23').press('Enter')
    await sleep(2000)
    await stopCapture(recorder, 'display')
    await stopCapture(recorder, 'study')
    for (const [name, w] of [['study', study], ['display', display]] as const) {
      const file = join(dir, `${name}.webm`)
      const frame = probeVideo(file)
      const crop = contentCrop(frame, w.content, w.scale)
      // Re-encode the cropped frame to measure the length (MediaRecorder WebM has no duration in its header).
      const out = join(dir, `${name}.mp4`)
      ffmpeg(['-i', file, '-vf', `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y},scale=1920:1080`, '-an', out])
      const seconds = probeSeconds(out)
      console.log(`${name}: captured ${frame.width}×${frame.height}, content ${w.content.width}×${w.content.height} at ${w.scale}×, crop ${JSON.stringify(crop)}, ${seconds.toFixed(2)} s`)
      if (seconds < 2.5 || seconds > 4) throw new Error(`${name}: expected about 3 s of video, got ${seconds.toFixed(2)} s`)
      if (frame.width < crop.width || frame.height < crop.height) throw new Error(`${name}: the capture is smaller than the window's content`)
    }
    console.log(`Check passed. Look at ${dir}\\study.mp4 and display.mp4: no window frame should show.`)
  } finally {
    await v.close()
  }
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
```

In `package.json` `scripts`:

```json
    "videos:check": "electron-vite build && esbuild videos/tool/check.ts --bundle --platform=node --format=cjs --external:@playwright/test --outfile=out/videos-check.cjs && node out/videos-check.cjs",
```

- [ ] **Step 8: Run the check and look at the result**

Run: `npm run videos:check` (takes under a minute; don't touch the mouse). Expected: `Check passed.` with both windows
captured. Open `videos/recordings/check/study.mp4` and `display.mp4` (or extract a frame:
`ffmpeg -ss 2 -i videos/recordings/check/study.mp4 -frames:v 1 videos/recordings/check/study.png` and Read the PNG):
the frame shows only the window content, no title bar or border, and the study window shows Psalm 23 after the first
second. If the crop is off by the border width, fix `contentCrop`'s assumption (and its test) from what you measured.

- [ ] **Step 9: Run all tests, typecheck and e2e**

Run: `npm test`, `npm run typecheck`, `npm run e2e` — Expected: all pass.

- [ ] **Step 10: Commit**

```bash
git add e2e/support/standIns.ts e2e/lessons.spec.ts videos/tool/layout.ts videos/tool/demo.ts videos/tool/app.ts videos/tool/capture.ts videos/tool/check.ts package.json tests/videos/layout.test.ts
git commit -m "feat(videos): launch the app for recording and capture its windows"
```

---

### Task 7: The pointer, the director and recording a video

**Files:**
- Create: `videos/tool/pointer.ts`, `videos/tool/director.ts`, `videos/tool/record.ts`, `videos/tool/cli-record.ts`
- Modify: `videos/tool/check.ts` (record a two-scene test script through the director), `package.json` (script `videos:record`)
- Test: `tests/videos/pointer.test.ts`

**Interfaces:**
- Consumes: `Director`, `Scene`, `VideoScript`, `SceneLog`, `RecordingLog`, `WindowLog` (Task 1); `holdUntil`,
  `narrationSeconds` (Task 1); `prepareAudio` (Task 2); `VIDEOS`, `findVideo`, `videoId`, `sceneId` (Task 1); `SCRIPTS`
  (Task 2); `launchVideoApp`, `placeDisplay`, `displayWindow`, `ROOT`, `VideoApp` (Task 6); `openRecorder`, `startCapture`,
  `stopCapture` (Task 6); `stubDialogs`, `setClipboard` (Task 6)
- Produces:
  - `videos/tool/pointer.ts`: `keyLabel(key: string): string`, `installPointer(): void`, `movePointer(a: { x: number; y: number; ms: number }): void`,
    `clickRing(): void`, `showKey(label: string): void` (the last four are self-contained page functions)
  - `videos/tool/director.ts`: `class VideoDirector implements Director` with `startRecording(): Promise<void>`,
    `afterAction(): Promise<void>`, `stopRecording(): Promise<{ study: WindowLog; display: WindowLog | null }>`
  - `videos/tool/record.ts`: `recordVideo(info: VideoInfo, script: VideoScript, o?: { dir?: string }): Promise<{ log: RecordingLog; overruns: string[] }>`
    (no command-line code: that is `cli-record.ts`)

- [ ] **Step 1: Write the failing pointer test**

`tests/videos/pointer.test.ts`:

```ts
// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { clickRing, installPointer, keyLabel, movePointer, showKey } from '../../videos/tool/pointer'

afterEach(() => document.body.replaceChildren())

describe('the recording pointer', () => {
  it('names keys the way viewers know them', () => {
    expect(keyLabel('n')).toBe('N')
    expect(keyLabel('PageDown')).toBe('Page Down')
    expect(keyLabel('PageUp')).toBe('Page Up')
    expect(keyLabel('Control+Enter')).toBe('Ctrl+Enter')
    expect(keyLabel('Escape')).toBe('Esc')
    expect(keyLabel('ArrowDown')).toBe('↓')
  })

  it('draws an arrow that ignores the mouse, once, on top of everything', () => {
    installPointer()
    installPointer()
    const arrows = document.querySelectorAll('#video-pointer')
    expect(arrows.length).toBe(1)
    const el = arrows[0] as HTMLElement
    expect(el.style.pointerEvents).toBe('none')
    expect(el.style.zIndex).toBe('2147483647')
  })

  it('glides the arrow to a point', () => {
    installPointer()
    movePointer({ x: 300, y: 200, ms: 450 })
    const el = document.getElementById('video-pointer')!
    expect(el.style.transform).toBe('translate(300px, 200px)')
    expect(el.style.transition).toContain('450ms')
  })

  it('exists only in the recording tool, never in the app', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
    for (const f of files('src')) expect(readFileSync(f, 'utf8')).not.toContain('video-pointer')
  })

  it('shows a click ring and a key label', () => {
    installPointer()
    clickRing()
    expect(document.querySelector('.video-pointer__ring')).not.toBeNull()
    showKey('Page Down')
    expect(document.getElementById('video-pointer-key')!.textContent).toBe('Page Down')
  })
})
```

Run: `npx vitest run tests/videos/pointer.test.ts` — Expected: FAIL.

- [ ] **Step 2: Write `videos/tool/pointer.ts`**

The page functions are passed to Playwright's `page.evaluate`, which sends their source text to the page: each must be
self-contained (no imports, no helpers from this module, no outer variables).

```ts
const KEY_NAMES: Record<string, string> = {
  PageDown: 'Page Down',
  PageUp: 'Page Up',
  Escape: 'Esc',
  Control: 'Ctrl',
  ArrowDown: '↓',
  ArrowUp: '↑',
  ArrowLeft: '←',
  ArrowRight: '→',
  ' ': 'Space',
}

/** "Control+Enter" -> "Ctrl+Enter", "n" -> "N". */
export function keyLabel(key: string): string {
  return key
    .split('+')
    .map(k => KEY_NAMES[k] ?? (k.length === 1 ? k.toUpperCase() : k))
    .join('+')
}

/** Adds the arrow (and its styles) to the page, once. */
export function installPointer(): void {
  if (document.getElementById('video-pointer')) return
  const style = document.createElement('style')
  style.textContent = `
    #video-pointer { position: fixed; left: 0; top: 0; width: 28px; height: 28px; margin: -2px 0 0 -2px;
      filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); }
    .video-pointer__ring { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
      border: 3px solid rgba(255, 200, 40, .95); pointer-events: none; z-index: 2147483646;
      animation: video-ring .5s ease-out forwards; }
    @keyframes video-ring { from { transform: scale(.4); opacity: 1 } to { transform: scale(1.3); opacity: 0 } }
    #video-pointer-key { position: fixed; right: 24px; top: 24px; padding: 8px 16px; border-radius: 8px;
      background: rgba(20,20,20,.85); color: #fff; font: 600 26px 'Segoe UI', sans-serif; pointer-events: none;
      z-index: 2147483647; opacity: 0; transition: opacity .2s; }
  `
  document.head.appendChild(style)
  const el = document.createElement('div')
  el.id = 'video-pointer'
  el.style.pointerEvents = 'none'
  el.style.zIndex = '2147483647'
  el.style.transform = 'translate(960px, 540px)'
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M3 2 L3 20 L8 15.5 L11.5 22.5 L14.5 21 L11 14 L18 14 Z" ' +
    'fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  document.body.appendChild(el)
  const key = document.createElement('div')
  key.id = 'video-pointer-key'
  document.body.appendChild(key)
}

export function movePointer(a: { x: number; y: number; ms: number }): void {
  const el = document.getElementById('video-pointer')
  if (!el) return
  el.style.transition = `transform ${a.ms}ms cubic-bezier(.4, 0, .2, 1)`
  el.style.transform = `translate(${a.x}px, ${a.y}px)`
}

/** A ring that grows and fades where the arrow is. */
export function clickRing(): void {
  const el = document.getElementById('video-pointer')
  if (!el) return
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform)
  const ring = document.createElement('div')
  ring.className = 'video-pointer__ring'
  ring.style.left = `${m ? m[1] : 0}px`
  ring.style.top = `${m ? m[2] : 0}px`
  document.body.appendChild(ring)
  setTimeout(() => ring.remove(), 600)
}

/** Shows which key was pressed, top right, for a moment. */
export function showKey(label: string): void {
  const el = document.getElementById('video-pointer-key')
  if (!el) return
  el.textContent = label
  el.style.opacity = '1'
  const w = window as unknown as { __videoKeyTimer?: number }
  clearTimeout(w.__videoKeyTimer)
  w.__videoKeyTimer = window.setTimeout(() => (el.style.opacity = '0'), 1200)
}
```

Run the test — Expected: PASS.

- [ ] **Step 3: Write `videos/tool/director.ts`**

```ts
import { join } from 'node:path'
import type { Locator } from '@playwright/test'
import { setClipboard, stubDialogs } from '../../e2e/support/standIns'
import { displayWindow, placeDisplay, type VideoApp } from './app'
import { openRecorder, startCapture, stopCapture } from './capture'
import type { Director, Target, WindowLog } from './model'
import { clickRing, installPointer, keyLabel, movePointer, showKey } from './pointer'

/** Pacing, in milliseconds. */
export const GLIDE_MS = 450
export const SETTLE_MS = 250
export const AFTER_MS = 350
export const TYPE_DELAY_MS = 70

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class VideoDirector implements Director {
  private recorder: Awaited<ReturnType<typeof openRecorder>> | null = null
  private study: WindowLog | null = null
  private display: WindowLog | null = null
  private displayStarting: Promise<void> | null = null

  constructor(
    private readonly v: VideoApp,
    /** The video's recordings folder. */
    private readonly dir: string,
  ) {}

  get app() {
    return this.v.app
  }
  get page() {
    return this.v.page
  }
  get work() {
    return this.v.work
  }

  private locate(t: Target): Locator {
    return typeof t === 'string' ? this.page.getByRole('button', { name: t, exact: true }) : t
  }

  private async glideTo(t: Target): Promise<{ x: number; y: number }> {
    const loc = this.locate(t)
    await loc.waitFor({ state: 'visible', timeout: 10_000 })
    await loc.scrollIntoViewIfNeeded()
    const box = await loc.boundingBox()
    if (!box) throw new Error(`Not on screen: ${loc}`)
    const p = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
    await this.page.evaluate(movePointer, { ...p, ms: GLIDE_MS })
    await this.page.mouse.move(p.x, p.y)
    await sleep(GLIDE_MS + SETTLE_MS)
    return p
  }

  async point(t: Target): Promise<void> {
    await this.glideTo(t)
    await this.afterAction()
  }

  async click(t: Target, o: { right?: boolean; double?: boolean } = {}): Promise<void> {
    await this.glideTo(t)
    await this.page.evaluate(clickRing)
    const loc = this.locate(t)
    if (o.double) await loc.dblclick()
    else await loc.click({ button: o.right ? 'right' : 'left' })
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async type(t: Target, text: string, o: { enter?: boolean } = {}): Promise<void> {
    await this.click(t)
    const loc = this.locate(t)
    await loc.fill('')
    await loc.pressSequentially(text, { delay: TYPE_DELAY_MS })
    await sleep(AFTER_MS)
    if (o.enter) await this.press('Enter')
    await this.afterAction()
  }

  async press(key: string): Promise<void> {
    await this.page.evaluate(showKey, keyLabel(key))
    await sleep(SETTLE_MS)
    await this.page.keyboard.press(key)
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async drag(from: Target, to: Target): Promise<void> {
    const a = await this.glideTo(from)
    await this.page.mouse.down()
    const b = await (async () => {
      const box = await this.locate(to).boundingBox()
      if (!box) throw new Error(`Not on screen: ${this.locate(to)}`)
      return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
    })()
    await this.page.evaluate(movePointer, { ...b, ms: GLIDE_MS * 2 })
    await this.page.mouse.move(b.x, b.y, { steps: Math.max(10, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 20)) })
    await sleep(SETTLE_MS)
    await this.page.mouse.up()
    await sleep(AFTER_MS)
    await this.afterAction()
  }

  async pause(ms: number): Promise<void> {
    await sleep(ms)
  }

  stubDialogs(o: { open?: string | null; save?: string | null }): Promise<void> {
    return stubDialogs(this.app, o)
  }

  setClipboard(text: string): Promise<void> {
    return setClipboard(this.app, text)
  }

  /** Installs the pointer and starts recording the study window (and the display, if it is open). */
  async startRecording(): Promise<void> {
    await this.page.evaluate(installPointer)
    this.recorder = await openRecorder(this.app)
    const s = await startCapture(this.app, this.recorder, 'study', join(this.dir, 'study.webm'))
    this.study = { file: 'study.webm', t0: s.t0, stoppedAt: null, content: s.content, scale: s.scale }
    await this.afterAction()
  }

  /** Called after every action: starts recording the display window as soon as it appears. */
  async afterAction(): Promise<void> {
    if (!this.recorder || this.display || this.displayStarting) return
    if (!(await displayWindow(this.v))) return
    this.displayStarting = (async () => {
      await placeDisplay(this.v)
      const d = await startCapture(this.app, this.recorder!, 'display', join(this.dir, 'display.webm'))
      this.display = { file: 'display.webm', t0: d.t0, stoppedAt: null, content: d.content, scale: d.scale }
    })()
    await this.displayStarting
  }

  async stopRecording(): Promise<{ study: WindowLog; display: WindowLog | null }> {
    if (!this.recorder || !this.study) throw new Error('Not recording.')
    if (this.display) this.display.stoppedAt = (await stopCapture(this.recorder, 'display')).stoppedAt
    this.study.stoppedAt = (await stopCapture(this.recorder, 'study')).stoppedAt
    return { study: this.study, display: this.display }
  }
}
```

(Implementer: the display window takes a moment to appear after Present; scripts that click Present then need the
display immediately should `await d.pause(800)` first, which lets the next action's `afterAction` pick it up. If the
recording shows the display starting late, also poll for the display window for up to 2 s inside `afterAction` when the
last action was a click.)

- [ ] **Step 4: Write `videos/tool/record.ts`**

```ts
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sceneId, videoId, type VideoInfo } from '../list'
import { launchVideoApp, ROOT } from './app'
import { prepareAudio } from './audio'
import { VideoDirector } from './director'
import type { RecordingLog, SceneLog, VideoScript } from './model'
import { holdUntil, narrationSeconds } from './timing'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Records one video: the study window (and the display while it is open) plus a log of scene times. */
export async function recordVideo(info: VideoInfo, script: VideoScript, o: { dir?: string } = {}) {
  const id = videoId(info)
  const dir = o.dir ?? join(ROOT, 'videos', 'recordings', id)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const ids = script.scenes.map((_, i) => sceneId(info, i))
  const audio = prepareAudio(join(ROOT, 'videos', 'audio'), join(dir, 'audio'), ids)
  const v = await launchVideoApp()
  const d = new VideoDirector(v, dir)
  const scenes: SceneLog[] = []
  const overruns: string[] = []
  try {
    if (script.setup) await script.setup(d)
    await d.startRecording()
    await sleep(500)
    for (const [i, scene] of script.scenes.entries()) {
      const start = Date.now()
      try {
        await scene.run?.(d)
      } catch (e) {
        throw new Error(`${ids[i]}: ${e instanceof Error ? e.message.split('\n')[0] : e}`)
      }
      const actionsEnd = Date.now()
      const { until, overrun } = holdUntil(start, actionsEnd, narrationSeconds(scene.narration, audio.get(ids[i])?.seconds ?? null))
      if (overrun) overruns.push(ids[i])
      await sleep(until - Date.now())
      scenes.push({ id: ids[i], start, actionsEnd, end: Date.now(), tv: scene.tv ?? false })
    }
    const windows = await d.stopRecording()
    const log: RecordingLog = { video: id, recordedAt: new Date().toISOString(), ...windows, scenes }
    writeFileSync(join(dir, 'log.json'), JSON.stringify(log, null, 2))
    return { log, overruns }
  } finally {
    await v.close()
  }
}

```

Write `videos/tool/cli-record.ts` (the command line; kept out of `record.ts` because esbuild bundles `record.ts` into
`check.ts` too, where it must not run):

```ts
import { findVideo, VIDEOS, videoId } from '../list'
import { SCRIPTS } from '../scripts'
import { requireTools } from './ffmpeg'
import { recordVideo } from './record'

async function main(): Promise<void> {
  requireTools()
  const args = process.argv.slice(2)
  const list = args.length > 0 ? args.map(a => findVideo(a) ?? a) : VIDEOS.filter(v => SCRIPTS[videoId(v)])
  let failed = 0
  for (const item of list) {
    if (typeof item === 'string') {
      console.error(`No video "${item}". Use a number from 0 to 15.`)
      failed++
      continue
    }
    const script = SCRIPTS[videoId(item)]
    if (!script) {
      console.error(`${videoId(item)}: no script yet.`)
      failed++
      continue
    }
    console.log(`Recording ${videoId(item)}…`)
    try {
      const { overruns } = await recordVideo(item, script)
      if (overruns.length > 0) console.warn(`  Actions run longer than the narration in: ${overruns.join(', ')}`)
      console.log(`  Done.`)
    } catch (e) {
      console.error(`  ${videoId(item)} failed at ${e instanceof Error ? e.message : e}`)
      failed++
    }
  }
  if (failed > 0) process.exit(1)
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
```

In `package.json` `scripts`:

```json
    "videos:record": "electron-vite build && esbuild videos/tool/cli-record.ts --bundle --platform=node --format=cjs --external:@playwright/test --outfile=out/videos-record.cjs && node out/videos-record.cjs",
```

- [ ] **Step 5: Extend the check to record a short script through the director**

In `videos/tool/check.ts`, keep the capture check from Task 6 as the first part, then add a second part: record this test
script with `recordVideo` into `videos/recordings/check-video` and check its `log.json`:

```ts
import { readFileSync } from 'node:fs'
import { recordVideo } from './record'
import type { RecordingLog, VideoScript } from './model'

const CHECK_INFO = { number: 99, slug: 'check', title: 'Recording check', target: '', topics: [] }
const CHECK_SCRIPT: VideoScript = {
  scenes: [
    {
      narration: 'Type a reference in the verse box and press Enter.',
      run: async d => d.type(d.page.getByPlaceholder('e.g. jn 3:16, mk 3:1-3, ps 23'), 'ps 23', { enter: true }),
    },
    {
      narration: 'Click Present, and the monitor or projector shows the passage.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(800)
        await d.press('n')
      },
    },
  ],
}

// in main(), after the capture check:
const dir2 = join(ROOT, 'videos', 'recordings', 'check-video')
const { log, overruns } = await recordVideo(CHECK_INFO, CHECK_SCRIPT, { dir: dir2 })
const saved = JSON.parse(readFileSync(join(dir2, 'log.json'), 'utf8')) as RecordingLog
if (saved.scenes.length !== 2 || !saved.display) throw new Error('The check video did not record both scenes and the display.')
if (saved.scenes[0].end - saved.scenes[0].start < 3000) throw new Error('Scene 1 was not held for its narration.')
console.log(`Director check passed (overruns: ${overruns.join(', ') || 'none'}).`, log.scenes.map(s => `${s.id} ${(s.end - s.start) / 1000}s`))
```

(The `press('n')` in scene 2 exercises a key label; with no lesson open it does nothing in the app.) Run the capture
check's `launchVideoApp()` session to completion (closed in its `finally`) before calling `recordVideo`, which launches
its own.

- [ ] **Step 6: Run the check and watch it**

Run: `npm run videos:check`. Expected: both parts pass. While it runs, watch the app: the arrow glides to the verse box
and to Present, a ring pulses on each click, and an "N" label appears top right. Extract a frame from
`videos/recordings/check-video/study.webm` around the Present click
(`ffmpeg -ss 6 -i videos/recordings/check-video/study.webm -frames:v 1 videos/recordings/check-video/frame.png`) and Read
it: the arrow is in the frame.

- [ ] **Step 7: Run all tests and typecheck**

Run: `npm test`, `npm run typecheck` — Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add videos/tool/pointer.ts videos/tool/director.ts videos/tool/record.ts videos/tool/cli-record.ts videos/tool/check.ts package.json tests/videos/pointer.test.ts
git commit -m "feat(videos): visible pointer, director and recording a video scene by scene"
```

---

### Task 8: Assembling the finished videos

**Files:**
- Create: `videos/tool/assemble.ts`, `videos/tool/titleCard.ts`, `videos/tool/build.ts`, `videos/tool/cli-build.ts`
- Modify: `videos/tool/check.ts` (build the check video and check it), `package.json` (scripts `videos:build`, `videos`),
  `videos/README.md` (outputs)
- Test: `tests/videos/assemble.test.ts`, `tests/videos/titleCard.test.ts`

**Interfaces:**
- Consumes: `RecordingLog`, `SceneLog`, `VideoScript` (Task 1); `cutScene`, `narrationSeconds` (Task 1); `sceneCues`,
  `toVtt`, `toSrt`, `Cue` (Task 1); `prepareAudio` (Task 2); `ffmpeg`, `probeVideo`, `requireTools` (Task 2);
  `contentCrop`, `Rect` (Task 6); `VideoEntry` (Task 3); `VIDEOS`, `findVideo`, `videoId`, `sceneId`, `pad2` (Task 1);
  `SCRIPTS` (Task 2); `ROOT` (Task 6)
- Produces:
  - `videos/tool/assemble.ts`: `OUT`, `INSET`, `TITLE_SECONDS`, `FADE_SECONDS`, `ENCODE`, `interface Fade`, `fadePlan(tv: boolean[]): Fade[]`,
    `interface SceneJob`, `sceneArgs(job: SceneJob): string[]`, `titleArgs(png: string, out: string): string[]`,
    `concatList(files: string[]): string`, `displayFrom(scene: SceneLog, display: WindowLog | null): number`
  - `videos/tool/titleCard.ts`: `escapeXml`, `titleSvg(title: string, logoPng: Buffer): string`, `labelSvg(text?: string): string`,
    `renderPng(svg: string, out: string): void`
  - `videos/tool/build.ts`: `buildVideo(info: VideoInfo, script: VideoScript, o?: { recordings?: string; out?: string }): { entry: VideoEntry; bytes: number; overruns: string[] }`
  - `videos/out/catalog.json` (`{ "videos": VideoEntry[] }`, read by Task 3's `loadVideoCatalog`)

- [ ] **Step 1: Write the failing tests**

`tests/videos/assemble.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { concatList, displayFrom, fadePlan, sceneArgs, titleArgs } from '../../videos/tool/assemble'

const crop = { x: 7, y: 31, width: 1920, height: 1080 }

describe('assembling scenes', () => {
  it('fades the monitor inset in and out only where it starts and stops', () => {
    expect(fadePlan([false, true, true, false, true])).toEqual([
      { in: false, out: false },
      { in: true, out: false },
      { in: false, out: true },
      { in: false, out: false },
      { in: true, out: true },
    ])
  })

  it('finds where a scene starts in the display recording, and refuses a scene the display did not cover', () => {
    const display = { file: 'display.webm', t0: 20_000, stoppedAt: 40_000, content: { width: 1920, height: 1080 }, scale: 1 }
    const scene = { id: '13-04', start: 25_000, actionsEnd: 26_000, end: 30_000, tv: true }
    expect(displayFrom(scene, display)).toBe(5)
    expect(() => displayFrom({ ...scene, start: 19_000 }, display)).toThrow(/13-04/)
    expect(() => displayFrom({ ...scene, end: 41_000 }, display)).toThrow(/13-04/)
    expect(() => displayFrom(scene, null)).toThrow(/13-04/)
  })

  it('builds a silent scene without the monitor or projector: crop, scale, hold the last frame, silence', () => {
    const args = sceneArgs({
      study: { file: 's.webm', from: 1.5, crop },
      display: null,
      fade: { in: false, out: false },
      length: 6,
      recorded: 5,
      pad: 1,
      audio: null,
      label: 'label.png',
      out: 'out.mp4',
    })
    const s = args.join(' ')
    expect(s).toContain('-ss 1.5 -t 5 -i s.webm')
    expect(s).toContain('anullsrc=r=48000:cl=stereo')
    expect(s).toContain('crop=1920:1080:7:31,scale=1920:1080:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration=1')
    expect(s).toContain('-c:v libx264 -preset slow -crf 20 -tune animation -pix_fmt yuv420p -r 30')
    expect(s).toContain('-t 6')
    expect(args.at(-1)).toBe('out.mp4')
    expect(s).not.toContain('overlay')
  })

  it('adds the monitor inset with its label and fades, and the scene\'s audio', () => {
    const s = sceneArgs({
      study: { file: 's.webm', from: 10, crop },
      display: { file: 'd.webm', from: 4, crop },
      fade: { in: true, out: true },
      length: 8,
      recorded: 8,
      pad: 0,
      audio: '13-04.wav',
      label: 'label.png',
      out: 'out.mp4',
    }).join(' ')
    expect(s).toContain('-ss 4 -t 8 -i d.webm')
    expect(s).toContain('-loop 1 -t 8 -i label.png')
    expect(s).toContain('-i 13-04.wav')
    expect(s).toContain('scale=476:266')
    expect(s).toContain('pad=480:270:2:2:color=white')
    expect(s).toContain('fade=t=in:st=0:d=0.4:alpha=1')
    expect(s).toContain('fade=t=out:st=7.6:d=0.4:alpha=1')
    expect(s).toContain('overlay=x=1400:y=734')
    expect(s).toContain('apad')
  })

  it('makes the 2-second title clip with silence', () => {
    const s = titleArgs('title.png', 'title.mp4').join(' ')
    expect(s).toContain('-loop 1 -framerate 30 -t 2 -i title.png')
    expect(s).toContain('anullsrc=r=48000:cl=stereo')
  })

  it('lists clips for ffmpeg\'s concat, with forward slashes and quotes escaped', () => {
    expect(concatList(['C:\\v\\title.mp4', "C:\\v\\it's.mp4"])).toBe("file 'C:/v/title.mp4'\nfile 'C:/v/it'\\''s.mp4'\n")
  })
})
```

`tests/videos/titleCard.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { escapeXml, labelSvg, titleSvg } from '../../videos/tool/titleCard'

describe('title card and label', () => {
  it('escapes text for SVG', () => {
    expect(escapeXml('Saving, printing & "exporting" <now>')).toBe('Saving, printing &amp; &quot;exporting&quot; &lt;now&gt;')
  })

  it('draws the title and the logo on a 1920×1080 card', () => {
    const svg = titleSvg('Lessons 3: teaching from a lesson', Buffer.from('PNG'))
    expect(svg).toContain('width="1920" height="1080"')
    expect(svg).toContain('Lessons 3: teaching from a lesson')
    expect(svg).toContain('Bible Display')
    expect(svg).toContain(`data:image/png;base64,${Buffer.from('PNG').toString('base64')}`)
  })

  it('draws the "On the monitor or projector" label at the inset\'s width', () => {
    const svg = labelSvg()
    expect(svg).toContain('width="480" height="36"')
    expect(svg).toContain('On the monitor or projector')
  })
})
```

Run: `npx vitest run tests/videos/assemble.test.ts tests/videos/titleCard.test.ts` — Expected: FAIL.

- [ ] **Step 2: Write `videos/tool/assemble.ts`**

```ts
import type { Rect } from './layout'
import type { SceneLog, WindowLog } from './model'

export const OUT = { width: 1920, height: 1080, fps: 30 }
/** The "On the monitor or projector" inset: 480×270 including a 2 px border, a 36 px label above it, 40 px from the frame's edges. */
export const INSET = { width: 480, height: 270, border: 2, label: 36, margin: 40 }
export const TITLE_SECONDS = 2
export const FADE_SECONDS = 0.4
export const ENCODE = [
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-r', String(OUT.fps),
  '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
]
const SILENCE = ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']

export interface Fade {
  in: boolean
  out: boolean
}

/** The inset fades in where it starts and out where it stops, not between two scenes that both show it. */
export function fadePlan(tv: boolean[]): Fade[] {
  return tv.map((on, i) => ({ in: on && !tv[i - 1], out: on && !tv[i + 1] }))
}

/** Where the scene starts in the display recording, in seconds; throws when the display was not recorded for all of it. */
export function displayFrom(scene: SceneLog, display: WindowLog | null): number {
  if (!display || scene.start < display.t0 || (display.stoppedAt !== null && scene.end > display.stoppedAt)) {
    throw new Error(`Scene ${scene.id} shows the monitor or projector, but the display window was not being recorded for all of it.`)
  }
  return (scene.start - display.t0) / 1000
}

export interface SceneJob {
  study: { file: string; from: number; crop: Rect }
  display: { file: string; from: number; crop: Rect } | null
  fade: Fade
  /** The scene's length in the video, the part of the recording used, and the last frame's hold after it. */
  length: number
  recorded: number
  pad: number
  /** The trimmed WAV, or null for silence. */
  audio: string | null
  /** The "On the monitor or projector" label picture. */
  label: string
  out: string
}

const n = (x: number) => String(Math.round(x * 1000) / 1000)
const cropScale = (c: Rect, w: number, h: number) => `fps=${OUT.fps},crop=${c.width}:${c.height}:${c.x}:${c.y},scale=${w}:${h}:flags=lanczos,setsar=1`

export function sceneArgs(j: SceneJob): string[] {
  const args = ['-ss', n(j.study.from), '-t', n(j.recorded), '-i', j.study.file]
  const base = `[0:v]${cropScale(j.study.crop, OUT.width, OUT.height)},tpad=stop_mode=clone:stop_duration=${n(j.pad)}`
  let filter: string
  let audioInput: number
  if (j.display) {
    args.push('-ss', n(j.display.from), '-t', n(j.recorded), '-i', j.display.file, '-loop', '1', '-t', n(j.length), '-i', j.label)
    const b = INSET.border
    const inner = cropScale(j.display.crop, INSET.width - 2 * b, INSET.height - 2 * b)
    const fades = [
      j.fade.in ? `fade=t=in:st=0:d=${FADE_SECONDS}:alpha=1` : null,
      j.fade.out ? `fade=t=out:st=${n(j.length - FADE_SECONDS)}:d=${FADE_SECONDS}:alpha=1` : null,
    ].filter(Boolean)
    const x = OUT.width - INSET.width - INSET.margin
    const y = OUT.height - INSET.height - INSET.label - INSET.margin
    filter = [
      `${base}[base]`,
      `[1:v]${inner},pad=${INSET.width}:${INSET.height}:${b}:${b}:color=white,tpad=stop_mode=clone:stop_duration=${n(j.pad)},` +
        `format=yuva420p,pad=${INSET.width}:${INSET.height + INSET.label}:0:${INSET.label}:color=black@0[ins]`,
      `[2:v]format=yuva420p[lbl]`,
      `[ins][lbl]overlay=0:0:format=auto${fades.length > 0 ? `,${fades.join(',')}` : ''}[tv]`,
      `[base][tv]overlay=x=${x}:y=${y}:format=auto,format=yuv420p[v]`,
    ].join(';')
    audioInput = 3
  } else {
    filter = `${base},format=yuv420p[v]`
    audioInput = 1
  }
  if (j.audio) args.push('-i', j.audio)
  else args.push(...SILENCE)
  return [
    ...args,
    '-filter_complex', filter,
    '-map', '[v]', '-map', `${audioInput}:a`, '-af', 'apad',
    '-t', n(j.length),
    ...ENCODE,
    '-movflags', '+faststart',
    j.out,
  ]
}

export function titleArgs(png: string, out: string): string[] {
  return [
    '-loop', '1', '-framerate', String(OUT.fps), '-t', String(TITLE_SECONDS), '-i', png,
    ...SILENCE,
    '-map', '0:v', '-map', '1:a', '-t', String(TITLE_SECONDS),
    '-vf', `scale=${OUT.width}:${OUT.height},format=yuv420p`,
    ...ENCODE,
    '-movflags', '+faststart',
    out,
  ]
}

/** The list file for ffmpeg's concat demuxer. */
export function concatList(files: string[]): string {
  return files.map(f => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\n`).join('')
}
```

(The test expects `overlay=x=1400:y=734`: 1920 − 480 − 40 = 1400 and 1080 − 270 − 36 − 40 = 734.)

- [ ] **Step 3: Write `videos/tool/titleCard.ts`**

```ts
import { writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** The 2-second opening card: the logo, "Bible Display" and the video's title. */
export function titleSvg(title: string, logoPng: Buffer): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="#1c2433"/>
  <image href="data:image/png;base64,${logoPng.toString('base64')}" x="880" y="250" width="160" height="160"/>
  <text x="960" y="500" text-anchor="middle" font-family="Segoe UI" font-size="44" fill="#9fb3d1">Bible Display</text>
  <text x="960" y="610" text-anchor="middle" font-family="Segoe UI" font-weight="600" font-size="72" fill="#ffffff">${escapeXml(title)}</text>
</svg>`
}

/** The small label above the "On the monitor or projector" inset. */
export function labelSvg(text = 'On the monitor or projector'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="36" viewBox="0 0 480 36">
  <rect x="0" y="4" width="150" height="32" rx="6" fill="#000000" fill-opacity="0.75"/>
  <text x="75" y="27" text-anchor="middle" font-family="Segoe UI" font-weight="600" font-size="20" fill="#ffffff">${escapeXml(text)}</text>
</svg>`
}

export function renderPng(svg: string, out: string): void {
  const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Segoe UI' } }).render().asPng()
  writeFileSync(out, png)
}
```

Run the Step 1 tests — Expected: PASS.

- [ ] **Step 4: Write `videos/tool/build.ts`**

```ts
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { VideoEntry } from '../../src/shared/videos'
import { pad2, sceneId, videoId, type VideoInfo } from '../list'
import { ROOT } from './app'
import { concatList, displayFrom, fadePlan, sceneArgs, TITLE_SECONDS, titleArgs } from './assemble'
import { prepareAudio } from './audio'
import { sceneCues, toSrt, toVtt, type Cue } from './captions'
import { ffmpeg, probeVideo } from './ffmpeg'
import { contentCrop } from './layout'
import type { RecordingLog, VideoScript } from './model'
import { cutScene, narrationSeconds } from './timing'
import { labelSvg, renderPng, titleSvg } from './titleCard'

/** Builds one video from its recording and the audio in videos/audio: scene clips, the finished MP4 and captions. */
export function buildVideo(info: VideoInfo, script: VideoScript, o: { recordings?: string; out?: string } = {}) {
  const id = videoId(info)
  const rec = o.recordings ?? join(ROOT, 'videos', 'recordings', id)
  const out = o.out ?? join(ROOT, 'videos', 'out')
  const logFile = join(rec, 'log.json')
  if (!existsSync(logFile)) throw new Error(`${id} has not been recorded yet: npm run videos:record -- ${info.number}`)
  const log = JSON.parse(readFileSync(logFile, 'utf8')) as RecordingLog
  if (log.scenes.length !== script.scenes.length) {
    throw new Error(`${id}: the script has ${script.scenes.length} scenes but the recording has ${log.scenes.length}; record it again.`)
  }
  const scenesDir = join(out, 'scenes', pad2(info.number))
  mkdirSync(scenesDir, { recursive: true })
  const ids = script.scenes.map((_, i) => sceneId(info, i))
  const audio = prepareAudio(join(ROOT, 'videos', 'audio'), join(rec, 'audio'), ids)
  const studyFile = join(rec, log.study.file)
  const studyCrop = contentCrop(probeVideo(studyFile), log.study.content, log.study.scale)
  const displayFile = log.display ? join(rec, log.display.file) : null
  const displayCrop = log.display && displayFile ? contentCrop(probeVideo(displayFile), log.display.content, log.display.scale) : null
  const label = join(rec, 'label.png')
  renderPng(labelSvg(), label)
  const fades = fadePlan(log.scenes.map(s => s.tv))
  const clips: string[] = []
  const cues: Cue[] = []
  const overruns: string[] = []
  let t = TITLE_SECONDS
  for (const [i, scene] of log.scenes.entries()) {
    const narration = script.scenes[i].narration
    const a = audio.get(ids[i]) ?? null
    const cut = cutScene(scene, log.study.t0, narrationSeconds(narration, a?.seconds ?? null))
    if (cut.overrun) overruns.push(ids[i])
    const clip = join(scenesDir, `${ids[i]}.mp4`)
    ffmpeg(
      sceneArgs({
        study: { file: studyFile, from: cut.from, crop: studyCrop },
        display: scene.tv && displayFile && displayCrop ? { file: displayFile, from: displayFrom(scene, log.display), crop: displayCrop } : null,
        fade: fades[i],
        length: cut.length,
        recorded: cut.recorded,
        pad: cut.pad,
        audio: a?.file ?? null,
        label,
        out: clip,
      }),
    )
    const own = sceneCues(narration, 0, cut.length)
    writeFileSync(join(scenesDir, `${ids[i]}.vtt`), toVtt(own))
    writeFileSync(join(scenesDir, `${ids[i]}.srt`), toSrt(own))
    cues.push(...sceneCues(narration, t, cut.length))
    clips.push(clip)
    t += cut.length
  }
  const titlePng = join(rec, 'title.png')
  renderPng(titleSvg(info.title, readFileSync(join(ROOT, 'resources', 'icon.png'))), titlePng)
  const titleClip = join(rec, 'title.mp4')
  ffmpeg(titleArgs(titlePng, titleClip))
  const list = join(rec, 'concat.txt')
  writeFileSync(list, concatList([titleClip, ...clips]))
  const mp4 = join(out, `${id}.mp4`)
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', mp4])
  writeFileSync(join(out, `${id}.vtt`), toVtt(cues))
  writeFileSync(join(out, `${id}.srt`), toSrt(cues))
  const entry: VideoEntry = { id, number: info.number, title: info.title, seconds: Math.round(t * 10) / 10, topics: info.topics }
  return { entry, bytes: statSync(mp4).size, overruns }
}
```

Write `videos/tool/cli-build.ts` (the command line, kept apart for the same reason as `cli-record.ts`):

```ts
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { VideoEntry } from '../../src/shared/videos'
import { findVideo, VIDEOS, videoId } from '../list'
import { SCRIPTS } from '../scripts'
import { ROOT } from './app'
import { buildVideo } from './build'
import { requireTools } from './ffmpeg'

const SIZE_WARNING = 400 * 1024 * 1024

/** Adds or replaces entries in videos/out/catalog.json, keeping the others. */
function updateCatalog(out: string, entries: VideoEntry[]): void {
  const file = join(out, 'catalog.json')
  const old = existsSync(file) ? ((JSON.parse(readFileSync(file, 'utf8')) as { videos: VideoEntry[] }).videos ?? []) : []
  const byId = new Map([...old, ...entries].map(e => [e.id, e]))
  const videos = [...byId.values()].sort((a, b) => a.number - b.number)
  writeFileSync(file, `${JSON.stringify({ videos }, null, 2)}\n`)
}

function main(): void {
  requireTools()
  const out = join(ROOT, 'videos', 'out')
  const args = process.argv.slice(2)
  const list = args.length > 0
    ? args.map(a => findVideo(a) ?? a)
    : VIDEOS.filter(v => existsSync(join(ROOT, 'videos', 'recordings', videoId(v), 'log.json')))
  const built: VideoEntry[] = []
  let failed = 0
  for (const item of list) {
    if (typeof item === 'string' || !SCRIPTS[videoId(item)]) {
      console.error(`${typeof item === 'string' ? item : videoId(item)}: no such video or no script.`)
      failed++
      continue
    }
    try {
      console.log(`Building ${videoId(item)}…`)
      const r = buildVideo(item, SCRIPTS[videoId(item)])
      built.push(r.entry)
      console.log(`  ${r.entry.seconds} s, ${(r.bytes / 1024 / 1024).toFixed(1)} MB`)
      if (r.overruns.length > 0) console.warn(`  Actions run longer than the narration in: ${r.overruns.join(', ')}`)
    } catch (e) {
      console.error(`  ${e instanceof Error ? e.message : e}`)
      failed++
    }
  }
  mkdirSync(out, { recursive: true })
  if (built.length > 0) updateCatalog(out, built)
  const total = VIDEOS.map(v => join(out, `${videoId(v)}.mp4`)).filter(existsSync).reduce((n, f) => n + statSync(f).size, 0)
  console.log(`All finished videos together: ${(total / 1024 / 1024).toFixed(1)} MB`)
  if (total > SIZE_WARNING) console.warn('WARNING: over 400 MB; the installer will be large.')
  if (failed > 0) process.exit(1)
}

main()
```

In `package.json` `scripts`:

```json
    "videos:build": "esbuild videos/tool/cli-build.ts --bundle --platform=node --format=cjs --external:@playwright/test --external:@resvg/resvg-js --outfile=out/videos-build.cjs && node out/videos-build.cjs",
    "videos": "npm run videos:record && npm run videos:build",
```

Also add `--external:@resvg/resvg-js` to `videos:check` (Step 5 imports `buildVideo`).

`npm run videos -- 13` passes `13` only to `videos:record`; note in `videos/README.md` that to do one video both ways you
run `npm run videos:record -- 13` then `npm run videos:build -- 13`.

- [ ] **Step 5: Build the check video in `check.ts` and check the result**

After the director check in `videos/tool/check.ts`:

```ts
import { buildVideo } from './build'

const outDir = join(ROOT, 'videos', 'recordings', 'check-out')
const built = buildVideo(CHECK_INFO, CHECK_SCRIPT, { recordings: dir2, out: outDir })
const final = probeVideo(join(outDir, '99-check.mp4'))
if (final.width !== 1920 || final.height !== 1080 || !final.hasAudio) throw new Error(`The check video is ${final.width}×${final.height}, audio: ${final.hasAudio}`)
if (Math.abs(final.seconds - built.entry.seconds) > 0.3) throw new Error(`The check video is ${final.seconds} s; expected ${built.entry.seconds} s`)
console.log(`Build check passed: ${join(outDir, '99-check.mp4')} (${final.seconds.toFixed(1)} s). Watch it: title card, then two scenes, the monitor inset in the second.`)
```

(`buildVideo`'s `ROOT/videos/audio` has no `99-*` files, so the check video is silent, with captions.)

- [ ] **Step 6: Run the check and watch the check video**

Run: `npm run videos:check` — Expected: all three parts pass. Extract frames from
`videos/recordings/check-out/99-check.mp4` at 1 s (title card), 4 s (scene 1) and near the end (scene 2 with the inset:
`ffmpeg -sseof -1 -i … -frames:v 1 …`) and Read them: the title card shows the logo and "Recording check"; scene 2 shows
the "On the monitor or projector" inset bottom right with Psalm 23 in it. Read `99-check.vtt`: two cues per scene line up after 2 s.

- [ ] **Step 7: Update `videos/README.md` with the outputs, run all tests and typecheck**

Add an "Outputs" list (finished videos, captions, scene clips, catalog.json, and that `npm run dist` bundles `videos/out`).
Run: `npm test`, `npm run typecheck` — Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add videos/tool/assemble.ts videos/tool/titleCard.ts videos/tool/build.ts videos/tool/cli-build.ts videos/tool/check.ts videos/README.md package.json tests/videos/assemble.test.ts tests/videos/titleCard.test.ts
git commit -m "feat(videos): assemble scene clips, the monitor inset, captions and finished videos"
```

---

### Task 9: Pilot video 13, "Lessons 3: teaching from a lesson"

**Files:**
- Create: `videos/scripts/13-lessons-teach.ts`
- Modify: `videos/scripts/index.ts`, `videos/voiceover.md` (regenerated)

**Interfaces:**
- Consumes: `VideoScript`, `Director` (Task 1); `writeDemoLesson` (Task 6); `npm run videos:record`, `videos:build` (Tasks 7–8)
- Produces: `SCRIPTS['13-lessons-teach']`; the model for every other script (Tasks 10–12)

- [ ] **Step 1: Write the script**

`videos/scripts/13-lessons-teach.ts`:

```ts
import type { Director, VideoScript } from '../tool/model'
import { writeDemoLesson } from '../tool/demo'

const lists = (d: Director) => d.page.getByRole('region', { name: 'Lists' })
const step = (d: Director, n: number) => lists(d).locator('.lesson-step__open').nth(n - 1)
const strip = (d: Director) => d.page.locator('.lesson-strip')
const stop = (d: Director) => d.page.getByRole('toolbar', { name: 'Display' }).getByRole('button', { name: 'Stop' })

export const lessonsTeach: VideoScript = {
  async setup(d) {
    // Open the sample lesson before filming starts.
    await d.stubDialogs({ open: writeDemoLesson(d.work) })
    const head = lists(d).getByRole('button', { name: /Lists/ })
    if ((await head.getAttribute('aria-expanded')) === 'false') await head.click()
    await lists(d).getByRole('tab', { name: 'Lesson' }).click()
    await lists(d).getByRole('button', { name: 'Open', exact: true }).click()
    await step(d, 4).waitFor()
  },
  scenes: [
    {
      narration:
        'This video shows how to teach from a lesson: stepping through it with the keyboard or a clicker, with your notes in front of you.',
    },
    {
      narration: 'Here is a lesson called The Good Shepherd. Each line is one step: a passage, or a map. Click the first step to open it.',
      run: async d => {
        await d.point(lists(d).locator('.lesson__title'))
        await d.click(step(d, 1))
      },
    },
    {
      narration: 'The strip above the text shows where you are, step one of four, and your note for this step. Only you see it. It never goes to the monitor or projector.',
      run: async d => d.point(strip(d)),
    },
    {
      narration: 'Now click Present. The monitor or projector shows the step you are on.',
      tv: true,
      run: async d => {
        await d.click('Present ▶')
        await d.pause(800)
      },
    },
    {
      narration: 'Press N for the next step. The monitor or projector changes with you.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration: 'A map step opens the map, here Palestine in the time of Christ, and shows it on the monitor or projector too.',
      tv: true,
      run: async d => {
        await d.press('n')
        await d.pause(1500)
      },
    },
    {
      narration:
        'Press P to go back a step. Page Down and Page Up step through the lesson too, so a presentation clicker works: most clickers send those keys.',
      tv: true,
      run: async d => {
        await d.press('p')
        await d.pause(1200)
        await d.press('PageDown')
        await d.pause(1200)
        await d.press('PageDown')
        await d.pause(1200)
      },
    },
    {
      narration: 'Press B to blank the monitor or projector while you talk, and B again to bring it back.',
      tv: true,
      run: async d => {
        await d.press('b')
        await d.pause(1800)
        await d.press('b')
        await d.pause(800)
      },
    },
    {
      narration: 'When you are done, click Stop. You will find all of this in Help, under Lessons.',
      run: async d => d.click(stop(d)),
    },
  ],
}
```

Check every locator against the app before recording: `LessonList.tsx` (the Open button's name, `.lesson__title`,
`.lesson-step__open`), `LessonNoteStrip.tsx` (`.lesson-strip`, "Step 1 of 4"), and the Present button's text in
`PresentBar.tsx`. The narration must name buttons exactly as they read on screen; if "Present ▶" reads differently, change
both the locator and the narration. Check that the lesson's steps after loading are: Psalm 23, John 10:11-16, the map,
Luke 15:3-7 (so N, N reaches the map; P, Page Down, Page Down ends on Luke 15).

- [ ] **Step 2: Register it and regenerate the voice-over document**

`videos/scripts/index.ts`:

```ts
import type { VideoScript } from '../tool/model'
import { lessonsTeach } from './13-lessons-teach'

/** Each video's script, by video id (videos/list.ts). Videos with no entry have no script yet. */
export const SCRIPTS: Record<string, VideoScript> = {
  '13-lessons-teach': lessonsTeach,
}
```

Run: `npm run typecheck` (clean) and `npm run videos:voiceover`; `videos/voiceover.md` now has video 13's nine scenes.

- [ ] **Step 3: Record and build the pilot**

Run: `npm run videos:record -- 13` (about 1½ minutes; don't touch the mouse or keyboard), then
`npm run videos:build -- 13`. Expected: both succeed; any overrun scenes are listed (fix them by shortening the pauses in
that scene, then record again).

- [ ] **Step 4: Check the pilot**

- Extract one frame per scene (the log in `videos/recordings/13-lessons-teach/log.json` gives scene times; or step through
  `videos/out/scenes/13/13-0N.mp4` with `-sseof -0.5`) and Read them: the pointer is visible at each action, the note strip
  shows "Step 1 of 4" in scene 3, the inset appears from scene 4 and shows the passage, then the map in scene 6, then a
  blank monitor in scene 8, and is gone in scene 9.
- Run the app in development (`npm run dev`), open Help: the Videos section lists "Lessons 3: teaching from a lesson" with
  its length; the Lessons section has "▶ Watch how"; clicking it plays the video with captions; Esc closes the player and
  leaves Help open. (Stop the dev app afterwards: only the process you started.)

- [ ] **Step 5: Commit**

```bash
git add videos/scripts/13-lessons-teach.ts videos/scripts/index.ts videos/voiceover.md
git commit -m "feat(videos): pilot video 13, teaching from a lesson"
```

- [ ] **Step 6: Checkpoint — the user judges the pilot**

Stop here and ask the user to watch `videos\out\13-lessons-teach.mp4` (silent with captions until they record the voice)
and, if they like, record the nine audio files listed in `videos\voiceover.md` and run `npm run videos:build -- 13`.
Ask about look, pacing, pointer and the inset. Changes they ask for go into the tool before Task 10. This checkpoint is
required by the spec's order of work ("one pilot video for the user to judge look, pacing and pointer"); it is not a
progress check-in.

---

### Tasks 10–12: The other fifteen scripts

Each of these tasks writes scripts in the same form as `videos/scripts/13-lessons-teach.ts`, registers them in
`videos/scripts/index.ts`, regenerates `videos/voiceover.md`, records and builds each video, checks frames as in Task 9
Step 4, and commits. The scene lists below are the specification: each scene's narration covers the points given, in the
style of the Global Constraints, and its actions show them. The first scene of each video says in one line what it shows;
the last names the Help section. Before writing, read the Help section(s) for the video in `HelpPanel.tsx` and the
components involved, and use the exact labels on screen. Use only demo data (`videos/tool/demo.ts`; add demo files there
if a video needs one). Aim each video at its target length (the voice-over document's estimate is the check). Lengths
within ±30% of the target are fine.

The words-per-scene rule: a scene's narration is one to three short sentences (about 10–40 words). The actions must fit
within the narration (no overruns reported by `videos:record`); add `d.pause(...)` where the screen should rest.

#### Task 10: Videos 00–05

**Files:** Create `videos/scripts/00-overview.ts`, `01-first-start.ts`, `02-finding-verses.ts`, `03-searching.ts`,
`04-browsing.ts`, `05-reading.ts`; Modify `videos/scripts/index.ts`, `videos/voiceover.md`.

- [ ] **Step 1: 01 Installing and first start (1½ min)**, 5–6 scenes:
  1. What the video shows: the first start and where things are.
  2. After installing, Bible Display opens one window, the study window; the monitor or projector (second screen) shows only what you send.
     Action: point at the whole window title area.
  3. Find on the left (Browse, Search, Lists). Actions: point at each section's name.
  4. The middle is for reading; Study on the right has Strong's and cross-references. Actions: point at each.
  5. Click a section's name to fold it; « and » fold a whole column. Actions: click Search's name twice; click « then ».
  6. Dark and Light change this window only; Help is the ? Help button or F1. Actions: click Light, then Dark; point at ? Help.
- [ ] **Step 2: 02 Finding verses (2 min)**, 6–7 scenes: typing `jn 3:16` and Enter; a range `jn 1:3-5`; a whole chapter
  `ps 23`; a list in one chapter `jn 3:16, 18`; across chapters `jn 1:50-2:3`; to the end of a chapter `lk 1:18..` (check
  the exact forms in Help → Typing verses and use those); the selected passages listed above the text, click one to go to
  it, ✕ to remove it. Ends: Help → Typing verses.
- [ ] **Step 3: 03 Searching words and phrases (2 min)**, 6 scenes: open Search (Ctrl+F); search a word (`still waters`);
  results list, click one to open it; phrase vs. words options as they appear in the panel; the advanced search help
  (regex) exists for exact patterns, shown by opening it, not taught; Help → Search.
- [ ] **Step 4: 04 Browsing books and chapters (1½ min)**, 5 scenes: Browse lists Books, Chapters, Verses; click a book,
  a chapter, a verse; Ctrl+click adds verses, Shift+click selects a range; double-click a chapter (check its effect in
  Help → Browse); Help → Browse.
- [ ] **Step 5: 05 Reading (2 min)**, 6–7 scenes: Chapter view with the selected verses marked; Selected verses view;
  ‹ and › open the chapters before and after without changing the selection; click a verse number, Ctrl+click,
  Shift+click; Text style (open the dialog, change the size, close); Strong's: click a word to see its Strong's entry in
  Study (use a verse that has Strong's numbers); Help → Reading and Text style.
- [ ] **Step 6: 00 Overview (4–5 min)**, 14–18 scenes, written last in this task: what Bible Display is for (showing the
  King James Bible on a monitor or projector while you teach); one scene each, briefly, for finding verses, searching, browsing, reading,
  presenting (with the monitor inset), maps (inset), chapter audio, cross-references, highlights, lessons (build, chatbot,
  teach — inset when presenting), saving/printing/exporting, settings; the closing scene points to Help → Videos for the
  short videos on each subject. Reuse the actions of the topic videos in short form.
- [ ] **Step 7: Register, regenerate, record, build, check frames** for 00–05 (as Task 9 Steps 2–4; the dev-app check is
  needed once, at the end of Task 12).
- [ ] **Step 8: Commit**

```bash
git add videos/scripts/00-overview.ts videos/scripts/01-first-start.ts videos/scripts/02-finding-verses.ts videos/scripts/03-searching.ts videos/scripts/04-browsing.ts videos/scripts/05-reading.ts videos/scripts/index.ts videos/voiceover.md
git commit -m "feat(videos): scripts for videos 00-05"
```

#### Task 11: Videos 06–10

**Files:** Create `videos/scripts/06-presenting.ts`, `07-maps.ts`, `08-audio.ts`, `09-cross-references.ts`,
`10-highlights.ts`; Modify `videos/scripts/index.ts`, `videos/voiceover.md`, `videos/tool/demo.ts` (audio for 08).

- [ ] **Step 1: 06 Presenting on a monitor or projector (2½ min)**, 8–9 scenes, written for teachers and volunteers alike: Present opens
  the display on the second screen (the monitor or projector), full screen there (in the video it is a window: say "the monitor or projector"); the inset shows
  it; Show sends what you selected; Follow (ticked) sends what you open automatically, unticked lets you look ahead
  privately and send with Show or Ctrl+Enter; B blanks the monitor or projector (the logo shows) and B brings it back; text size on the monitor or projector
  (Ctrl + and Ctrl −, or the size control in the Display toolbar); scrolling the monitor or projector with Page Down/Up, arrows, Home/End;
  choosing which screen is the monitor or projector (the monitor menu: point at it, do not change it); Stop. Ends: Help → Presenting on a
  second monitor. All scenes after Present have `tv: true` until Stop.
- [ ] **Step 2: 07 Bible maps (2 min)**, 6–7 scenes: open the Maps section, filter by name, preview, Open; Whole map, zoom
  in, drag to move; the map opens beside the text in a tab; showing it on the monitor or projector (inset; check how a map is sent in Help →
  Maps); Esc brings the text forward again; Add to lesson exists (point at it, covered in the lessons videos); Help → Maps.
- [ ] **Step 3: 08 Chapter audio (1½ min)**, 5–6 scenes: the voice download is in Settings (point at the download button
  and say it downloads free LibriVox recordings once; do not click it); in setup, give the app the demo recording:
  `findDemoAudio(ROOT, documents)` with `documents` from `app.evaluate(({ app }) => app.getPath('documents'))`, copy it with
  `copyDemoAudio`, stub the folder dialog and call `bible.control.chooseAudioFolder('librivox')` through `d.page.evaluate`
  (check the API's name for that kind of folder in `src/shared/audio.ts`); if `findDemoAudio` returns null, throw
  `Error('Video 08 needs the LibriVox recording bible_052_kjv_64kb.mp3 in data/source/audio or Documents\\Bible Display Audio.')`;
  open Psalm 23; the play button in the audio bar plays the chapter, pause, Ctrl+Space; the verse follows along if the app
  shows that; Help → Listening to the Bible. Never use a non-public-domain recording.
- [ ] **Step 4: 09 Cross-references (1½ min)**, 5 scenes: open a verse (John 3:16); Study → Cross-references lists related
  verses, most votes first; click one to open it; add it to the selection or the lesson as the panel allows (check the
  panel's buttons); Help → Cross-references.
- [ ] **Step 5: 10 Highlights (1 min)**, 4 scenes: drag across words in the reading pane; the highlight toolbar; pick a
  colour; the highlight also shows on the monitor or projector when presenting (skip the monitor or projector if it does not); remove a highlight; Help →
  Highlight words. Use `d.drag(...)` over the words (locate word spans in `ReadingView.tsx`).
- [ ] **Step 6: Register, regenerate, record, build, check frames** for 06–10.
- [ ] **Step 7: Commit**

```bash
git add videos/scripts/06-presenting.ts videos/scripts/07-maps.ts videos/scripts/08-audio.ts videos/scripts/09-cross-references.ts videos/scripts/10-highlights.ts videos/scripts/index.ts videos/voiceover.md videos/tool/demo.ts
git commit -m "feat(videos): scripts for videos 06-10"
```

#### Task 12: Videos 11, 12, 14, 15

**Files:** Create `videos/scripts/11-lessons-build.ts`, `12-lessons-ai.ts`, `14-saving.ts`, `15-settings.ts`;
Modify `videos/scripts/index.ts`, `videos/voiceover.md`, `videos/tool/demo.ts` (the chatbot answer for 12).

- [ ] **Step 1: 11 Lessons 1: building a lesson (2½ min)**, 8–9 scenes: the Lesson tab in Lists (and Recent beside it);
  New, give it a title; open a passage and click Add to lesson (the reading pane's button); add a map step from a map tab;
  add a note to a step (right-click → Add note; Enter keeps it); drag a step to reorder; Delete removes a step; Save (stub
  the save dialog to `join(d.work, 'Easter Sunday.txt')`): a lesson is a plain text file you can share; Open; Help →
  Lessons and the Recent list.
- [ ] **Step 2: 12 Lessons 2: having a chatbot write one (2 min)**, 6–7 scenes: Copy AI prompt copies instructions for a
  chatbot (show the message the app gives); paste it into any chatbot and say what the lesson is about (say this, do not
  show a chatbot site); copy the chatbot's whole answer; Paste lesson reads it (set the stand-in clipboard first with a
  made-up answer in `demo.ts`, like the e2e `CHATBOT_ANSWER`: a short lesson with one deliberate bad step); steps the app
  could not read are marked so you can fix them (show the mark, fix or delete the step); check the lesson before teaching
  it: chatbots make mistakes; Help → Lessons. Also mention that the prompt setting can be turned off in Settings if your
  church prefers.
- [ ] **Step 3: 14 Saving, printing and exporting (1½ min)**, 5–6 scenes: Save verse list and Save verse text (stub the save
  dialog into `d.work`); Print (do not print: stub `printHtml` by pointing at the button and saying it opens the print
  dialog; never open a real print dialog); Export… for the whole Bible or a part, Large print, PDF or plain text (open the
  dialog and point at the choices; cancel); Help → Saving and printing, Exporting the Bible.
- [ ] **Step 4: 15 Settings and keyboard shortcuts (1½ min)**, 5–6 scenes: open Settings; walk the sections briefly (the
  lesson keys setting, the AI prompt setting, audio); close; the main shortcuts (F1 Help, Ctrl+F search, Ctrl+Enter send,
  B blank, N/P steps, Esc) shown with `d.press` so the key label appears; Help → Keyboard shortcuts and Settings.
- [ ] **Step 5: Register, regenerate, record, build, check frames** for 11, 12, 14 and 15.
- [ ] **Step 6: Check all videos in the app**

Run `npm run dev`; in Help, the Videos section lists all 16 in order with lengths; each topic's Watch how link plays the
right video; pick three videos and check captions show and Esc behaves (closes the player, then Help). Stop the dev app.

- [ ] **Step 7: Commit**

```bash
git add videos/scripts/11-lessons-build.ts videos/scripts/12-lessons-ai.ts videos/scripts/14-saving.ts videos/scripts/15-settings.ts videos/scripts/index.ts videos/voiceover.md videos/tool/demo.ts
git commit -m "feat(videos): scripts for videos 11, 12, 14 and 15"
```

---

### Task 13: Full run and hand-over

**Files:** Modify `videos/voiceover.md` (final), `videos/README.md` (anything learned)

- [ ] **Step 1: Record and build everything from scratch**

Run: `npm run videos` (all 16; roughly 45 minutes; don't touch the computer). Expected: no failures. If any scene
overruns, adjust that script and run that video again.

- [ ] **Step 2: Release check and sizes**

Run: `npm run check-videos` — Expected: `All 16 instruction videos are present.` Note the total size `videos:build`
printed; if it is over 400 MB, report it (do not change the encoding without the user).

- [ ] **Step 3: Full test suite**

Run: `npm test`, `npm run typecheck`, `npm run e2e` — Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add videos/voiceover.md videos/README.md
git commit -m "docs(videos): final voice-over script"
```

- [ ] **Step 5: Hand over to the user**

Tell the user: `videos\voiceover.md` lists every scene to record (file names and words); save the files in
`videos\audio\`; then `npm run videos:build` makes the narrated videos without recording the screen again; then they
review, and re-takes are one scene file at a time. The release with videos is a normal `npm run dist` after that.
