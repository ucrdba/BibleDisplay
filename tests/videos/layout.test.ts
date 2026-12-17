import { describe, expect, it } from 'vitest'
import { chooseMonitor, contentCrop } from '../../videos/tool/layout'

const mon = (id: number, width: number, height: number, scaleFactor: number) => ({
  id,
  bounds: { x: id * 4000, y: 0, width, height },
  workArea: { x: id * 4000, y: 0, width, height: height - 40 },
  scaleFactor,
})

describe('recording layout', () => {
  it('records on the first monitor at 100% scale that is at least 1920 wide', () => {
    const r = chooseMonitor([mon(0, 1707, 960, 1.5), mon(1, 1920, 1080, 1), mon(2, 1920, 1080, 1)])
    expect(r.monitor.id).toBe(1)
    expect(r.warning).toBeNull()
  })

  it('falls back to the first monitor, with a warning, when none fits', () => {
    const r = chooseMonitor([mon(0, 1707, 960, 1.5)])
    expect(r.monitor.id).toBe(0)
    expect(r.warning).toMatch(/1920/)
  })

  it('crops the window frame off a capture: equal side and bottom borders, the title bar on top', () => {
    // A 1920x1080 content area in a 1934x1118 capture: 7 px borders, a 31 px title bar.
    expect(contentCrop({ width: 1934, height: 1118 }, { width: 1920, height: 1080 }, 1)).toEqual({ x: 7, y: 31, width: 1920, height: 1080 })
    // The same at 150%: everything in pixels.
    expect(contentCrop({ width: 2882, height: 1664 }, { width: 1920, height: 1080 }, 1.5)).toEqual({ x: 1, y: 43, width: 2880, height: 1620 })
  })
})
