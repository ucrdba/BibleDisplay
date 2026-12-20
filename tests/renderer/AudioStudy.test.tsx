// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIBRIVOX_CHAPTERS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { RefGroup } from '../../src/shared/types'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE, fakeGroups } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, press, show, title } from '../helpers/studyWindow'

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
const audioFor = async (c: ChapterRef): Promise<ChapterAudio> => ({
  source: 'librivox',
  filling: false,
  voice: 'LibriVox',
  verseStarts: null,
  fixKey: null,
  fixedVerses: [],
  parts: [{ url: `bible-audio://librivox/${c.bookId}-${c.chapter}.mp3`, start: 0, end: 100 }],
})
const el = () => fakeAudios.at(-1)!
const bar = () => find('.audio-bar')!
const JOHN_3 = { bookId: 43, chapter: 3 }
const JOHN_4 = { bookId: 43, chapter: 4 }

/** Selected verses view with John 3:16 alone selected, while the chapter open for reading is still Genesis 1. */
async function selectJohnOnly() {
  await show('Gen 1:1; John 3:16')
  await click(button('Selected verses'))
  await click(find('.passages .icon-btn'))
}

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

  it('auto-continue with Follow ticked sends nothing more to the display', async () => {
    const state: AudioState = { ...READY, prefs: { ...READY.prefs, autoContinue: true } }
    const getChapterAudio = vi.fn(audioFor)
    const api = await openStudyWindow({
      getAudioState: async () => state,
      getChapterAudio,
      getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, follow: true }),
    })
    await show('jn 3:16')
    await click(button('Present ▶'))
    expect(find<HTMLInputElement>('.present-bar__follow input')!.checked).toBe(true)
    const sent = api.present.mock.calls.length
    await click(find('.audio-bar button[aria-label="Play"]'))
    await settle(() => el().fire('ended'))
    await settle()
    expect(title()).toBe('John 4')
    expect(getChapterAudio).toHaveBeenLastCalledWith(JOHN_4)
    expect(el().paused).toBe(false)
    expect(api.present.mock.calls.length).toBe(sent)
  })

  it('Ctrl+Space still works after a click on the slider', async () => {
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Play"]'))
    find('.audio-bar input[type="range"]')!.focus()
    expect(document.activeElement).toBe(find('.audio-bar input[type="range"]'))
    await press(' ', { ctrlKey: true })
    expect(el().paused).toBe(true)
  })

  it('plays the chapter of the first selected passage in Selected verses view', async () => {
    const getChapterAudio = vi.fn(audioFor)
    await openStudyWindow({ getAudioState: async () => READY, getChapterAudio })
    await selectJohnOnly()
    expect(bar().textContent).toContain('John 3')
    expect(getChapterAudio).toHaveBeenLastCalledWith(JOHN_3)
  })

  it('auto-continue from Selected verses view keeps playing into the next chapter', async () => {
    const state: AudioState = { ...READY, prefs: { ...READY.prefs, autoContinue: true } }
    const getChapterAudio = vi.fn(audioFor)
    // John 4's text arrives late, as it can over IPC, so the pane is still on Genesis 1 for a while.
    let release = () => {}
    const late = new Promise<void>(r => (release = r))
    const loadGroups = vi.fn(async (groups: RefGroup[]) => {
      if (groups.some(g => g.bookId === 43 && g.startChapter === 4)) await late
      return fakeGroups(groups)
    })
    const api = await openStudyWindow({ getAudioState: async () => state, getChapterAudio, loadGroups })
    await selectJohnOnly()
    await click(find('.audio-bar button[aria-label="Play"]'))
    await settle(() => el().fire('ended'))
    await settle(release)
    await settle()
    expect(title()).toBe('John 4')
    expect(getChapterAudio).toHaveBeenLastCalledWith(JOHN_4)
    expect(el().paused).toBe(false)
    expect(api.present).not.toHaveBeenCalled()
  })

  it('saves a new speed', async () => {
    const api = await openStudyWindow({ getAudioState: async () => READY, getChapterAudio: vi.fn(audioFor) })
    await click(find('.audio-bar button[aria-label="Speed 1×"]'))
    expect(api.setAudioPrefs).toHaveBeenCalledWith({ speed: 1.25 })
  })

  it('opens Audio settings from the bar, looking at the folders again', async () => {
    const api = await openStudyWindow()
    await click(button('Set up audio…'))
    expect(find('[role="dialog"][aria-label="Audio settings"]')).not.toBeNull()
    expect(api.getAudioState).toHaveBeenLastCalledWith(true)
    await click(button('Download (2.9 GB)'))
    expect(api.startLibrivoxDownload).toHaveBeenCalled()
  })
})
