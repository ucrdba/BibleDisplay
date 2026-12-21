// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioSettings } from '../../src/renderer/src/control/AudioSettings'
import type { AudioState } from '../../src/shared/audio'
import { FAKE_AUDIO_STATE } from '../helpers/fakeControlApi'

let root: Root | null = null
let host: HTMLElement
const handlers = () => ({
  onPrefs: vi.fn(), onChooseFolder: vi.fn(), onDownload: vi.fn(), onCancel: vi.fn(), onClose: vi.fn(),
  onFindVerseTimes: vi.fn(), onPauseFinder: vi.fn(), onStopFinder: vi.fn(),
})

function render(state: AudioState, h = handlers()) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<AudioSettings state={state} {...h} />))
  return h
}

const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text || b.getAttribute('aria-label') === text)!
const text = () => host.textContent ?? ''

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('AudioSettings', () => {
  it('offers the LibriVox download into the default folder', () => {
    const h = render(FAKE_AUDIO_STATE)
    expect(text()).toContain('C:\\Docs\\Bible Display Audio')
    expect(text()).toContain('Michael Armenta')
    act(() => button('Download (2.9 GB)').click())
    expect(h.onDownload).toHaveBeenCalled()
    act(() => button('Change…').click())
    expect(h.onChooseFolder).toHaveBeenCalledWith('librivox')
  })

  it('shows progress and can cancel', () => {
    const h = render({
      ...FAKE_AUDIO_STATE,
      download: { kind: 'running', filesDone: 34, filesTotal: 127, bytesDone: 1.1e9, bytesTotal: 2.9e9 },
    })
    expect(text()).toContain('Downloading 34 of 127 — 1.1 GB of 2.9 GB')
    expect(host.querySelector('progress')).not.toBeNull()
    expect(button('Change…').disabled).toBe(true)
    act(() => button('Cancel').click())
    expect(h.onCancel).toHaveBeenCalled()
  })

  it('says when the reading is ready, or partly there, or what went wrong', () => {
    render({ ...FAKE_AUDIO_STATE, librivox: { count: 1185, ready: true, totalBytes: 2.9e9 } })
    expect(text()).toContain('Ready: all 1,185 chapters in the reading')
    act(() => root!.unmount())
    render({ ...FAKE_AUDIO_STATE, librivox: { count: 1000, ready: false, totalBytes: 2.9e9 }, download: { kind: 'error', message: 'Could not download x' } })
    expect(text()).toContain('1,000 of 1,185 chapters downloaded.')
    expect(button('Download the rest')).toBeDefined()
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not download x')
  })

  it('shows own recordings, their name, and what did not match', () => {
    const state: AudioState = {
      ...FAKE_AUDIO_STATE,
      prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'C:\\Scourby', ownName: 'Scourby', preferred: 'own' },
      own: { count: 1161, withTimes: 0, summary: '1,161 chapters found. Missing: Acts', unmatched: ['notes.mp3'], duplicates: ['Gen_1.mp3'] },
    }
    const h = render(state)
    expect(text()).toContain('C:\\Scourby')
    expect(text()).toContain('1,161 chapters found. Missing: Acts')
    expect(text()).toContain('Gen_1.mp3')
    expect(text()).not.toContain('notes.mp3')
    act(() => button('Show unmatched files (1)').click())
    expect(text()).toContain('notes.mp3')
    act(() => button('Choose…').click())
    expect(h.onChooseFolder).toHaveBeenCalledWith('own')
    expect(host.querySelector<HTMLInputElement>('input[value="own"]')!.checked).toBe(true)
  })

  it('offers to find verse times for own recordings', () => {
    const h = render({ ...FAKE_AUDIO_STATE, prefs: { ...FAKE_AUDIO_STATE.prefs, ownFolder: 'D:\\Scourby' }, own: { ...FAKE_AUDIO_STATE.own, count: 3, withTimes: 1 }, speechAvailable: true })
    act(() => button('Carry on finding verse times (2 chapters left)').click())
    expect(h.onFindVerseTimes).toHaveBeenCalled()
  })

  it('saves the preferred voice, the name and auto-continue', () => {
    const h = render(FAKE_AUDIO_STATE)
    act(() => host.querySelector<HTMLInputElement>('input[value="own"]')!.click())
    expect(h.onPrefs).toHaveBeenCalledWith({ preferred: 'own' })
    const name = host.querySelector<HTMLInputElement>('input[aria-label="Name of your recordings"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Scourby')
      name.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => name.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    expect(h.onPrefs).toHaveBeenCalledWith({ ownName: 'Scourby' })
    act(() => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click())
    expect(h.onPrefs).toHaveBeenCalledWith({ autoContinue: true })
  })

  const nameBox = () => host.querySelector<HTMLInputElement>('input[aria-label="Name of your recordings"]')!
  const typeName = (value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(nameBox(), value)
      nameBox().dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => nameBox().dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
  }
  const withName = (ownName: string): AudioState => ({ ...FAKE_AUDIO_STATE, prefs: { ...FAKE_AUDIO_STATE.prefs, ownName } })

  it('follows the saved name when the state changes', () => {
    render(withName('Scourby'))
    expect(nameBox().value).toBe('Scourby')
    act(() => root!.render(<AudioSettings state={withName('Dewey')} {...handlers()} />))
    expect(nameBox().value).toBe('Dewey')
  })

  it('saves the trimmed name', () => {
    const h = render(FAKE_AUDIO_STATE)
    typeName('Scourby ')
    expect(h.onPrefs).toHaveBeenCalledWith({ ownName: 'Scourby' })
  })

  it('tidies the box when the trimmed name is already saved', () => {
    const h = render(withName('Scourby'))
    typeName('Scourby ')
    expect(h.onPrefs).not.toHaveBeenCalled()
    expect(nameBox().value).toBe('Scourby')
  })

  it('shows the default name again after the box is cleared', () => {
    const h = render(withName('Scourby'))
    typeName('')
    expect(h.onPrefs).toHaveBeenCalledWith({ ownName: '' })
    act(() => root!.render(<AudioSettings state={FAKE_AUDIO_STATE} {...h} />))
    expect(nameBox().value).toBe(FAKE_AUDIO_STATE.prefs.ownName)
  })

  it('leaves out the sizes while the total is not known yet', () => {
    render({ ...FAKE_AUDIO_STATE, download: { kind: 'running', filesDone: 0, filesTotal: 127, bytesDone: 0, bytesTotal: 0 } })
    expect(text()).toContain('Downloading 0 of 127')
    expect(text()).not.toContain(' GB of ')
  })

  it('closes with Esc or the close button', () => {
    const h = render(FAKE_AUDIO_STATE)
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    act(() => button('Close audio settings').click())
    expect(h.onClose).toHaveBeenCalledTimes(2)
  })
})
