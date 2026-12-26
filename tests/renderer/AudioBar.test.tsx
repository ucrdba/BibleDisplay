// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AudioBar, formatTime } from '../../src/renderer/src/control/AudioBar'
import type { ChapterAudioView } from '../../src/renderer/src/control/useChapterAudio'
import { BOOKS } from '../../src/shared/books'

const ACTS_13 = { bookId: BOOKS.find(b => b.osis === 'Acts')!.id, chapter: 13 }
let root: Root | null = null
let host: HTMLElement

function view(patch: Partial<ChapterAudioView> = {}): ChapterAudioView {
  return {
    status: 'ready',
    audio: { source: 'librivox', filling: true, voice: 'LibriVox (no Scourby for Acts)', parts: [], verseStarts: null, fixKey: null, fixedVerses: [] },
    position: 192,
    length: 465,
    toggle: vi.fn(),
    seek: vi.fn(),
    playFrom: vi.fn(),
    fixVerse: vi.fn(async () => null),
    ...patch,
  }
}

function render(player: ChapterAudioView, extra: { volume?: number; muted?: boolean; onVolume?: (v: number) => void; onMute?: () => void; onSpeed?: () => void; onSettings?: () => void; chapter?: typeof ACTS_13 } = {}) {
  host = document.createElement('div')
  root = createRoot(host)
  act(() =>
    root!.render(
      <AudioBar
        chapter={extra.chapter ?? ACTS_13}
        player={player}
        volume={extra.volume ?? 60}
        muted={extra.muted ?? false}
        onVolume={extra.onVolume ?? vi.fn()}
        onMute={extra.onMute ?? vi.fn()}
        speed={1.25}
        onSpeed={extra.onSpeed ?? vi.fn()}
        onSettings={extra.onSettings ?? vi.fn()}
      />,
    ),
  )
}

const btn = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)

afterEach(() => {
  act(() => root?.unmount())
  root = null
})

describe('formatTime', () => {
  it('shows minutes and seconds, and hours past an hour', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(192.7)).toBe('3:12')
    expect(formatTime(3725)).toBe('1:02:05')
  })
})

describe('AudioBar', () => {
  it('shows the chapter, the time, the speed and the voice', () => {
    render(view())
    expect(host.textContent).toContain('Acts 13')
    expect(host.textContent).toContain('3:12 / 7:45')
    expect(host.textContent).toContain('1.25×')
    expect(host.textContent).toContain('LibriVox (no Scourby for Acts)')
    expect(btn('Play')!.disabled).toBe(false)
  })

  it('plays, pauses, jumps, changes speed and opens the settings', () => {
    const player = view()
    const onSpeed = vi.fn()
    const onSettings = vi.fn()
    render(player, { onSpeed, onSettings })
    act(() => btn('Play')!.click())
    expect(player.toggle).toHaveBeenCalled()
    const range = host.querySelector<HTMLInputElement>('input[type="range"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(range, '300')
      range.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(player.seek).toHaveBeenCalledWith(300)
    act(() => btn('Speed 1.25×')!.click())
    expect(onSpeed).toHaveBeenCalled()
    act(() => btn('Audio settings')!.click())
    expect(onSettings).toHaveBeenCalled()
  })

  it('has a volume slider and a mute button', () => {
    const onVolume = vi.fn()
    const onMute = vi.fn()
    render(view(), { onVolume, onMute })
    const slider = () => host.querySelector<HTMLInputElement>('input[aria-label="Volume"]')!
    expect(slider().value).toBe('60')
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(slider(), '25')
      slider().dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(onVolume).toHaveBeenCalledWith(25)
    act(() => btn('Mute')!.click())
    expect(onMute).toHaveBeenCalled()
    act(() => root!.unmount())
    render(view(), { muted: true })
    expect(slider().value).toBe('0')
    expect(btn('Unmute')!.textContent).toBe('🔇')
  })

  it('shows Pause while playing', () => {
    render(view({ status: 'playing' }))
    expect(btn('Pause')).not.toBeNull()
  })

  it('offers to set up audio when there is none', () => {
    const onSettings = vi.fn()
    render(view({ status: 'unset', audio: null }), { onSettings })
    const setUp = [...host.querySelectorAll('button')].find(b => b.textContent === 'Set up audio…')!
    act(() => setUp.click())
    expect(onSettings).toHaveBeenCalled()
    expect(btn('Play')).toBeNull()
  })

  it('says when the LibriVox reading leaves the chapter out', () => {
    render(view({ status: 'none', audio: null }), { chapter: { bookId: BOOKS.find(b => b.osis === 'Job')!.id, chapter: 14 } })
    expect(host.textContent).toContain("Job 14 isn't in the LibriVox reading")
    expect(btn('Play')!.disabled).toBe(true)
  })

  it('says when no voice has the chapter, or a file will not play', () => {
    render(view({ status: 'none', audio: null }))
    expect(host.textContent).toContain('No recording for Acts 13')
    expect(btn('Play')!.disabled).toBe(true)
    act(() => root!.unmount())
    render(view({ status: 'error' }))
    expect(host.textContent).toContain("Can't play this recording")
    expect(btn('Play')!.disabled).toBe(true)
  })
})
