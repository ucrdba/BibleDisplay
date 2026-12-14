import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DisplayWindow, type WindowLike } from '../../src/main/displayWindow'

class FakeWindow implements WindowLike {
  private readonly handlers: Record<string, (() => void)[]> = {}
  closing = false
  on(event: string, cb: () => void) {
    ;(this.handlers[event] ??= []).push(cb)
  }
  once(event: string, cb: () => void) {
    this.on(event, cb)
  }
  emit(event: string) {
    for (const cb of this.handlers[event] ?? []) cb()
  }
  close() {
    this.closing = true
  }
}

let windows: FakeWindow[]
let events: { onReady: () => void; onResize: () => void; onClosed: () => void; onUserMoved: () => void }
let display: DisplayWindow<FakeWindow>

beforeEach(() => {
  windows = []
  events = { onReady: vi.fn(), onResize: vi.fn(), onClosed: vi.fn(), onUserMoved: vi.fn() }
  display = new DisplayWindow(() => {
    const w = new FakeWindow()
    windows.push(w)
    return w
  }, events)
})

describe('DisplayWindow', () => {
  it('has no window until started, and only ever one', () => {
    expect(display.current).toBeNull()
    display.start()
    display.start()
    expect(windows).toHaveLength(1)
    expect(display.current).toBe(windows[0])
  })

  it('reports being ready, resized, and closed by the user', () => {
    display.start()
    windows[0].emit('ready-to-show')
    windows[0].emit('resize')
    windows[0].emit('closed')
    expect(events.onReady).toHaveBeenCalledTimes(1)
    expect(events.onResize).toHaveBeenCalledTimes(1)
    expect(events.onClosed).toHaveBeenCalledTimes(1)
    expect(display.current).toBeNull()
  })

  it('reports when the user has moved or resized the window', () => {
    display.start()
    windows[0].emit('resized')
    windows[0].emit('moved')
    windows[0].emit('close') // not every keyboard move is reported, so it is read once more here
    expect(events.onUserMoved).toHaveBeenCalledTimes(3)
  })

  it('closes on stop without reporting it', () => {
    display.start()
    display.stop()
    expect(windows[0].closing).toBe(true)
    windows[0].emit('closed')
    expect(events.onClosed).not.toHaveBeenCalled()
    display.stop() // nothing open: does nothing
  })

  it('ignores late ready and resize events from a stopped window', () => {
    display.start()
    const stopped = windows[0]
    display.stop()
    stopped.emit('ready-to-show')
    stopped.emit('resize')
    expect(events.onReady).not.toHaveBeenCalled()
    expect(events.onResize).not.toHaveBeenCalled()
  })

  it('can start again while the old window is still closing', () => {
    display.start()
    display.stop()
    display.start()
    windows[0].emit('closed')
    expect(display.current).toBe(windows[1])
    expect(events.onClosed).not.toHaveBeenCalled()
  })
})
