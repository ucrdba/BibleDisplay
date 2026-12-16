import { readFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  audioUrl,
  chapterKey,
  coverageSummary,
  LIBRIVOX_CHAPTERS,
  pickSource,
  scanRecordings,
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
    const own = ownFolder ? scanRecordings(await fileNames(ownFolder)) : EMPTY_SCAN
    const present = new Set<string>()
    for (const f of this.data.list.files) if ((await sizeOf(join(librivoxFolder, f.name))) === f.size) present.add(f.name)
    const chapters = this.data.timings?.chapters ?? {}
    // Both at once, so overlapping rescans never leave one voice from each.
    this.own = own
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
        ready: this.librivox.size === LIBRIVOX_CHAPTERS,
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
