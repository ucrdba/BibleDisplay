import { describe, expect, it } from 'vitest'
import { placeDisplay, sameRect, type PlaceableWindow } from '../../src/main/placeDisplay'

type Rect = { x: number; y: number; width: number; height: number }

const mon = (id: number, x: number, scale = 1) => {
  const bounds = { x, y: 0, width: 1920, height: 1080 }
  return { id, scale, bounds, workArea: { ...bounds, height: 1040 } }
}
const ALL = [mon(1, 0, 1.5), mon(2, 1920), mon(3, 3840)]

/** Like Windows: a move to a monitor with another scale resizes the window by the difference. */
function fakeWindow(on: number) {
  let scale = ALL.find(m => m.id === on)!.scale
  const state = { bounds: { x: 0, y: 0, width: 0, height: 0 } as Rect, full: false, shown: false, max: false, switches: 0 }
  const win: PlaceableWindow = {
    isVisible: () => state.shown,
    isMaximized: () => state.max,
    unmaximize: () => void (state.max = false),
    isMinimized: () => false,
    restore: () => {},
    getBounds: () => state.bounds,
    isFullScreen: () => state.full,
    setFullScreen: full => {
      state.full = full
      state.switches++
    },
    setBounds: r => {
      if (state.max) return // Windows keeps a maximized window where it is
      const next = ALL.find(m => r.x >= m.bounds.x && r.x < m.bounds.x + m.bounds.width)!.scale
      state.bounds = { ...r, width: (r.width * next) / scale, height: (r.height * next) / scale }
      scale = next
    },
    showInactive: () => void (state.shown = true),
  }
  return { win, state }
}

describe('sameRect', () => {
  it('compares exactly, or with some slack', () => {
    const r = { x: 0, y: 0, width: 800, height: 500 }
    expect(sameRect(r, { ...r })).toBe(true)
    expect(sameRect(r, { ...r, width: 801 })).toBe(false)
    expect(sameRect(r, { ...r, width: 801 }, 1)).toBe(true)
    expect(sameRect(r, { ...r, width: 802 }, 1)).toBe(false)
  })
})

describe('placeDisplay', () => {
  it('fills the main monitor too, when the study window is on another one', () => {
    const { win, state } = fakeWindow(2)
    expect(placeDisplay(win, ALL, ALL[1], 1)).toBe(1)
    expect(state).toMatchObject({ full: true, shown: true })
    expect(state.bounds.x).toBe(0)
  })

  it('never covers the study window on automatic', () => {
    const { win, state } = fakeWindow(1)
    expect(placeDisplay(win, ALL, ALL[1], null)).toBe(1)
    expect(state.full).toBe(true)
    expect(placeDisplay(win, ALL, ALL[0], null)).toBe(2)
    expect(state.full).toBe(true)
  })

  it('opens in a window of the right size on the study window’s own monitor', () => {
    const { win, state } = fakeWindow(2)
    state.full = true
    expect(placeDisplay(win, ALL, ALL[0], 1)).toBe(1)
    expect(state.full).toBe(false)
    expect(state.bounds).toEqual({ x: 384, y: 156, width: 1152, height: 624 })
  })

  it('leaves a window the user has resized or maximized alone', () => {
    const { win, state } = fakeWindow(1)
    placeDisplay(win, ALL, ALL[0], 1)
    const mine = { x: 10, y: 20, width: 600, height: 400 }
    win.setBounds(mine)
    expect(placeDisplay(win, ALL, ALL[0], 1)).toBe(1) // e.g. a monitor was plugged in
    expect(state.bounds).toEqual(mine)
    state.max = true
    placeDisplay(win, ALL, ALL[0], 1)
    expect(state.max).toBe(true)
  })

  it('does not flicker when the display already fills the right monitor', () => {
    const { win, state } = fakeWindow(2)
    placeDisplay(win, ALL, ALL[0], 2)
    const before = state.switches
    expect(placeDisplay(win, ALL, ALL[2], 2)).toBe(2) // the study window moved between the two others
    expect(state.switches).toBe(before)
  })

  it('stops covering a monitor the study window has moved to', () => {
    const { win, state } = fakeWindow(2)
    placeDisplay(win, ALL, ALL[0], null)
    expect(placeDisplay(win, ALL, ALL[1], null)).toBe(1)
    expect(state.full).toBe(true)
    expect(placeDisplay(win, ALL, ALL[0], 1)).toBe(1)
    expect(state.full).toBe(false)
  })

  it('fills another monitor after the window was maximized', () => {
    const { win, state } = fakeWindow(1)
    placeDisplay(win, ALL, ALL[0], 1)
    state.max = true
    expect(placeDisplay(win, ALL, ALL[0], 3)).toBe(3)
    expect(state).toMatchObject({ full: true, max: false })
    expect(state.bounds.x).toBe(3840)
  })

  it('opens where the user last left it, if that is on the study window\u2019s monitor', () => {
    const saved = { x: 100, y: 50, width: 700, height: 400 }
    const a = fakeWindow(1)
    placeDisplay(a.win, ALL, ALL[0], 1, saved)
    expect(a.state.bounds).toEqual(saved)
    const b = fakeWindow(2)
    placeDisplay(b.win, ALL, ALL[1], 2, saved)
    expect(b.state.bounds).toEqual({ x: 1920 + 384, y: 156, width: 1152, height: 624 })
  })

  it('opens in a window when there is only one monitor', () => {
    const { win, state } = fakeWindow(1)
    expect(placeDisplay(win, [ALL[0]], ALL[0], null)).toBe(1)
    expect(state).toMatchObject({ full: false, shown: true })
  })
})
