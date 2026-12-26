// @vitest-environment jsdom
import { act } from 'react'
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

describe('marking the verse being read', () => {
  const marked = () => [...document.querySelectorAll('.reading__verse.is-playing [data-verse-key]')].map(e => e.getAttribute('data-verse-key'))
  const at = async (t: number) => {
    el().currentTime = t
    await act(async () => void (await new Promise(r => setTimeout(r, 80)))) // the player's clock
  }
  const open = async (over: object = {}, starts: number[] | null = [0.5, 10, 20]) => {
    await openStudyWindow({
      getAudioState: async () => READY,
      getChapterAudio: vi.fn(async (c: ChapterRef) => ({ ...(await audioFor(c)), verseStarts: starts, fixKey: 'librivox|x' })),
      ...over,
    })
    await settle(() => el().fire('loadedmetadata'))
  }
  const play = () => click(find('.audio-bar button[aria-label="Play"]'))

  it('follows the audio, stays while paused, and goes when another chapter opens', async () => {
    await open()
    expect(marked()).toEqual([])
    await play()
    await at(3)
    expect(marked()).toEqual(['1.1.1'])
    await at(12)
    expect(marked()).toEqual(['1.1.2'])
    expect(bar().textContent).toContain('Genesis 1:2')
    await click(find('.audio-bar button[aria-label="Pause"]'))
    expect(marked()).toEqual(['1.1.2'])
    await click(find('.reading-pane button[title="Next chapter"]'))
    expect(marked()).toEqual([])
    expect(bar().textContent).not.toContain(':2')
  })

  it('is turned off and on by Track verse on the audio bar, which is remembered', async () => {
    const setStudyPrefs = vi.fn(async () => {})
    await open({ setStudyPrefs })
    await play()
    await at(12)
    await click(button('Track verse'))
    expect(marked()).toEqual([])
    expect(el().paused).toBe(false)
    expect(setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ markReading: false }))
    await click(button('Track verse'))
    expect(marked()).toEqual(['1.1.2'])
    expect(setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ markReading: true }))
  })

  it('goes when the chapter ends', async () => {
    await open()
    await play()
    await at(25)
    expect(marked()).toEqual(['1.1.3'])
    await at(100)
    expect(marked()).toEqual([])
  })

  it('marks nothing without verse times, or when turned off in Settings', async () => {
    await open({}, null)
    await play()
    await at(12)
    expect(marked()).toEqual([])
    await closeStudyWindow()
    await open({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, markReading: false }) })
    await play()
    await at(12)
    expect(marked()).toEqual([])
    expect(bar().textContent).not.toContain('Genesis 1:2')
  })
})

describe('moving a verse start by half a second', () => {
  const pick = async (verse: number, label: string) => {
    await settle(() => find(`.reading [data-verse-key="1.1.${verse}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(m => m.textContent === label)!)
  }
  /** Genesis 1 with verse starts, which corrections change. */
  const open = async (starts: number[], over: object = {}) => {
    const setVerseFix = vi.fn(async (_key: string, verse: number, seconds: number | null) => {
      starts = starts.map((t, i) => (i === verse - 1 ? seconds! : t))
    })
    await openStudyWindow({
      getAudioState: async () => READY,
      getChapterAudio: vi.fn(async (c: ChapterRef) => ({ ...(await audioFor(c)), verseStarts: starts, fixKey: 'librivox|x' })),
      setVerseFix,
      ...over,
    })
    await settle(() => el().fire('loadedmetadata'))
    return setVerseFix
  }

  it.each([
    ['earlier', 9.5],
    ['later', 10.5],
  ])('%s: saves it, plays from the new start and says so, with the audio stopped', async (way, at) => {
    const saved = await open([0.5, 10, 20])
    expect(el().paused).toBe(true)
    await pick(2, `Start ½ second ${way}`)
    expect(saved).toHaveBeenCalledWith('librivox|x', 2, at)
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBeCloseTo(at - 0.15)
    expect(find('.save-notice')!.textContent).toBe(`Verse 2 now starts ½ second ${way}.`)
  })

  it('goes back to the verse when the audio is already playing further on', async () => {
    await open([0.5, 10, 20])
    await click(find('.audio-bar button[aria-label="Play"]'))
    el().currentTime = 40
    await pick(2, 'Start ½ second earlier')
    expect(el().currentTime).toBeCloseTo(9.35)
    expect(el().paused).toBe(false)
  })

  it('leaves the audio alone and says why when it cannot be saved', async () => {
    const saved = await open([0.5, 0.9, 20])
    await pick(2, 'Start ½ second earlier')
    expect(saved).not.toHaveBeenCalled()
    expect(el().paused).toBe(true)
    expect(find('.save-notice')!.textContent).toBe('Verse 2 must start after verse 1.')
  })

  it('leaves the audio alone when saving fails', async () => {
    await open([0.5, 10, 20], { setVerseFix: vi.fn(async () => Promise.reject(new Error('disk'))) })
    await pick(2, 'Start ½ second earlier')
    expect(el().paused).toBe(true)
    expect(find('.save-notice')!.textContent).toBe('Could not save the verse start.')
  })
})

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

  it('auto-continue keeps playing into the next chapter while its text is still loading', async () => {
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
    await show('John 3')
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

  describe('volume', () => {
    const slider = () => find('.audio-bar input[aria-label="Volume"]') as HTMLInputElement
    const slide = (v: number) =>
      settle(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider(), String(v))
        slider().dispatchEvent(new Event('input', { bubbles: true }))
      })
    const saved = () => act(async () => void (await new Promise(r => setTimeout(r, 400))))
    const open = async () => {
      const state: AudioState = { ...READY, prefs: { ...READY.prefs, volume: 70 } }
      const api = await openStudyWindow({ getAudioState: async () => state, setAudioPrefs: vi.fn(async () => state), getChapterAudio: vi.fn(audioFor) })
      await click(find('.audio-bar button[aria-haspopup]'))
      return api
    }

    it('starts at the saved volume, changes at once, and saves once the slider rests', async () => {
      const api = await open()
      expect(el().volume).toBeCloseTo(0.7)
      await slide(50)
      await slide(45)
      expect(el().volume).toBeCloseTo(0.45)
      expect(api.setAudioPrefs).not.toHaveBeenCalled()
      await saved()
      expect(api.setAudioPrefs).toHaveBeenCalledTimes(1)
      expect(api.setAudioPrefs).toHaveBeenCalledWith({ volume: 45 })
      // The answer from main (here still the old prefs) does not move the slider back.
      expect(slider().value).toBe('45')
    })

    it('mutes and brings the volume back, and never saves the mute', async () => {
      const api = await open()
      await click(find('.audio-bar button[aria-label="Mute"]'))
      expect(el().volume).toBe(0)
      expect(slider().value).toBe('0')
      await click(find('.audio-bar button[aria-label="Unmute"]'))
      expect(el().volume).toBeCloseTo(0.7)
      await saved()
      expect(api.setAudioPrefs).not.toHaveBeenCalled()
    })

    it('dragged down to 0 is a mute: the speaker brings back the volume from before the drag', async () => {
      const api = await open()
      await slide(35)
      await slide(5)
      await slide(0)
      expect(el().volume).toBe(0)
      await saved()
      expect(api.setAudioPrefs).not.toHaveBeenCalled()
      await click(find('.audio-bar button[aria-label="Unmute"]'))
      expect(el().volume).toBeCloseTo(0.7)
    })

    it('moving the slider while muted turns the sound on', async () => {
      await open()
      await click(find('.audio-bar button[aria-label="Mute"]'))
      await slide(20)
      expect(el().volume).toBeCloseTo(0.2)
      expect(find('.audio-bar button[aria-label="Mute"]')).not.toBeNull()
    })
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
