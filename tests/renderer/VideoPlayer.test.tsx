// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VideoPlayer } from '../../src/renderer/src/control/VideoPlayer'

const video = { id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: [] }
let host: HTMLElement

function open(onClose = vi.fn(), captions = true) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  const root = createRoot(host)
  act(() => root.render(<VideoPlayer video={video} captions={captions} onClose={onClose} />))
  return { root, onClose }
}

afterEach(() => document.body.replaceChildren())

describe('VideoPlayer', () => {
  it('plays the video from app-video: with English captions on', () => {
    open()
    const v = host.querySelector('video')!
    expect(v.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
    expect(v.hasAttribute('controls')).toBe(true)
    const track = v.querySelector('track')!
    expect(track.getAttribute('src')).toBe('app-video://local/13-lessons-teach.vtt')
    expect(track.getAttribute('kind')).toBe('captions')
    expect(track.hasAttribute('default')).toBe(true)
    expect(host.textContent).toContain('Lessons 3: teaching from a lesson')
  })

  it('has the captions ready but hidden when Show captions is off', () => {
    open(vi.fn(), false)
    const track = host.querySelector('video track')!
    expect(track.getAttribute('src')).toBe('app-video://local/13-lessons-teach.vtt')
    expect(track.hasAttribute('default')).toBe(false)
  })

  it('closes with Esc or ✕, and keeps Esc from reaching the rest of the window', () => {
    const { onClose } = open()
    const later = vi.fn()
    window.addEventListener('keydown', later)
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(e)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(e.defaultPrevented).toBe(true)
    expect(later).not.toHaveBeenCalled()
    window.removeEventListener('keydown', later)
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Close video"]')!.click())
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('leaves Esc to the browser while the video is full screen, but keeps it from the rest of the window', () => {
    const { onClose } = open()
    const later = vi.fn()
    window.addEventListener('keydown', later)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => host.querySelector('video') })
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(e)
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
    expect(later).not.toHaveBeenCalled()
    window.removeEventListener('keydown', later)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => null })
  })
})
