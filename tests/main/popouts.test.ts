import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: class {} }))

import { Popouts, popoutRequest } from '../../src/main/popouts'
import { emptyPopouts } from '../../src/shared/popouts'

describe('popoutRequest', () => {
  it('allows only an empty window named for a section', () => {
    expect(popoutRequest({ url: 'about:blank', frameName: 'popout:commentary' })).toBe('commentary')
    expect(popoutRequest({ url: 'about:blank', frameName: 'popout:find' })).toBeNull()
    expect(popoutRequest({ url: 'about:blank', frameName: '' })).toBeNull()
    expect(popoutRequest({ url: 'https://example.com/', frameName: 'popout:maps' })).toBeNull()
    expect(popoutRequest({ url: 'file:///C:/x.html', frameName: 'popout:maps' })).toBeNull()
  })
})

class FakeWebContents extends EventEmitter {
  handler: ((d: { url: string; frameName: string }) => unknown) | null = null
  sent: unknown[][] = []
  setWindowOpenHandler(h: (d: { url: string; frameName: string }) => unknown) {
    this.handler = h
  }
  send(...args: unknown[]) {
    this.sent.push(args)
  }
}

class FakeWindow extends EventEmitter {
  webContents = new FakeWebContents()
  bounds = { x: 10, y: 20, width: 400, height: 500 }
  destroyed = false
  minimized = false
  getBounds() {
    return this.bounds
  }
  isMinimized() {
    return this.minimized
  }
  isMaximized() {
    return false
  }
  isDestroyed() {
    return this.destroyed
  }
  restore = vi.fn()
  show = vi.fn()
  focus = vi.fn()
  /** Real windows report 'closed' some time after close() is called. */
  closeLater = false
  close = vi.fn(() => {
    if (this.closeLater) setTimeout(() => this.emit('closed'), 10)
    else this.emit('closed')
  })
}

const setup = () => {
  const store = { getPopouts: vi.fn(() => emptyPopouts()), setPopoutBounds: vi.fn() }
  const control = new FakeWindow()
  const lock = vi.fn()
  const popouts = new Popouts({
    store,
    displays: () => [{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }],
    avoidMonitorId: () => null,
    icon: 'icon.png',
    lock,
  })
  popouts.attach(control as never)
  const open = (frameName: string) => {
    const result = control.webContents.handler!({ url: 'about:blank', frameName }) as { action: string }
    const child = new FakeWindow()
    if (result.action === 'allow') control.webContents.emit('did-create-window', child, { url: 'about:blank', frameName })
    return { result, child }
  }
  return { store, control, popouts, open, lock }
}

describe('Popouts', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('denies every window but a pop-out, which gets the study window as parent', () => {
    const { open, control } = setup()
    expect(open('').result).toEqual({ action: 'deny' })
    const { result } = open('popout:strongs') as unknown as {
      result: { action: string; overrideBrowserWindowOptions: Record<string, unknown> }
    }
    expect(result.action).toBe('allow')
    expect(result.overrideBrowserWindowOptions.parent).toBe(control)
    expect(result.overrideBrowserWindowOptions.title).toBe("Strong's \u2014 Bible Display")
    expect(result.overrideBrowserWindowOptions.width).toBe(420)
  })

  it('locks the navigation of each pop-out it tracks', () => {
    const { open, lock } = setup()
    const { child } = open('popout:maps')
    expect(lock).toHaveBeenCalledWith(child)
  })

  it('saves where a pop-out is moved, once it stops moving', () => {
    const { open, store } = setup()
    const { child } = open('popout:commentary')
    child.bounds = { x: 50, y: 60, width: 470, height: 650 }
    child.emit('move')
    child.emit('resize')
    expect(store.setPopoutBounds).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(store.setPopoutBounds).toHaveBeenCalledTimes(1)
    expect(store.setPopoutBounds).toHaveBeenCalledWith('commentary', { x: 50, y: 60, width: 470, height: 650 })
  })

  it('tells the study window when the user closes a pop-out, but not while the study window closes', () => {
    const { open, control } = setup()
    open('popout:maps').child.emit('closed')
    expect(control.webContents.sent).toEqual([['event:popout-closed', 'maps']])
    const { child } = open('popout:lists')
    control.emit('close')
    child.emit('closed')
    expect(control.webContents.sent).toHaveLength(1)
  })

  it('brings a pop-out to the front', () => {
    const { open, popouts } = setup()
    const { child } = open('popout:search')
    child.minimized = true
    popouts.focus('search')
    expect(child.restore).toHaveBeenCalled()
    expect(child.focus).toHaveBeenCalled()
    popouts.focus('maps')
  })

  it('closes the pop-outs quietly when the study window reloads', () => {
    const { open, control } = setup()
    const { child } = open('popout:browse')
    child.closeLater = true
    control.webContents.emit('did-navigate', {}, 'file:///app/index.html')
    expect(child.close).toHaveBeenCalled()
    vi.advanceTimersByTime(50)
    expect(control.webContents.sent).toEqual([])
  })

  it('leaves the pop-outs open when a navigation starts but is cancelled', () => {
    const { open, control } = setup()
    const { child } = open('popout:maps')
    control.webContents.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'file:///C:/' })
    control.webContents.emit('will-navigate', { preventDefault: () => {} }, 'file:///C:/')
    expect(child.close).not.toHaveBeenCalled()
    child.emit('closed')
    expect(control.webContents.sent).toEqual([['event:popout-closed', 'maps']])
  })
})
