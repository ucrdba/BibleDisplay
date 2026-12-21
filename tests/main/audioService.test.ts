import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AudioLibrary } from '../../src/main/audio/audioLibrary'
import { AudioService, rendererAudioPatch, type SpeechDeps } from '../../src/main/audio/audioService'
import type { InstalledPack } from '../../src/main/audio/speechPack'
import type { FinderOutcome, FinderProgress } from '../../src/main/audio/verseFinder'
import type { DownloadOptions, DownloadResult } from '../../src/main/audio/librivoxDownload'
import { DEFAULT_AUDIO_PREFS, type AudioPrefs, type AudioState, type DownloadState, type FinderState } from '../../src/shared/audio'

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
  const library = new AudioLibrary({ list: LIST, timings: null })
  const service = new AudioService({
    store: { getAudioPrefs: () => saved, setAudioPrefs: p => (saved = p) },
    library,
    list: LIST,
    defaultLibrivoxFolder: def,
    download: fn,
    onState: s => states.push(s),
    onProgress: d => progress.push(d),
  })
  return { service, saved: () => saved, states, progress, def, download: fn, library }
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

  it('deletes only its own unfinished downloads at start', async () => {
    const { service, def } = make()
    mkdirSync(def, { recursive: true })
    writeFileSync(join(def, 'bible_001_kjv_64kb.mp3.part'), 'half')
    writeFileSync(join(def, 'other.zip.part'), 'a browser download')
    await service.init()
    expect(readdirSync(def)).toEqual(['other.zip.part'])
  })

  it('opens the folder picker for recordings in Documents when none is set', async () => {
    const { service, def } = make()
    const documents = join(def, '..')
    await service.chooseFolder('own', async start => {
      expect(start).toBe(documents)
      return null
    })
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

  it('always finishes the job, even when looking at the folders afterwards fails', async () => {
    const { service, library } = make(endless)
    service.startDownload()
    vi.spyOn(library, 'rescan').mockRejectedValue(new Error('disk gone'))
    await expect(service.cancelDownload()).resolves.toBeUndefined()
    expect(service.running).toBe(false)
    expect(service.state().download).toEqual({ kind: 'error', message: 'disk gone' })
  })

  it('does not start a second download while one runs', async () => {
    const { service, download } = make(endless)
    service.startDownload()
    service.startDownload()
    expect(download).toHaveBeenCalledTimes(1)
    await service.cancelDownload()
  })
})

describe('rendererAudioPatch', () => {
  it('lets the window clear a folder but never set one', () => {
    expect(rendererAudioPatch({ ownFolder: 'C:\\Windows', librivoxFolder: 'D:\\x', speed: 1.5 })).toEqual({ speed: 1.5 })
    expect(rendererAudioPatch({ ownFolder: null, librivoxFolder: null })).toEqual({ ownFolder: null, librivoxFolder: null })
    expect(rendererAudioPatch({ ownFolder: undefined, preferred: 'own' })).toEqual({ preferred: 'own' })
    expect(rendererAudioPatch(null)).toEqual({})
    expect(rendererAudioPatch('x')).toEqual({})
  })
})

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
    expect(t.states[0]).toMatchObject({ kind: 'running', done: 0, total: 0 })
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

  it('says so in plain words when the finder fails unexpectedly', async () => {
    const t = withSpeech()
    vi.mocked(t.speech.finder).mockImplementation(() => {
      throw new Error('EPERM: boom')
    })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    t.service.startFinder()
    await vi.waitFor(() => expect(t.service.state().finder).toEqual({ kind: 'error', message: 'Finding verse times stopped because of a problem. Click Find verse times to try again.' }))
    spy.mockRestore()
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

  it('ignores a second start while one is running', async () => {
    const t = withSpeech()
    t.service.startFinder()
    t.service.startFinder()
    await vi.waitFor(() => expect(t.finders).toHaveLength(1))
    t.service.startFinder()
    expect(t.speech.installed).toHaveBeenCalledTimes(1)
    expect(t.finders).toHaveLength(1)
    await t.service.stopFinder()
  })
})
