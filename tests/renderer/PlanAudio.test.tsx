// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIBRIVOX_CHAPTERS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import { localDate, type PlanPassage, type ReadingPlan } from '../../src/shared/readingPlan'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState } from '../../src/shared/types'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'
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

const el = () => fakeAudios.at(-1)!
const bar = () => find('.audio-bar')!.textContent!
const wait = async (ms: number) => {
  await act(async () => void (await new Promise(r => setTimeout(r, ms))))
  await settle()
}
const at = async (t: number) => {
  el().currentTime = t
  await wait(80)
}
/** The pause between two passages. */
const gap = () => wait(1150)
const pause = () => find('.audio-bar button[aria-label="Pause"]')
/** Verse n starts at n * 10 seconds; every chapter is 700 seconds long. */
const STARTS = Array.from({ length: 60 }, (_, i) => (i + 1) * 10)
const END = 699.99
const link = (name: string) => [...document.querySelectorAll<HTMLElement>('.plan-today .link-btn')].find(b => b.textContent === name)!
const clickLink = async (name: string) => {
  await click(link(name))
  await settle()
}
const DAY: PlanPassage[] = [{ bookId: 1, from: 2, to: 3 }, { bookId: 43, from: 3, to: 3, verses: [16, 18] }]

async function open(o: { passages?: PlanPassage[]; without?: string[]; untimed?: string[]; audio?: boolean; autoContinue?: boolean; followAudio?: boolean } = {}) {
  const state: AudioState = {
    ...FAKE_AUDIO_STATE,
    librivox: { ...FAKE_AUDIO_STATE.librivox, count: o.audio === false ? 0 : LIBRIVOX_CHAPTERS, ready: o.audio !== false },
    prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: null, autoContinue: o.autoContinue ?? true },
  }
  const today = localDate(new Date())
  const plan: ReadingPlan = { order: 'together', start: today, freeDay: null, days: [{ date: today, passages: o.passages ?? DAY, read: false }] }
  const api = await openStudyWindow({
    getPlan: async () => plan,
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, followAudio: o.followAudio ?? false }),
    getAudioState: async () => state,
    getChapterAudio: vi.fn(async (c: ChapterRef): Promise<ChapterAudio | null> => {
      const id = `${c.bookId}.${c.chapter}`
      if (o.without?.includes(id)) return null
      return {
        source: 'librivox', filling: false, voice: 'LibriVox', fixKey: 'librivox|x', fixedVerses: [],
        verseStarts: o.untimed?.includes(id) ? null : STARTS,
        parts: [{ url: `bible-audio://librivox/${id}.mp3`, start: 0, end: 700 }],
      }
    }),
  })
  if (!button('Plan')) await click(find('section[aria-label="My Work"] .section__head button'))
  await click(button('Plan'))
  await settle()
  return api
}

describe("playing a day's reading from the plan", () => {
  it('plays every chapter and then the listed verses, with the reading window going along, and stops', async () => {
    const api = await open()
    await clickLink('Genesis 2-3')
    expect(title()).toBe('Genesis 2')
    expect(el().src).toContain('1.2.mp3')
    expect(el().paused).toBe(false)
    expect(bar()).toContain('1 of 3')
    await at(END)
    await settle()
    expect(title()).toBe('Genesis 3')
    expect(el().src).toContain('1.3.mp3')
    await wait(80)
    expect(el().paused).toBe(false)
    await at(END)
    await settle()
    await gap()
    expect(title()).toBe('John 3')
    expect(el().currentTime).toBeCloseTo(159.85)
    expect(bar()).toContain('3 of 3')
    await at(189.9)
    await settle()
    // Auto-continue is on, and does not carry it on.
    await gap()
    expect(el().paused).toBe(true)
    expect(title()).toBe('John 3')
    expect(bar()).not.toContain(' of ')
    expect(api.setPlan).not.toHaveBeenCalled()
    if (api.addRecent) expect(api.addRecent).not.toHaveBeenCalled()
  })

  it('starts at the reading clicked, and again when it is clicked again', async () => {
    await open()
    await clickLink('John 3:16-18')
    expect(el().currentTime).toBeCloseTo(159.85)
    expect(bar()).not.toContain(' of ')
    await at(175)
    await clickLink('John 3:16-18')
    expect(el().currentTime).toBeCloseTo(159.85)
    expect(el().paused).toBe(false)
  })

  it('starts when it is clicked twice before the recording is there', async () => {
    await open()
    await settle(() => {
      link('Genesis 2-3').click()
    })
    await click(link('Genesis 2-3'))
    await settle()
    expect(el().src).toContain('1.2.mp3')
    expect(el().paused).toBe(false)
  })

  it('can be paused and gone on with', async () => {
    await open()
    await clickLink('Genesis 2-3')
    await at(100)
    await click(pause())
    expect(el().paused).toBe(true)
    await click(find('.audio-bar button[aria-label="Play"]'))
    expect(el().paused).toBe(false)
    expect(bar()).toContain('1 of 3')
  })

  it('ends when another chapter is opened', async () => {
    await open()
    await clickLink('Genesis 2-3')
    await at(100)
    await show('Rom 3:16')
    await settle()
    expect(title()).toBe('Romans 3')
    expect(el().paused).toBe(true)
    expect(bar()).not.toContain(' of ')
  })

  it('skips what has no recording, also in the chapter already open, and says so', async () => {
    await open({ passages: [{ bookId: 1, from: 1, to: 2 }, { bookId: 43, from: 3, to: 3 }], without: ['1.1', '1.2'] })
    expect(title()).toBe('Genesis 1')
    await clickLink('Genesis 1-2')
    await gap()
    expect(title()).toBe('John 3')
    expect(el().paused).toBe(false)
    expect(document.body.textContent).toContain('Skipped Genesis 1 (no recording), Genesis 2 (no recording)')
  })

  it('stays at the reading clicked when none of it can be played', async () => {
    await open({ passages: [{ bookId: 1, from: 2, to: 3 }], without: ['1.2', '1.3'] })
    await clickLink('Genesis 2-3')
    await settle()
    expect(title()).toBe('Genesis 2')
    expect(bar()).toContain('No recording for Genesis 2')
    expect(document.body.textContent).toContain('Skipped')
  })

  it('needs no verse times for whole chapters', async () => {
    await open({ passages: [{ bookId: 1, from: 2, to: 2 }], untimed: ['1.2'] })
    await clickLink('Genesis 2')
    expect(el().paused).toBe(false)
  })

  it('opens without playing from the right-click menu, and Esc closes the menu', async () => {
    await open()
    const right = () => settle(() => link('John 3:16-18').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    await right()
    await press('Escape')
    expect(button('Open without playing')).toBeUndefined()
    await right()
    await click(button('Open without playing'))
    await settle()
    expect(title()).toBe('John 3')
    expect(el().paused).toBe(true)
  })

  it('only opens the reading when no audio is set up', async () => {
    await open({ audio: false })
    await clickLink('John 3:16-18')
    expect(title()).toBe('John 3')
    expect(bar()).toContain('Set up audio…')
    expect(el().paused).toBe(true)
  })

  it('plays from a verse outside the listed ones when that is asked for, which ends the day', async () => {
    await open()
    await clickLink('John 3:16-18')
    await settle(() => find('.reading [data-verse-key="43.3.5"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    await click(button('Play from verse 5'))
    await settle()
    expect(el().currentTime).toBeCloseTo(49.85)
    await at(300)
    expect(el().paused).toBe(false)
  })

  it('shows the class nothing, unless Follow audio is ticked', async () => {
    for (const followAudio of [false, true]) {
      const api = await open({ followAudio })
      await click(button('Present ▶'))
      vi.mocked(api.present).mockClear()
      await clickLink('Genesis 2-3')
      await at(25)
      const last = vi.mocked(api.present).mock.lastCall?.[0] as DisplayState | undefined
      expect(last?.groups.map(g => g.label)).toEqual(followAudio ? ['Genesis 2'] : undefined)
      closeStudyWindow()
    }
  })
})
