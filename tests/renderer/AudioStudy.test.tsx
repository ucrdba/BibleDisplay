// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AudioState, ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
vi.mock('../../src/renderer/src/control/audioElement', async () => {
  const { FakeAudio } = await import('../helpers/fakeAudio')
  return { createAudioElement: () => new FakeAudio() }
})

afterEach(closeStudyWindow)

const READY: AudioState = { ...FAKE_AUDIO_STATE, librivox: { ...FAKE_AUDIO_STATE.librivox, count: 1189, ready: true } }
const audioFor = async (c: ChapterRef): Promise<ChapterAudio> => ({
  source: 'librivox',
  filling: false,
  voice: 'LibriVox',
  parts: [{ url: `bible-audio://librivox/${c.bookId}-${c.chapter}.mp3`, start: 0, end: 100 }],
})
const el = () => fakeAudios.at(-1)!
const bar = () => find('.audio-bar')!

describe('audio in the study window', () => {
  it('offers to set up audio when there is none', async () => {
    await openStudyWindow()
    expect(button('Set up audio…')).toBeDefined()
  })

  it('plays the chapter being read, and Ctrl+Space pauses it', async () => {
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    expect(bar().textContent).toContain('Genesis 1')
    expect(bar().textContent).toContain('LibriVox')
    await click(find('.audio-bar button[aria-label="Play"]'))
    expect(el().paused).toBe(false)
    // The verse box has focus from the start; a real click on Play would have taken it away.
    ;(document.activeElement as HTMLElement).blur()
    await press(' ', { ctrlKey: true })
    expect(el().paused).toBe(true)
  })

  it('stops when you open another chapter', async () => {
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Play"]'))
    await click(button('Next chapter'))
    expect(title()).toBe('Genesis 2')
    expect(el().paused).toBe(true)
  })

  it('auto-continue moves the text on and keeps playing, without touching the display', async () => {
    const state: AudioState = { ...READY, prefs: { ...READY.prefs, autoContinue: true } }
    const getChapterAudio = vi.fn(audioFor)
    const api = await openStudyWindow({ getAudioState: async () => state, getChapterAudio })
    await click(button('Present ▶'))
    const sent = api.present.mock.calls.length
    await click(find('.audio-bar button[aria-label="Play"]'))
    await settle(() => el().fire('ended'))
    await settle()
    expect(title()).toBe('Genesis 2')
    expect(getChapterAudio).toHaveBeenLastCalledWith({ bookId: 1, chapter: 2 })
    expect(el().paused).toBe(false)
    expect(api.present.mock.calls.length).toBe(sent)
  })

  it('saves a new speed', async () => {
    const api = await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Speed 1×"]'))
    expect(api.setAudioPrefs).toHaveBeenCalledWith({ speed: 1.25 })
  })
})
