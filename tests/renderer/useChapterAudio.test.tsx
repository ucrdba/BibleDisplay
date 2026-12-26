// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChapterAudio, type ChapterAudioOptions, type ChapterAudioView } from '../../src/renderer/src/control/useChapterAudio'
import type { ChapterAudio } from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'
import type { ChapterRef } from '../../src/shared/chapters'
import { fakeAudios } from '../helpers/fakeAudio'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})

const ref = (osis: string, chapter: number): ChapterRef => ({ bookId: BOOKS.find(b => b.osis === osis)!.id, chapter })
const ACTS_10: ChapterAudio = {
  source: 'librivox',
  filling: false,
  voice: 'LibriVox',
  verseStarts: null,
  fixKey: null,
  fixedVerses: [],
  parts: [
    { url: 'bible-audio://librivox/a.mp3', start: 50, end: 90 },
    { url: 'bible-audio://librivox/b.mp3', start: 3, end: 30 },
  ],
}
const OWN: ChapterAudio = {
  source: 'own',
  filling: false,
  voice: 'Scourby',
  parts: [{ url: 'bible-audio://own/x.mp3', start: 0, end: null }],
  verseStarts: null,
  fixKey: null,
  fixedVerses: [],
}

let root: Root
let view: ChapterAudioView
let opts: ChapterAudioOptions
const advance = vi.fn()

function Host() {
  view = useChapterAudio(opts)
  return null
}

async function render(patch: Partial<ChapterAudioOptions> = {}) {
  opts = { ...opts, ...patch }
  await settle(() => root.render(<Host />))
}

const el = () => fakeAudios.at(-1)!
/** Lets the player's 50 ms clock run. */
const tick = (ms = 50) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  fakeAudios.length = 0
  advance.mockReset()
  opts = { chapter: ref('Acts', 10), speed: 1, volume: 100, autoContinue: false, configured: true, libraryKey: '', onAdvance: advance }
  root = createRoot(document.createElement('div'))
})

afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
})

describe('useChapterAudio', () => {
  it('loads the chapter, ready to play, and knows its length', async () => {
    const api = fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    expect(api.getChapterAudio).toHaveBeenCalledWith(ref('Acts', 10))
    expect(view.status).toBe('ready')
    expect(view.length).toBe(67)
    expect(view.position).toBe(0)
    expect(el().paused).toBe(true)
  })

  it('says when nothing is set up, or when no voice has the chapter', async () => {
    fakeControlApi()
    await render({ configured: false })
    expect(view.status).toBe('unset')
    await render({ configured: true, libraryKey: 'set up' })
    expect(view.status).toBe('none')
  })

  it('plays from the chapter start, crosses into the second file, and stops at the end', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    expect(el().src).toBe('bible-audio://librivox/a.mp3')
    expect(el().currentTime).toBe(50)
    expect(el().paused).toBe(false)
    expect(view.status).toBe('playing')

    el().currentTime = 60
    tick()
    expect(view.position).toBe(10)

    el().currentTime = 90
    tick()
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBe(3)
    expect(el().paused).toBe(false)

    el().currentTime = 30
    tick()
    expect(el().paused).toBe(true)
    expect(view.status).toBe('ready')
    expect(view.position).toBe(0)
    expect(advance).not.toHaveBeenCalled()
  })

  it('pauses and carries on from the same spot', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    await settle(() => view.toggle())
    expect(view.status).toBe('paused')
    expect(el().paused).toBe(true)
    await settle(() => view.toggle())
    expect(el().currentTime).toBe(70)
    expect(view.status).toBe('playing')
  })

  it('jumps within the chapter', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    await settle(() => view.seek(50))
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBe(13)
    expect(view.position).toBe(50)
  })

  it('goes on into the next chapter when auto-continue is on', async () => {
    const getChapterAudio = vi.fn(async () => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render({ autoContinue: true })
    await settle(() => view.toggle())
    el().currentTime = 90
    tick()
    await settle(() => el().fire('loadedmetadata'))
    el().currentTime = 30
    tick()
    expect(advance).toHaveBeenCalledWith(ref('Acts', 11))
    const plays = el().plays
    await render({ chapter: ref('Acts', 11) })
    expect(getChapterAudio).toHaveBeenLastCalledWith(ref('Acts', 11))
    expect(el().plays).toBe(plays + 1)
    expect(view.status).toBe('playing')
  })

  it('stops at a chapter with no audio when auto-continue moves into it', async () => {
    const getChapterAudio = vi.fn(async (c: { chapter: number }) => (c.chapter === 10 ? ACTS_10 : null))
    fakeControlApi({ getChapterAudio })
    await render({ autoContinue: true })
    await settle(() => view.toggle())
    el().currentTime = 90
    tick()
    await settle(() => el().fire('loadedmetadata'))
    el().currentTime = 30
    tick()
    expect(advance).toHaveBeenCalledTimes(1)
    await render({ chapter: ref('Acts', 11) })
    expect(view.status).toBe('none')
    tick(1000)
    expect(advance).toHaveBeenCalledTimes(1)
  })

  it('stops, and does not start again, when you open another chapter', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.toggle())
    const plays = el().plays
    await render({ chapter: ref('Acts', 12) })
    expect(el().paused).toBe(true)
    expect(el().plays).toBe(plays)
    expect(view.status).toBe('ready')
  })

  it("learns an own recording's length from the file", async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => OWN) })
    await render()
    expect(view.status).toBe('loading')
    el().duration = 245.5
    await settle(() => el().fire('loadedmetadata'))
    expect(view.status).toBe('ready')
    expect(view.length).toBe(245.5)
  })

  it('says when a file cannot be played', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => el().fire('error'))
    expect(view.status).toBe('error')
  })

  it('changes the volume while playing, without starting over, and keeps it into the next file', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render({ volume: 80 })
    expect(el().volume).toBeCloseTo(0.8)
    await settle(() => view.toggle())
    el().currentTime = 70
    await render({ volume: 30 })
    expect(el().volume).toBeCloseTo(0.3)
    expect(el().currentTime).toBe(70)
    expect(el().plays).toBe(1)
    await settle(() => view.seek(45))
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    expect(el().volume).toBeCloseTo(0.3)
    await render({ volume: 0 })
    expect(el().volume).toBe(0)
  })

  it('plays at the chosen speed with the pitch kept', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render({ speed: 1.25 })
    expect(el().playbackRate).toBe(1.25)
    expect(el().preservesPitch).toBe(true)
  })

  it('keeps the chosen speed when it moves into the next file', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render({ speed: 1.25 })
    await settle(() => view.toggle())
    el().currentTime = 90
    tick()
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    expect(el().playbackRate).toBe(1.25)
    await settle(() => view.seek(10))
    expect(el().src).toBe('bible-audio://librivox/a.mp3')
    expect(el().playbackRate).toBe(1.25)
    await settle(() => view.toggle())
    await settle(() => view.seek(50))
    await settle(() => view.toggle())
    expect(el().src).toBe('bible-audio://librivox/b.mp3')
    expect(el().playbackRate).toBe(1.25)
  })

  it('takes an interrupted play() as no fault', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    el().play = () => Promise.reject(new DOMException('The play() request was interrupted', 'AbortError'))
    await settle(() => view.toggle())
    expect(view.status).toBe('playing')
  })

  it('says when play() fails on the file it is on', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    el().play = () => Promise.reject(new Error('cannot play'))
    await settle(() => view.toggle())
    expect(view.status).toBe('error')
  })

  it('ignores a play() that fails after another chapter was opened', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    let fail = (_e: Error) => {}
    el().play = () => new Promise((_, reject) => (fail = reject))
    await settle(() => view.toggle())
    await render({ chapter: ref('Acts', 12) })
    await settle(() => fail(new Error('gone')))
    expect(view.status).toBe('ready')
  })

  it('keeps playing when the library changes but the chapter sounds the same', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => ({ ...ACTS_10, parts: [...ACTS_10.parts] })) })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    await render({ libraryKey: 'more downloaded' })
    expect(view.status).toBe('playing')
    expect(view.position).toBe(20)
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBe(70)
  })

  it('keeps playing and shows the new name when only the voice text changes', async () => {
    const getChapterAudio = vi.fn(async () => ({ ...ACTS_10, filling: true, voice: 'LibriVox (no Scourby recording)' }))
    fakeControlApi({ getChapterAudio })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    getChapterAudio.mockResolvedValue({ ...ACTS_10, filling: true, voice: 'LibriVox (no McNeely recording)' })
    await render({ libraryKey: 'recordings renamed' })
    expect(view.status).toBe('playing')
    expect(view.position).toBe(20)
    expect(el().paused).toBe(false)
    expect(view.audio!.voice).toBe('LibriVox (no McNeely recording)')
  })

  it('takes up verse starts found while the chapter is open, and keeps playing', async () => {
    const getChapterAudio = vi.fn(async () => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    getChapterAudio.mockResolvedValue({ ...ACTS_10, verseStarts: [0, 4, 9] })
    await render({ libraryKey: 'verse times found' })
    expect(view.status).toBe('playing')
    expect(el().currentTime).toBe(70)
    expect(view.audio!.verseStarts).toEqual([0, 4, 9])
  })

  it('starts the chapter over when the library change brings other audio', async () => {
    const getChapterAudio = vi.fn(async () => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render()
    await settle(() => view.toggle())
    el().currentTime = 70
    tick()
    getChapterAudio.mockResolvedValue(OWN)
    await render({ libraryKey: 'own folder chosen' })
    expect(view.audio).toBe(OWN)
    expect(view.position).toBe(0)
    expect(el().paused).toBe(true)
    expect(el().src).toBe('bible-audio://own/x.mp3')
  })

  it('stops playing when the library changes and the chapter audio cannot be found out', async () => {
    const getChapterAudio = vi.fn(async (): Promise<ChapterAudio | null> => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render()
    await settle(() => view.toggle())
    expect(el().paused).toBe(false)
    getChapterAudio.mockRejectedValue(new Error('no'))
    await render({ libraryKey: 'folder gone' })
    expect(view.status).toBe('error')
    expect(el().paused).toBe(true)
  })

  it('says when the chapter audio cannot be found out', async () => {
    fakeControlApi({ getChapterAudio: vi.fn(async () => Promise.reject(new Error('no'))) })
    await render()
    expect(view.status).toBe('error')
  })

  it('does not start a chapter by itself unless it is the one auto-continue moved to', async () => {
    const getChapterAudio = vi.fn(async () => ACTS_10)
    fakeControlApi({ getChapterAudio })
    await render({ autoContinue: true })
    await settle(() => view.toggle())
    el().currentTime = 90
    tick()
    await settle(() => el().fire('loadedmetadata'))
    el().currentTime = 30
    tick()
    expect(advance).toHaveBeenCalledWith(ref('Acts', 11))
    const plays = el().plays
    await render({ chapter: ref('Acts', 12) })
    await render({ chapter: ref('Acts', 11) })
    expect(el().plays).toBe(plays)
    expect(view.status).toBe('ready')
  })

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

  it('gives back the corrected starts, or null once another chapter is open', async () => {
    const timed: ChapterAudio = { ...ACTS_10, verseStarts: [0.5, 9, 20], fixKey: 'librivox|Acts 10', fixedVerses: [] }
    const corrected: ChapterAudio = { ...timed, verseStarts: [0.5, 9.5, 20], fixedVerses: [2] }
    const elsewhere: ChapterAudio = { ...corrected, parts: [{ url: 'bible-audio://librivox/other.mp3', start: 0, end: 5 }] }
    fakeControlApi({ getChapterAudio: vi.fn().mockResolvedValueOnce(timed).mockResolvedValueOnce(corrected).mockResolvedValue(elsewhere) })
    await render()
    let got: number[] | null = null
    await settle(async () => void (got = await view.fixVerse(2, 9.5)))
    expect(got).toEqual([0.5, 9.5, 20])
    await settle(async () => void (got = await view.fixVerse(2, 9.5)))
    expect(got).toBeNull()
  })

  it('saves nothing for audio with no verse starts', async () => {
    const api = fakeControlApi({ getChapterAudio: vi.fn(async () => ACTS_10) })
    await render()
    await settle(() => view.fixVerse(2, 9.5))
    expect(api.setVerseFix).not.toHaveBeenCalled()
  })
})
