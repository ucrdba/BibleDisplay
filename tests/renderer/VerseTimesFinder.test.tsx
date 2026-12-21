// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatTimeLeft, VerseTimesFinder } from '../../src/renderer/src/control/VerseTimesFinder'
import type { AudioState, FinderState } from '../../src/shared/audio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'

let root: Root | null = null
let host: HTMLElement
const base: AudioState = {
  ...FAKE_AUDIO_STATE,
  prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'D:\\Scourby' },
  own: { ...FAKE_AUDIO_STATE.own, count: 1163, withTimes: 0 },
  speechAvailable: true,
}
const state = (patch: Partial<AudioState> = {}, finder: FinderState = { kind: 'idle' }): AudioState => ({ ...base, ...patch, finder })

function render(s: AudioState) {
  const h = { onStart: vi.fn(), onPause: vi.fn(), onStop: vi.fn() }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<VerseTimesFinder state={s} {...h} />))
  return h
}
const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)
const click = (text: string) => act(() => button(text)!.click())
const text = () => host.textContent ?? ''

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('VerseTimesFinder', () => {
  it('shows nothing without a folder of recordings', () => {
    render(state({ prefs: { ...base.prefs, ownFolder: null } }))
    expect(text()).toBe('')
    render(state({ own: { ...base.own, count: 0 } }))
    expect(text()).toBe('')
  })

  it('explains first, then starts', () => {
    const h = render(state())
    click('Find verse times…')
    expect(text()).toContain('several hours for a whole Bible')
    expect(text()).toContain('about 250 MB, once')
    click('Cancel')
    expect(button('Find verse times…')).toBeDefined()
    click('Find verse times…')
    click('Start')
    expect(h.onStart).toHaveBeenCalled()
  })

  it('offers to carry on, or says all recordings are done', () => {
    const h = render(state({ own: { ...base.own, withTimes: 312 } }))
    click('Carry on finding verse times (851 chapters left)')
    expect(h.onStart).toHaveBeenCalled()
    render(state({ own: { ...base.own, withTimes: 1163 } }))
    expect(button('Find verse times for new recordings')!.disabled).toBe(true)
    expect(text()).toContain('All your recordings have verse times.')
  })

  it('shows the download and the run, with pause, resume and stop', () => {
    let h = render(state({}, { kind: 'downloading', bytesDone: 120e6, bytesTotal: 250e6 }))
    expect(text()).toContain('Downloading the speech tool: 120 of 250 MB')
    click('Cancel')
    expect(h.onStop).toHaveBeenCalled()
    h = render(state({}, { kind: 'running', done: 311, total: 1163, chapter: 'John 03', secondsLeft: 3 * 3600 + 600, paused: false }))
    expect(text()).toContain('Finding verse times: chapter 312 of 1,163 (John 03) — about 3 hours left')
    click('Pause')
    expect(h.onPause).toHaveBeenCalledWith(true)
    click('Stop')
    expect(h.onStop).toHaveBeenCalled()
    h = render(state({}, { kind: 'running', done: 1, total: 1163, chapter: 'Genesis 02', secondsLeft: null, paused: true }))
    expect(text()).toContain('Paused: chapter 2 of 1,163 (Genesis 02) — working out the time left…')
    click('Resume')
    expect(h.onPause).toHaveBeenCalledWith(false)
  })

  it('says "1 chapter" for one chapter found, and shows a getting-ready line before the first chapter', () => {
    render(state({}, { kind: 'finished', found: 1, failed: [], fallback: false }))
    expect(text()).toContain('Verse times found for 1 chapter.')
    render(state({}, { kind: 'running', done: 0, total: 0, chapter: '', secondsLeft: null, paused: false }))
    expect(text()).toContain('Getting ready…')
  })

  it('says how the run ended', () => {
    render(state({ own: { ...base.own, withTimes: 1160 } }, { kind: 'finished', found: 1160, failed: ['a.mp3', 'b.mp3', 'c.mp3'], fallback: true }))
    expect(text()).toContain('Verse times found for 1,160 chapters.')
    expect(text()).toContain('3 recordings could not be read:')
    expect(text()).toContain('b.mp3')
    expect(text()).toContain('They play from the start of the chapter.')
    expect(text()).toContain("Your recordings folder can't be written to, so the verse times are kept on this computer only.")
    render(state({}, { kind: 'error', message: 'The speech tool did not download correctly. Try again.' }))
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('The speech tool did not download correctly. Try again.')
  })

  it('says when this copy cannot find verse times', () => {
    render(state({ speechAvailable: false }))
    expect(text()).toBe('Finding verse times is not set up in this copy of Bible Display.')
  })
})

describe('formatTimeLeft', () => {
  it('rounds to hours, or minutes under an hour and a half', () => {
    expect(formatTimeLeft(3 * 3600 + 600)).toBe('about 3 hours left')
    expect(formatTimeLeft(5400)).toBe('about 2 hours left')
    expect(formatTimeLeft(4000)).toBe('about 67 minutes left')
    expect(formatTimeLeft(20)).toBe('about 1 minute left')
  })
})
