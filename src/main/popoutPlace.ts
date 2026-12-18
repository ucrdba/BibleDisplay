import type { PopoutBounds } from '../shared/popouts'
import { isOn, type PlaceableDisplay, type Rect } from './placeDisplay'

export interface PopoutPlaceInput {
  /** Where the user last left this section's window, if anywhere. */
  saved: PopoutBounds | null
  displays: PlaceableDisplay[]
  /** The study window's bounds. */
  control: Rect
  /** The monitor the display window is using while presenting; a pop-out never reopens there. */
  avoidId: number | null
  /** The first-time size. */
  size: { width: number; height: number }
}

/** How far in from the study window's right edge and top a new pop-out opens. */
const INSET = 32
const TOP = 80

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))

/**
 * Where a section's window opens: where it was left, if that monitor is still connected and is not the one the display
 * is using; otherwise near the right of the study window, inside the study window's monitor.
 */
export function popoutBounds({ saved, displays, control, avoidId, size }: PopoutPlaceInput): PopoutBounds {
  if (saved && displays.some(d => d.id !== avoidId && isOn(saved, d))) return saved
  const home = displays.find(d => isOn(control, d)) ?? displays[0]
  const want = saved ?? size
  if (!home) return { x: control.x + INSET, y: control.y + TOP, width: want.width, height: want.height }
  const a = home.workArea
  const width = Math.min(want.width, a.width)
  const height = Math.min(want.height, a.height)
  const x = clamp(control.x + control.width - width - INSET, a.x, a.x + a.width - width)
  const y = clamp(control.y + TOP, a.y, a.y + a.height - height)
  return { x: Math.round(x), y: Math.round(y), width, height }
}
