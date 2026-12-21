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

export type FinderOutcome =
  | {
      kind: 'finished' | 'stopped'
      found: number
      failed: string[]
      /** The verse times went to the settings folder, because the recordings folder could not be written to. */
      fallback: boolean
    }
  | { kind: 'error'; message: string }

const NO_FOLDER = "Your recordings folder can't be found. Check that the drive is plugged in, then click Find verse times again."
const NO_SPEECH = 'The speech tool could not run on this computer.'
const UNEXPECTED = 'Finding verse times stopped because of a problem. Click Find verse times to try again.'
/** This many chapters in a row from the start, all failing, means the tool itself does not run. */
const GIVE_UP_AFTER = 3

/** A run that ends with a plain sentence for the teacher. */
class Ended extends Error {}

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
    try {
      return await this.work()
    } catch (e) {
      if (e instanceof Ended) return { kind: 'error', message: e.message }
      console.error('Finding verse times failed:', e)
      return { kind: 'error', message: UNEXPECTED }
    } finally {
      this.current = null
      await rm(this.d.workDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  private async folderReadable(): Promise<boolean> {
    return readdir(this.d.folder).then(
      () => true,
      () => false,
    )
  }

  private async work(): Promise<FinderOutcome> {
    const now = this.d.now ?? Date.now
    const store = await VerseTimesStore.open(this.d.folder, this.d.fallbackFile)
    const todo: Todo[] = []
    try {
      const names = (await readdir(this.d.folder, { withFileTypes: true })).filter(e => e.isFile()).map(e => e.name)
      for (const [key, name] of scanRecordings(names).files) {
        const path = join(this.d.folder, name)
        const { size } = await stat(path)
        if (!store.fits(name, size, await fingerprint(path))) todo.push({ key, name, size })
      }
    } catch (e) {
      console.error('The recordings folder could not be read:', e)
      throw new Ended(NO_FOLDER)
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
        if (this.stopped) break // Stop came while this chapter was failing: it is not a failure to count
        if (!(await this.folderReadable())) throw new Ended(NO_FOLDER)
        failed.push(t.name)
        if (found === 0 && failed.length >= GIVE_UP_AFTER) throw new Ended(NO_SPEECH)
      }
      spentMs += now() - started
      bytesDone += t.size
      i++
    }
    return { kind: this.stopped ? 'stopped' : 'finished', found, failed, fallback: store.usedFallback }
  }
}
