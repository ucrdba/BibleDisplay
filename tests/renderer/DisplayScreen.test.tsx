// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DisplayScreen } from '../../src/renderer/src/display/DisplayScreen'
import { DEFAULT_STYLES } from '../../src/shared/styles'
import type { DisplayState } from '../../src/shared/types'

const EMPTY: DisplayState = { groups: [], blank: false, strongs: null, map: null }
const JOHN: DisplayState = {
  ...EMPTY,
  groups: [
    {
      label: 'John 11:35',
      verses: [{ bookId: 43, chapter: 11, verse: 35, text: 'Jesus wept.', redLetter: [], highlights: [] }],
    },
  ],
}

let root: Root
let host: HTMLDivElement
let sendState: (s: DisplayState) => void
let sendStyles: (s: typeof DEFAULT_STYLES) => void
let answer: (r: { state: DisplayState; styles: typeof DEFAULT_STYLES }) => void

const logo = () => host.querySelector('.display-logo')

beforeEach(async () => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollTo = vi.fn() as never
  Object.assign(globalThis, { ResizeObserver: class { observe() {} disconnect() {} } })
  const display = {
    onState: (cb: typeof sendState) => {
      sendState = cb
      return () => {}
    },
    onStyles: (cb: typeof sendStyles) => {
      sendStyles = cb
      return () => {}
    },
    onScroll: () => () => {},
    ready: () => new Promise(resolve => (answer = resolve)),
    reportScroll: vi.fn(),
  }
  ;(window as unknown as { bible: unknown }).bible = { display }
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<DisplayScreen />))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('DisplayScreen logo', () => {
  it('does not flash while the window waits for its verses', async () => {
    const seen = () => (host.querySelector('.display__content') as HTMLElement).style.visibility !== 'hidden'
    expect(seen()).toBe(false)
    await act(async () => answer({ state: JOHN, styles: DEFAULT_STYLES }))
    expect(seen()).toBe(true)
    expect(logo()).toBeNull()
    expect(host.textContent).toContain('Jesus wept.')
  })

  it('shows until verses arrive, and again when they are cleared', async () => {
    await act(async () => answer({ state: EMPTY, styles: DEFAULT_STYLES }))
    expect(logo()).not.toBeNull()
    act(() => sendState(JOHN))
    expect(logo()).toBeNull()
    act(() => sendState(EMPTY))
    expect(logo()).not.toBeNull()
  })

  it('shows while blank, and the verses come back after', async () => {
    await act(async () => answer({ state: JOHN, styles: DEFAULT_STYLES }))
    act(() => sendState({ ...JOHN, blank: true }))
    expect(logo()).not.toBeNull()
    expect(host.textContent).not.toContain('Jesus wept.')
    act(() => sendState(JOHN))
    expect(logo()).toBeNull()
    expect(host.textContent).toContain('Jesus wept.')
  })

  it('gives way to a blank screen, and comes back, when the choice changes', async () => {
    await act(async () => answer({ state: EMPTY, styles: DEFAULT_STYLES }))
    act(() => sendStyles({ ...DEFAULT_STYLES, empty: 'blank' }))
    expect(logo()).toBeNull()
    expect(host.textContent).toBe('')
    act(() => sendStyles(DEFAULT_STYLES))
    expect(logo()).not.toBeNull()
  })

  it('does not flash before the choice of a blank screen is known', async () => {
    act(() => sendState(EMPTY))
    expect((host.querySelector('.display__content') as HTMLElement).style.visibility).toBe('hidden')
    await act(async () => answer({ state: EMPTY, styles: { ...DEFAULT_STYLES, empty: 'blank' } }))
    expect((host.querySelector('.display__content') as HTMLElement).style.visibility).not.toBe('hidden')
    expect(logo()).toBeNull()
  })

  it('shows a map sent to it', async () => {
    await act(async () => answer({ state: EMPTY, styles: DEFAULT_STYLES }))
    act(() => sendState({ ...EMPTY, map: { id: 'biblica-acts-13', title: 'Acts 13', credit: 'Map: credit', width: 4000, height: 3000, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } } }))
    expect(host.querySelector('.map-display')).not.toBeNull()
    expect(logo()).toBeNull()
    expect(host.textContent).toContain('Map: credit')
  })
})
