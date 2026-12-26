// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIBRIVOX_CHAPTERS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
import type { ChapterRef } from '../../src/shared/chapters'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState } from '../../src/shared/types'
import { fakeAudios } from '../helpers/fakeAudio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, show, title } from '../helpers/studyWindow'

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
const play = () => click(find('.audio-bar button[aria-label="Play"]'))
const pause = () => click(find('.audio-bar button[aria-label="Pause"]'))
/** Verse n starts at n * 10 seconds, so Play from verse goes to n * 10 - 0.15. */
const STARTS = Array.from({ length: 60 }, (_, i) => (i + 1) * 10)

/** Selected verses view on `refs`. Chapters in `without` ("43.3") have no recording, those in `untimed` no verse times. */
async function open(refs: string, o: { without?: string[]; untimed?: string[]; autoContinue?: boolean; followAudio?: boolean; own?: boolean } = {}) {
  const state: AudioState = {
    ...FAKE_AUDIO_STATE,
    librivox: { ...FAKE_AUDIO_STATE.librivox, count: LIBRIVOX_CHAPTERS, ready: true },
    prefs: { ...FAKE_AUDIO_STATE.prefs, autoContinue: o.autoContinue ?? false },
  }
  const api = await openStudyWindow({
    getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, followAudio: o.followAudio ?? false }),
    getAudioState: async () => state,
    getChapterAudio: vi.fn(async (c: ChapterRef): Promise<ChapterAudio | null> => {
      const id = `${c.bookId}.${c.chapter}`
      if (o.without?.includes(id)) return null
      return {
        source: 'librivox', filling: false, voice: 'LibriVox', fixKey: 'librivox|x', fixedVerses: [],
        verseStarts: o.untimed?.includes(id) ? null : STARTS,
        parts: [{ url: `bible-audio://librivox/${id}.mp3`, start: 0, end: o.own ? null : 700 }],
      }
    }),
  })
  await show(refs)
  await click(button('Selected verses'))
  await settle()
  return api
}

describe('playing the selected verses', () => {
  it('plays only those verses, one passage after another, then stops at the first', async () => {
    await open('Gen 8:1; Rom 3:16', { autoContinue: true })
    expect(bar()).toContain('Genesis 8:1 · 1 of 2')
    expect(bar()).toContain('0:00 / 0:10')
    await play()
    expect(el().currentTime).toBeCloseTo(9.85)
    await at(15)
    expect(bar()).toContain('0:05 / 0:10')
    await at(19.9)
    await settle()
    expect(el().src).toContain('45.3.mp3')
    expect(el().paused).toBe(true)
    await gap()
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBeCloseTo(159.85)
    expect(bar()).toContain('Romans 3:16 · 2 of 2')
    await at(169.9)
    await settle()
    expect(el().paused).toBe(true)
    expect(bar()).toContain('Genesis 8:1 · 1 of 2')
    expect(find('.audio-bar button[aria-label="Play"]')).not.toBeNull()
  })

  it('goes from one passage to another in the same chapter, and can be paused in between', async () => {
    await open('John 3:2; John 3:16-18')
    await play()
    await at(29.9)
    await pause()
    await gap()
    expect(el().paused).toBe(true)
    await play()
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBeCloseTo(159.85)
    await at(185)
    expect(el().paused).toBe(false)
    expect(bar()).toContain('John 3:18 · 2 of 2')
    await at(189.9)
    expect(el().paused).toBe(true)
  })

  it('keeps the slider inside the passage', async () => {
    await open('John 3:16')
    const slider = find<HTMLInputElement>('.audio-bar__progress')!
    expect(Number(slider.max)).toBeCloseTo(10)
    expect(Number(slider.value)).toBeCloseTo(0)
    expect(bar()).not.toContain('1 of 1')
  })

  it('skips what it cannot play and says so', async () => {
    await open('Gen 8:1; Acts 10:1; John 3:16; Rom 3:16', { without: ['44.10'], untimed: ['43.3'] })
    await play()
    await at(19.9)
    await settle()
    await gap()
    expect(document.body.textContent).toContain('Skipped Acts 10:1 (no recording), John 3:16 (no verse times)')
    expect(bar()).toContain('Romans 3:16 · 4 of 4')
    expect(el().paused).toBe(false)
  })

  it('starts at the first passage it can play, and names the ones before it when Play is pressed', async () => {
    await open('John 3:16; Rom 3:16', { untimed: ['43.3'] })
    expect(bar()).toContain('Romans 3:16 · 2 of 2')
    expect(document.body.textContent).not.toContain('Skipped')
    await play()
    expect(document.body.textContent).toContain('Skipped John 3:16 (no verse times)')
    expect(el().paused).toBe(false)
  })

  it('says why when nothing can be played, and Chapter view still plays', async () => {
    await open('Gen 1:3', { untimed: ['1.1'] })
    expect(bar()).toContain('No verse times for Genesis 1')
    expect(find<HTMLButtonElement>('.audio-bar button[aria-label="Play"]')!.disabled).toBe(true)
    await click(button('Chapter'))
    await settle()
    await play()
    expect(el().paused).toBe(false)
  })

  it('plays a whole chapter without verse times', async () => {
    await open('John 3', { untimed: ['43.3'] })
    await play()
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBe(0)
  })

  it('waits for the length of a recording that is one whole file', async () => {
    await open('Gen 8:1; John 3:16', { own: true })
    el().duration = 700
    await settle(() => el().fire('loadedmetadata'))
    expect(el().currentTime).toBeCloseTo(9.85)
    await play()
    await at(19.9)
    await settle()
    expect(el().src).toContain('43.3.mp3')
    await settle(() => el().fire('loadedmetadata'))
    await gap()
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBeCloseTo(159.85)
  })

  it('carries on when passages are added, and stops when the one being read is removed', async () => {
    await open('John 3:16; Rom 3:16')
    await play()
    await at(165)
    await show('Gen 8:1; John 3:14-17')
    expect(el().paused).toBe(false)
    expect(bar()).toContain('2 of 2')
    await click([...document.querySelectorAll<HTMLElement>('.passages .icon-btn')][1])
    await settle()
    expect(el().paused).toBe(true)
    expect(bar()).toContain('Genesis 8:1')
  })

  it('Play from verse starts in another passage and carries on from there', async () => {
    await open('Gen 8:1; John 3:16-18; Rom 3:16')
    await settle(() => find('.reading [data-verse-key="43.3.17"]')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    expect([...document.querySelectorAll('[role="menuitem"]')].map(b => b.textContent)).not.toContain('Start ½ second earlier')
    await click(button('Play from verse 17'))
    await settle()
    expect(el().paused).toBe(false)
    expect(el().currentTime).toBeCloseTo(169.85)
    await at(189.9)
    await settle()
    await gap()
    expect(bar()).toContain('Romans 3:16 · 3 of 3')
  })

  it('leaves Chapter view as it was', async () => {
    await open('John 3:16')
    await click(button('Chapter'))
    await settle()
    expect(title()).toBe('John 3')
    expect(bar()).toContain('/ 11:40')
    await play()
    await at(300)
    expect(el().paused).toBe(false)
  })

  it('Follow audio shows the class the selected verses, with the one being read marked', async () => {
    const api = await open('Gen 8:1; Rom 3:16', { followAudio: true })
    const last = () => vi.mocked(api.present).mock.lastCall![0] as DisplayState
    await click(button('Present ▶'))
    await play()
    await at(12)
    expect(last().groups.map(g => g.label)).toEqual(['Genesis 8:1', 'Romans 3:16'])
    expect(last().reading).toBe('1.8.1')
    await at(19.9)
    await settle()
    await gap()
    await at(162)
    expect(last().groups.map(g => g.label)).toEqual(['Genesis 8:1', 'Romans 3:16'])
    expect(last().reading).toBe('45.3.16')
  })
})
