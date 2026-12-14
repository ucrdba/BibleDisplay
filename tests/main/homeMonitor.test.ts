import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HomeMonitor } from '../../src/main/homeMonitor'

let on: number
let changed: ReturnType<typeof vi.fn<() => void>>
let home: HomeMonitor

beforeEach(() => {
  vi.useFakeTimers()
  on = 1
  changed = vi.fn<() => void>()
  home = new HomeMonitor(() => on, changed, 250)
  home.seen()
})
afterEach(() => vi.useRealTimers())

const moveTo = (id: number) => {
  on = id
  home.moved()
}

describe('HomeMonitor', () => {
  it('reports once, when the study window has settled on another monitor', () => {
    moveTo(1)
    moveTo(2)
    moveTo(2)
    expect(changed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(250)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('ignores a drag that crosses over and comes back', () => {
    moveTo(2)
    vi.advanceTimersByTime(100)
    moveTo(1)
    vi.advanceTimersByTime(1000)
    expect(changed).not.toHaveBeenCalled()
  })

  it('does not go stale when a monitor change already moved the study window', () => {
    on = 2
    home.seen()
    moveTo(1)
    vi.advanceTimersByTime(250)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('reports nothing after the study window is closed', () => {
    moveTo(2)
    home.stop()
    vi.advanceTimersByTime(1000)
    expect(changed).not.toHaveBeenCalled()
  })
})
