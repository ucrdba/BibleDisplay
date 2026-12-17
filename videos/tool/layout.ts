export const FRAME = { width: 1920, height: 1080 }

/** The file name of the hidden recorder window's page (capture.ts), so the other windows can be told apart from it. */
export const RECORDER_PAGE = 'bd-recorder.html'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Monitor {
  id: number
  bounds: Rect
  workArea: Rect
  scaleFactor: number
}

/** The monitor to record on: the first at 100% scale and at least 1920 wide (so captures are 1:1 pixels), else the first. */
export function chooseMonitor(monitors: Monitor[]): { monitor: Monitor; warning: string | null } {
  const fit = monitors.find(m => m.scaleFactor === 1 && m.bounds.width >= FRAME.width)
  if (fit) return { monitor: fit, warning: null }
  return {
    monitor: monitors[0],
    warning: 'No monitor at 100% scale is 1920 wide; recording on the first monitor, and the videos are scaled to 1920×1080.',
  }
}

/**
 * Where the window's content is inside a capture of the whole window, in captured pixels. Window captures include the
 * frame: the same border on the left, right and bottom, and the title bar on top.
 */
export function contentCrop(frame: { width: number; height: number }, content: { width: number; height: number }, scale: number): Rect {
  const width = Math.round(content.width * scale)
  const height = Math.round(content.height * scale)
  const side = Math.max(0, Math.floor((frame.width - width) / 2))
  return { x: side, y: Math.max(0, frame.height - height - side), width, height }
}
