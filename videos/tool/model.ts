import type { ElectronApplication, Locator, Page } from '@playwright/test'

/** What an action works on: a locator, or a string naming a button in the study window exactly. */
export type Target = Locator | string

/**
 * What a video script can do. Every action moves the visible pointer first and pauses briefly after, so viewers can
 * follow. A failing action (e.g. a button that is not there) throws, which stops the video with the scene's id.
 */
export interface Director {
  readonly app: ElectronApplication
  /** The study window. */
  readonly page: Page
  /** A folder for this video's demo files (lesson files and the like). */
  readonly work: string
  click(target: Target, o?: { right?: boolean; double?: boolean }): Promise<void>
  /** Moves the pointer to the target without clicking, to draw the eye to it. */
  point(target: Target): Promise<void>
  /** Clicks the box, clears it and types at a readable speed; `enter` presses Enter after. */
  type(target: Target, text: string, o?: { enter?: boolean }): Promise<void>
  /** Presses a key (Playwright key names: 'n', 'PageDown', 'Control+Enter'); a label shows which key it was. */
  press(key: string): Promise<void>
  drag(from: Target, to: Target): Promise<void>
  pause(ms: number): Promise<void>
  /** Replaces the open/save dialogs: each answers with this path, or as if cancelled when null. */
  stubDialogs(o: { open?: string | null; save?: string | null }): Promise<void>
}

export interface Scene {
  /** The exact words the user records for this scene. */
  narration: string
  /** Show the "On the monitor or projector" inset during this scene. */
  tv?: boolean
  /** Show the "In its own window" inset: the section window opened with the pop-out button. */
  popout?: boolean
  /** What happens on screen; runs from the start of the scene. */
  run?(d: Director): Promise<void>
}

export interface VideoScript {
  /** Runs before recording starts (not filmed): open files, set the scene. */
  setup?(d: Director): Promise<void>
  scenes: Scene[]
}

/** Times are milliseconds since 1970 (Date.now()), on the recording machine's clock. */
export interface SceneLog {
  id: string
  start: number
  actionsEnd: number
  end: number
  tv: boolean
  /** Missing in recordings made before pop-out windows. */
  popout?: boolean
}

export interface WindowLog {
  /** File name inside the video's recordings folder, e.g. "study.webm". */
  file: string
  /** When the recorder started. */
  t0: number
  /** When it stopped (the window may close before the end, e.g. after Stop presenting). */
  stoppedAt: number | null
  /** The window's content size in DIPs and its monitor's scale factor, for cropping off the window frame. */
  content: { width: number; height: number }
  scale: number
}

export interface RecordingLog {
  video: string
  recordedAt: string
  study: WindowLog
  display: WindowLog | null
  /** The first pop-out window opened during the video; missing in older recordings. */
  popout?: WindowLog | null
  scenes: SceneLog[]
}
