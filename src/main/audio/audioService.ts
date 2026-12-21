import { dirname } from 'node:path'
import { normalizeAudioPrefs, type AudioPrefs, type AudioSource, type AudioState, type ChapterAudio, type DownloadState, type FinderState } from '../../shared/audio'
import type { LibrivoxList } from '../../shared/audioTimings'
import type { ChapterRef } from '../../shared/chapters'
import type { AudioLibrary } from './audioLibrary'
import type { InstallResult, InstalledPack } from './speechPack'
import type { FinderOutcome, FinderProgress } from './verseFinder'
import { removePartFiles, type DownloadOptions, type DownloadResult } from './librivoxDownload'

export interface AudioPrefsStore {
  getAudioPrefs(): AudioPrefs
  setAudioPrefs(prefs: AudioPrefs): void
}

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

export interface AudioServiceDeps {
  store: AudioPrefsStore
  library: AudioLibrary
  list: LibrivoxList
  /** Inside the user's Documents folder. */
  defaultLibrivoxFolder: string
  download(o: DownloadOptions): Promise<DownloadResult>
  /** Settings, folders or the download's outcome changed. */
  onState(state: AudioState): void
  /** The download moved on (about twice a second). */
  onProgress(download: DownloadState): void
  /** Finding verse times; without it the feature is not offered. */
  speech?: SpeechDeps
  /** The finder moved on (each chapter, or the download about twice a second). */
  onFinder?(finder: FinderState): void
}

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`

/** A settings change from the window. It may clear a folder, but folders are only set through the folder dialog. */
export function rendererAudioPatch(raw: unknown): Partial<AudioPrefs> {
  if (typeof raw !== 'object' || raw === null) return {}
  const patch = { ...(raw as Partial<AudioPrefs>) }
  for (const k of ['ownFolder', 'librivoxFolder'] as const) if (patch[k] !== null) delete patch[k]
  return patch
}

/** The audio settings, the two folders, and the LibriVox download. */
export class AudioService {
  private download: DownloadState = { kind: 'idle' }
  private abort: AbortController | null = null
  private job: Promise<void> | null = null
  private finder: FinderState = { kind: 'idle' }
  private finderJob: Promise<void> | null = null
  private finderRun: Finder | null = null
  private finderAbort: AbortController | null = null

  constructor(private readonly d: AudioServiceDeps) {}

  get running(): boolean {
    return this.job !== null || this.finderJob !== null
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
    await removePartFiles(this.folders().librivox!, this.d.list.files.map(f => f.name))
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
    return { prefs: this.prefs(), defaultLibrivoxFolder: this.d.defaultLibrivoxFolder, ...this.d.library.summary(), download: this.download, finder: this.finder, speechAvailable: this.d.speech?.available ?? false }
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
    if (after.own !== before.own) await this.stopFinder()
    if (after.own !== before.own || after.librivox !== before.librivox) await this.rescan()
    return this.changed()
  }

  async chooseFolder(kind: AudioSource, pick: (start: string) => Promise<string | null>): Promise<AudioState> {
    // With no folder yet, recordings start from Documents, and the download from its usual place there.
    const start = this.folders()[kind] ?? (kind === 'own' ? dirname(this.d.defaultLibrivoxFolder) : this.d.defaultLibrivoxFolder)
    const chosen = await pick(start)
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
    // The job never rejects, so cancelling it (e.g. when the app quits) always finishes.
    this.job = (async () => {
      try {
        const result = await this.d.download({
          baseUrl: `https://archive.org/download/${this.d.list.item}`,
          folder: this.folders().librivox!,
          files: this.d.list.files,
          signal: abort.signal,
          onProgress: p => {
            this.download = { kind: 'running', ...p }
            this.d.onProgress(this.download)
          },
        })
        this.download =
          result.kind === 'no-space'
            ? { kind: 'error', message: `Not enough free space: it needs ${gb(result.needed)} and the drive has ${gb(result.free)} free.` }
            : result
        await this.rescan()
      } catch (e) {
        this.download = { kind: 'error', message: (e as Error).message }
      } finally {
        this.abort = null
        this.job = null
      }
      try {
        this.changed()
      } catch (e) {
        console.error('The audio state could not be sent:', e)
      }
    })()
  }

  async cancelDownload(): Promise<void> {
    const job = this.job
    if (!job) return
    this.abort?.abort()
    await job
  }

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
        this.finderMoved({ kind: 'running', done: 0, total: 0, chapter: '', secondsLeft: null, paused: false })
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
        console.error('Finding verse times failed:', e)
        this.finder = { kind: 'error', message: 'Finding verse times stopped because of a problem. Click Find verse times to try again.' }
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
}
