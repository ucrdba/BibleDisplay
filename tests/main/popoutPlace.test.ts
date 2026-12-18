import { describe, expect, it } from 'vitest'
import { popoutBounds, type PopoutPlaceInput } from '../../src/main/popoutPlace'

const monitor = (id: number, x: number, width = 1920, height = 1080) => ({
  id,
  bounds: { x, y: 0, width, height },
  workArea: { x, y: 0, width, height: height - 40 },
})
const LEFT = monitor(1, 0)
const RIGHT = monitor(2, 1920)
const control = { x: 100, y: 50, width: 1400, height: 860 }
const input = (over: Partial<PopoutPlaceInput> = {}): PopoutPlaceInput => ({
  saved: null,
  displays: [LEFT, RIGHT],
  control,
  avoidId: null,
  size: { width: 420, height: 600 },
  ...over,
})

describe('popoutBounds', () => {
  it('opens where it was left, on any monitor', () => {
    const saved = { x: 2200, y: 100, width: 500, height: 700 }
    expect(popoutBounds(input({ saved }))).toEqual(saved)
  })

  it('opens the first time beside the study window, inside its monitor', () => {
    const b = popoutBounds(input())
    expect(b.width).toBe(420)
    expect(b.height).toBe(600)
    expect(b.x + b.width).toBeLessThanOrEqual(LEFT.workArea.x + LEFT.workArea.width)
    expect(b.x).toBeGreaterThanOrEqual(control.x)
    expect(b.y).toBeGreaterThanOrEqual(control.y)
  })

  it('never reopens on the monitor the display is using', () => {
    const saved = { x: 2200, y: 100, width: 500, height: 700 }
    const b = popoutBounds(input({ saved, avoidId: 2 }))
    expect(b.width).toBe(500)
    expect(b.height).toBe(700)
    expect(b.x).toBeLessThan(1920)
  })

  it('comes back to the study window\u2019s monitor when its monitor is gone', () => {
    const saved = { x: 2200, y: 100, width: 500, height: 700 }
    const b = popoutBounds(input({ saved, displays: [LEFT] }))
    expect(b.x + b.width).toBeLessThanOrEqual(1920)
    expect(b.width).toBe(500)
  })

  it('shrinks to fit a small monitor', () => {
    const small = monitor(1, 0, 800, 600)
    const b = popoutBounds(input({ displays: [small], control: { x: 0, y: 0, width: 800, height: 560 }, size: { width: 1000, height: 900 } }))
    expect(b.width).toBeLessThanOrEqual(800)
    expect(b.height).toBeLessThanOrEqual(560)
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.y).toBeGreaterThanOrEqual(0)
  })

  it('uses the first monitor when the study window is on none of them', () => {
    const b = popoutBounds(input({ control: { x: 9000, y: 9000, width: 100, height: 100 } }))
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(1920)
  })
})
