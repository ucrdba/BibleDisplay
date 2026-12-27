// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIBRIVOX_CHAPTERS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import type { MemoryVerse } from '../../src/shared/memory'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState } from '../../src/shared/types'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})
afterEach(closeStudyWindow)

const READY: AudioState = { ...FAKE_AUDIO_STATE, librivox: { ...FAKE_AUDIO_STATE.librivox, count: LIBRIVOX_CHAPTERS, ready: true } }
const el = () => fakeAudios.at(-1)!
const at = async (t: number) => {
  el().currentTime = t
  await act(async () => void (await new Promise(r => setTimeout(r, 80))))
  await settle()
}
const box = () => [...document.querySelectorAll<HTMLLabelElement>('.present-bar label')].find(l => l.textContent?.trim() === 'Follow audio')!.querySelector('input')!
const play = () => click(find('.audio-bar button[aria-label="Play"]'))
const pause = () => click(find('.audio-bar button[aria-label="Pause"]'))

/** Genesis 1 open and presenting, Follow audio ticked, with a verse every ten seconds. */
async function open(o: { followAudio?: boolean; memory?: MemoryVerse[]; starts?: number[] | null; autoContinue?: boolean } = {}) {
  const starts = o.starts === undefined ? Array.from({ length: 31 }, (_, i) => 0.5 + i * 10) : o.starts
  const state = { ...READY, prefs: { ...READY.prefs, autoContinue: o.autoContinue ?? false } }
  const api = await openStudyWindow({
    getMemory: async () => o.memory ?? [],
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, followAudio: o.followAudio ?? true }),
    getAudioState: async () => state,
    getChapterAudio: vi.fn(
      async (c: ChapterRef): Promise<ChapterAudio> => ({
        source: 'librivox', filling: false, voice: 'LibriVox', verseStarts: starts, fixKey: 'librivox|x', fixedVerses: [],
        parts: [{ url: `bible-audio://librivox/${c.bookId}-${c.chapter}.mp3`, start: 0, end: 400 }],
      }),
    ),
  })
  await settle(() => el().fire('loadedmetadata'))
  const last = () => vi.mocked(api.present).mock.lastCall![0] as DisplayState
  return { api, last, labels: () => last().groups.map(g => g.label) }
}

describe('Follow audio', () => {
  it('is off at first, and then the audio does not touch the display', async () => {
    expect(DEFAULT_STUDY_PREFS.followAudio).toBe(false)
    const { api } = await open({ followAudio: false })
    await click(button('Present ▶'))
    expect(box().checked).toBe(false)
    vi.mocked(api.present).mockClear()
    await play()
    await at(12)
    expect(api.present).not.toHaveBeenCalled()
  })

  it('is quiet while the class practices by heart, and the chapter comes back after', async () => {
    const { last, labels } = await open({ memory: [{ bookId: 1, startChapter: 1, startVerse: 2, endChapter: 1, endVerse: 2, stage: 0, due: '2026-01-01' }] })
    await click(button('Present ▶'))
    await play()
    await settle()
    await at(12)
    if (!button('Memory')) await click(find('section[aria-label="My Work"] .section__head button'))
    await click(button('Memory'))
    await click(find('[aria-label="Practice Genesis 1:2"]'))
    await click(button('Practice with the class'))
    expect(find('.audio-bar button[aria-label="Play"]')).not.toBeNull()
    expect(labels()).toEqual(['Genesis 1:2'])
    expect(last().reading).toBeUndefined()
    await click(button('Finish'))
    expect(labels()).toEqual(['Genesis 1'])
    expect(last().reading).toBe('1.1.2')
  })

  it('puts the chapter being read in place of the harmony, even when that has the verse', async () => {
    const { last, labels } = await open()
    await show('lk 1:1')
    await settle(() => el().fire('loadedmetadata'))
    await click(button('Present ▶'))
    if (!find('.harmony')) await click(find('section[aria-label="Harmony"] .section__head button'))
    await click(document.querySelector<HTMLElement>('[data-event="1"]'))
    await click(button('Show on display'))
    await settle()
    expect(last().columns!.title).toBe('Why Luke wrote')
    await play()
    await settle()
    expect(labels()).toEqual(['Luke 1'])
    expect(last().columns).toBeUndefined()
  })

  it('shows the chapter being read with its verse marked; the mark stays on pause and goes at the end', async () => {
    const { last, labels } = await open()
    await click(button('Present ▶'))
    expect(labels()).toEqual([])
    await play()
    await settle()
    expect(labels()).toEqual(['Genesis 1'])
    await at(12)
    expect(last().reading).toBe('1.1.2')
    await pause()
    expect(last().reading).toBe('1.1.2')
    await play()
    await at(400)
    expect(last().reading ?? null).toBeNull()
    expect(labels()).toEqual(['Genesis 1'])
  })

  it('ticking it while the audio plays starts it, and is remembered', async () => {
    const { api, last, labels } = await open({ followAudio: false })
    await click(button('Present ▶'))
    await play()
    await at(12)
    await click(box())
    await settle()
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ followAudio: true }))
    expect(labels()).toEqual(['Genesis 1'])
    expect(last().reading).toBe('1.1.2')
    await click(box())
    expect(last().reading ?? null).toBeNull()
    expect(labels()).toEqual(['Genesis 1'])
  })

  it('keeps a passage that has the verse being read, until the reading goes past it', async () => {
    const { last, labels } = await open()
    await show('Gen 1:1-2')
    await click(button('Present ▶'))
    await play()
    await at(12)
    expect(labels()).toEqual(['Genesis 1:1-2'])
    expect(last().reading).toBe('1.1.2')
    await at(22)
    expect(labels()).toEqual(['Genesis 1'])
    expect(last().reading).toBe('1.1.3')
  })

  it('leaves another passage sent meanwhile on the display, until Play is pressed again', async () => {
    const { labels } = await open()
    await click(button('Present ▶'))
    await play()
    await at(12)
    await click(find('[data-number="1.1.20"]'))
    expect(labels()).toEqual(['Genesis 1:20'])
    await at(32)
    await at(42)
    expect(labels()).toEqual(['Genesis 1:20'])
    await pause()
    await play()
    await settle()
    expect(labels()).toEqual(['Genesis 1'])
  })

  it('goes on into the next chapter with auto-continue', async () => {
    const { labels } = await open({ autoContinue: true })
    await click(button('Present ▶'))
    await play()
    await at(400)
    await settle()
    await settle(() => el().fire('loadedmetadata'))
    await settle()
    expect(labels()).toEqual(['Genesis 2'])
  })

  it('stays blank while blanked', async () => {
    const { last } = await open()
    await click(button('Present ▶'))
    await click(button('Blank'))
    await play()
    await at(12)
    expect(last().blank).toBe(true)
  })

  it('shows the chapter, with no mark, when the recording has no verse times', async () => {
    const { last, labels } = await open({ starts: null })
    await click(button('Present ▶'))
    await play()
    await at(12)
    expect(labels()).toEqual(['Genesis 1'])
    expect(last().reading ?? null).toBeNull()
  })
})
