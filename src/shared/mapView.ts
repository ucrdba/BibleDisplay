import type { MapView } from './maps'

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/** How a map is drawn in a box: screen pixels per map pixel, and the map point at the box's centre. */
export interface Camera {
  scale: number
  x: number
  y: number
}

export const WHOLE_VIEW: MapView = { cx: 0.5, cy: 0.5, w: 1, h: 1 }

/** The closest zoom: one map pixel is this many screen pixels. */
export const MAX_SCALE = 4

export const fitScale = (map: Size, box: Size) => Math.min(box.width / map.width, box.height / map.height)

/** No smaller than the whole map, no closer than MAX_SCALE, and the centre stays on the map. */
export function clampCamera(cam: Camera, map: Size, box: Size): Camera {
  const min = fitScale(map, box)
  return {
    scale: Math.min(Math.max(cam.scale, min), Math.max(min, MAX_SCALE)),
    x: Math.min(Math.max(cam.x, 0), map.width),
    y: Math.min(Math.max(cam.y, 0), map.height),
  }
}

/** The camera that shows all of the viewed part, centred on it, as large as the box allows. */
export function viewToCamera(v: MapView, map: Size, box: Size): Camera {
  return {
    scale: Math.min(box.width / (v.w * map.width), box.height / (v.h * map.height)),
    x: v.cx * map.width,
    y: v.cy * map.height,
  }
}

export function cameraToView(cam: Camera, map: Size, box: Size): MapView {
  return {
    cx: cam.x / map.width,
    cy: cam.y / map.height,
    w: box.width / cam.scale / map.width,
    h: box.height / cam.scale / map.height,
  }
}

/** Zooms by `factor`, keeping the map point under `at` (box pixels) where it is. */
export function zoomAt(cam: Camera, factor: number, at: Point, map: Size, box: Size): Camera {
  const scale = clampCamera({ ...cam, scale: cam.scale * factor }, map, box).scale
  const dx = at.x - box.width / 2
  const dy = at.y - box.height / 2
  const px = cam.x + dx / cam.scale
  const py = cam.y + dy / cam.scale
  return clampCamera({ scale, x: px - dx / scale, y: py - dy / scale }, map, box)
}

/** Moves the map with the pointer by (dx, dy) screen pixels. */
export const panBy = (cam: Camera, dx: number, dy: number, map: Size, box: Size): Camera =>
  clampCamera({ ...cam, x: cam.x - dx / cam.scale, y: cam.y - dy / cam.scale }, map, box)

/** The CSS transform for a map picture at its natural size, placed at 0,0 with transform-origin 0 0. */
export const cameraTransform = (cam: Camera, box: Size) =>
  `translate(${box.width / 2 - cam.x * cam.scale}px, ${box.height / 2 - cam.y * cam.scale}px) scale(${cam.scale})`

const within = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/** A saved or received view, or null if it is not one. */
export function normalizeMapView(raw: unknown): MapView | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { cx, cy, w, h } = raw as Record<string, unknown>
  return within(cx, 0, 1) && within(cy, 0, 1) && within(w, 1e-4, 100) && within(h, 1e-4, 100) ? { cx, cy, w, h } : null
}
