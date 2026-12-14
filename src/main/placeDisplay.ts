import { displayPlacement, type DisplayLike } from './displayPick'

type Rect = DisplayLike['bounds']

/** The parts of a BrowserWindow used here. */
export interface PlaceableWindow {
  isFullScreen(): boolean
  setFullScreen(full: boolean): void
  setBounds(bounds: Rect): void
  showInactive(): void
}

export interface PlaceableDisplay extends DisplayLike {
  workArea: Rect
}

/**
 * Puts the display window fullscreen on the target monitor (the preferred one if connected,
 * otherwise the first one the study window is not on). On the study window's own monitor (home),
 * chosen or the only one, it is an ordinary window, so it does not cover the study window.
 * Returns the id of the monitor it is on.
 */
export function placeDisplay<T extends PlaceableDisplay>(
  win: PlaceableWindow,
  displays: T[],
  home: T,
  preferredId: number | null,
): number {
  const { target, secondMonitor } = displayPlacement(displays, home.id, preferredId)
  if (win.isFullScreen()) win.setFullScreen(false)
  if (target && secondMonitor) {
    win.setBounds(target.bounds)
    win.setFullScreen(true)
    win.showInactive()
    return target.id
  }
  const { x, y, width, height } = home.workArea
  const bounds = {
    x: x + Math.round(width * 0.2),
    y: y + Math.round(height * 0.15),
    width: Math.round(width * 0.6),
    height: Math.round(height * 0.6),
  }
  win.setBounds(bounds)
  // Windows rescales a window that moves to a monitor with another scale, so set the size again there.
  win.setBounds(bounds)
  win.showInactive()
  return home.id
}
