import { dirname } from 'node:path'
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
  /** Inside the user's Documents folder. */
  defaultLibrivoxFolder: string
  download(o: DownloadOptions): Promise<DownloadResult>
  /** Settings, folders or the download's outcome changed. */
  onState(state: AudioState): void
  /** The download moved on (about twice a second). */
  onProgress(download: DownloadState): void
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
}
