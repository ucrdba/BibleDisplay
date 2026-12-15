import { describe, expect, it } from 'vitest'
import {
  cameraToView,
  cameraTransform,
  clampCamera,
  MAX_SCALE,
  normalizeMapView,
  panBy,
  viewToCamera,
  WHOLE_VIEW,
  zoomAt,
} from '../../src/shared/mapView'

const MAP = { width: 1000, height: 500 }
const BOX = { width: 500, height: 500 }
const whole = () => viewToCamera(WHOLE_VIEW, MAP, BOX)

describe('viewToCamera and cameraToView', () => {
  it('fits the whole map, centred', () => {
    expect(whole()).toEqual({ scale: 0.5, x: 500, y: 250 })
  })

  it('round-trips a camera through a view', () => {
    const cam = { scale: 1.3, x: 420, y: 180 }
    const back = viewToCamera(cameraToView(cam, MAP, BOX), MAP, BOX)
    expect(back.scale).toBeCloseTo(1.3)
    expect(back.x).toBeCloseTo(420)
    expect(back.y).toBeCloseTo(180)
  })

  it('shows at least the viewed part on a screen of another shape, and more around it', () => {
    const view = { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 } // 500 x 250 map pixels
    const wide = { width: 1920, height: 1080 }
    const cam = viewToCamera(view, MAP, wide)
    expect(wide.width / cam.scale).toBeGreaterThanOrEqual(500 - 1e-9)
    expect(wide.height / cam.scale).toBeGreaterThanOrEqual(250 - 1e-9)
    expect(Math.min(wide.width / cam.scale - 500, wide.height / cam.scale - 250)).toBeCloseTo(0)
    expect(cam).toMatchObject({ x: 500, y: 250 })
  })
})

describe('zoomAt', () => {
  it('zooms toward the centre', () => {
    expect(zoomAt(whole(), 2, { x: 250, y: 250 }, MAP, BOX)).toEqual({ scale: 1, x: 500, y: 250 })
  })

  it('keeps the map point under the pointer where it is', () => {
    const cam = zoomAt(whole(), 2, { x: 100, y: 250 }, MAP, BOX)
    // Before: the pointer was over map x = 500 + (100 - 250) / 0.5 = 200.
    expect(cam.x + (100 - 250) / cam.scale).toBeCloseTo(200)
    expect(cam.scale).toBe(1)
  })

  it('stops at the whole map and at the closest zoom', () => {
    expect(zoomAt(whole(), 0.5, { x: 250, y: 250 }, MAP, BOX).scale).toBe(0.5)
    expect(zoomAt(whole(), 100, { x: 250, y: 250 }, MAP, BOX).scale).toBe(MAX_SCALE)
  })
})

describe('panBy and clampCamera', () => {
  it('moves the map with the pointer', () => {
    expect(panBy({ scale: 1, x: 500, y: 250 }, 50, -20, MAP, BOX)).toEqual({ scale: 1, x: 450, y: 270 })
  })

  it('cannot drag the map entirely out of view', () => {
    expect(panBy({ scale: 1, x: 500, y: 250 }, 5000, -5000, MAP, BOX)).toEqual({ scale: 1, x: 0, y: 500 })
  })

  it('allows the whole-map scale even when it is above the closest zoom', () => {
    expect(clampCamera({ scale: 1, x: 5, y: 5 }, { width: 10, height: 10 }, BOX)).toEqual({ scale: 50, x: 5, y: 5 })
  })
})

describe('cameraTransform', () => {
  it('places the map so the camera point is at the box centre', () => {
    expect(cameraTransform({ scale: 0.5, x: 500, y: 250 }, BOX)).toBe('translate(0px, 125px) scale(0.5)')
  })
})

describe('normalizeMapView', () => {
  it('accepts a view and refuses anything else', () => {
    expect(normalizeMapView({ cx: 0.2, cy: 0.8, w: 0.5, h: 2 })).toEqual({ cx: 0.2, cy: 0.8, w: 0.5, h: 2 })
    expect(normalizeMapView({ cx: 2, cy: 0.5, w: 1, h: 1 })).toBeNull()
    expect(normalizeMapView({ cx: 0.5, cy: 0.5, w: 0, h: 1 })).toBeNull()
    expect(normalizeMapView({ cx: 0.5, cy: 0.5, w: Number.NaN, h: 1 })).toBeNull()
    expect(normalizeMapView(null)).toBeNull()
  })
})
