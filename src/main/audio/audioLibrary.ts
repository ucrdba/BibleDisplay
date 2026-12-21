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
import type { VerseCounts } from '../../shared/types'
import { checkVerseList, librivoxFixKey, ownFixKey, type LibrivoxVerses } from '../../shared/verseStarts'
import { readOwnVerses, type OwnVerses } from './ownVerses'

export interface LibrivoxData {
  list: LibrivoxList
  /** null: no table, so no LibriVox chapter can be played. */
  timings: TimingTable | null
  /** Where each verse starts in each LibriVox chapter; missing or null: no verse starts. */
  verses?: LibrivoxVerses | null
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
    verses: readJson<LibrivoxVerses>(join(dir, 'librivox-verses.json')),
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
  private ownVerses = new Map<string, OwnVerses>()
  private librivox = new Set<string>()

  /**
   * counts: verses in each chapter (book id → per chapter), so starts that do not fit the chapter are not used.
   * fallbackFor: the settings-folder verse-times file for a recordings folder.
   */
  constructor(private readonly data: LibrivoxData, private readonly counts: VerseCounts = {}, private readonly fallbackFor?: (folder: string) => string) {}

  async rescan(ownFolder: string | null, librivoxFolder: string): Promise<void> {
    const own = ownFolder ? scanRecordings(await fileNames(ownFolder)) : EMPTY_SCAN
    const ownVerses = ownFolder ? await readOwnVerses(ownFolder, own.files, this.fallbackFor?.(ownFolder)) : new Map<string, OwnVerses>()
    const present = new Set<string>()
    for (const f of this.data.list.files) if ((await sizeOf(join(librivoxFolder, f.name))) === f.size) present.add(f.name)
    const chapters = this.data.timings?.chapters ?? {}
    // All at once, so overlapping rescans never leave one voice from each.
    this.own = own
    this.ownVerses = ownVerses
    this.librivox = new Set(Object.keys(chapters).filter(k => chapters[k].every(p => present.has(p.file))))
  }

  summary(): Pick<AudioState, 'own' | 'librivox'> {
    const ownKeys = new Set(this.own.files.keys())
    return {
      own: {
        count: ownKeys.size,
        withTimes: this.ownVerses.size,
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
}
