import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { AudioLibrary } from '../../src/main/audio/audioLibrary'
import { AudioService, rendererAudioPatch } from '../../src/main/audio/audioService'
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
