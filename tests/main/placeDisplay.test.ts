import { describe, expect, it } from 'vitest'
import { placeDisplay, type PlaceableWindow } from '../../src/main/placeDisplay'

type Rect = { x: number; y: number; width: number; height: number }

const mon = (id: number, x: number, scale = 1) => {
  const bounds = { x, y: 0, width: 1920, height: 1080 }
  return { id, scale, bounds, workArea: { ...bounds, height: 1040 } }
}
const ALL = [mon(1, 0, 1.5), mon(2, 1920), mon(3, 3840)]

/** Like Windows: a move to a monitor with another scale resizes the window by the difference. */
function fakeWindow(on: number) {
  let scale = ALL.find(m => m.id === on)!.scale
  const state = { bounds: { x: 0, y: 0, width: 0, height: 0 } as Rect, full: false, shown: false }
  const win: PlaceableWindow = {
    isFullScreen: () => state.full,
    setFullScreen: full => void (state.full = full),
    setBounds: r => {
      const next = ALL.find(m => r.x >= m.bounds.x && r.x < m.bounds.x + m.bounds.width)!.scale
      state.bounds = { ...r, width: (r.width * next) / scale, height: (r.height * next) / scale }
      scale = next
    },
    showInactive: () => void (state.shown = true),
  }
  return { win, state }
}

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

  it('opens in a window when there is only one monitor', () => {
    const { win, state } = fakeWindow(1)
    expect(placeDisplay(win, [ALL[0]], ALL[0], null)).toBe(1)
    expect(state).toMatchObject({ full: false, shown: true })
  })
})
