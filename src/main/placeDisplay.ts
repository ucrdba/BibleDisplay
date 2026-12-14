import { displayPlacement, type DisplayLike } from './displayPick'

export type Rect = DisplayLike['bounds']

/** The parts of a BrowserWindow used here. */
export interface PlaceableWindow {
  isVisible(): boolean
  getBounds(): Rect
  isMinimized(): boolean
  restore(): void
  isMaximized(): boolean
  unmaximize(): void
  isFullScreen(): boolean
  setFullScreen(full: boolean): void
  setBounds(bounds: Rect): void
  showInactive(): void
}

export interface PlaceableDisplay extends DisplayLike {
  workArea: Rect
}

/** Whether two places are the same, give or take the pixel that scaled monitors may add. */
export const sameRect = (a: Rect, b: Rect, slack = 0) =>
  (['x', 'y', 'width', 'height'] as const).every(k => Math.abs(a[k] - b[k]) <= slack)

/** Whether the middle of the top edge, where the title bar is, lies on the monitor. */
export function isOn(r: Rect, { workArea: a }: PlaceableDisplay): boolean {
  const x = r.x + r.width / 2
  return x >= a.x && x < a.x + a.width && r.y >= a.y && r.y < a.y + a.height
}

/**
 * Puts the display window fullscreen on the target monitor (the preferred one if connected,
 * otherwise the first one the study window is not on). On the study window's own monitor (home),
 * chosen or the only one, it is an ordinary window, so it does not cover the study window.
 * There the user can move and resize it: an open window is left as it is, and a new one opens at
 * `saved`, where the user last left it, if that is on the same monitor.
 * Returns the id of the monitor it is on.
 */
export function placeDisplay<T extends PlaceableDisplay>(
  win: PlaceableWindow,
  displays: T[],
  home: T,
  preferredId: number | null,
  saved: Rect | null = null,
): number {
  const { target, secondMonitor } = displayPlacement(displays, home.id, preferredId)
  const fill = target !== null && secondMonitor
  if (!fill && win.isVisible() && !win.isFullScreen()) return home.id
  if (fill && win.isVisible() && win.isFullScreen() && sameRect(win.getBounds(), target.bounds)) return target.id
  if (win.isMinimized()) win.restore()
  // Full screen from a maximized window ends up at the wrong place and size.
  if (win.isMaximized()) win.unmaximize()
  if (win.isFullScreen()) win.setFullScreen(false)
  if (fill) {
    win.setBounds(target.bounds)
    win.setFullScreen(true)
    win.showInactive()
    return target.id
  }
  const { x, y, width, height } = home.workArea
  const bounds = saved && isOn(saved, home) ? saved : {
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
