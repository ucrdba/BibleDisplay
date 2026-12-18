import type { SceneLog } from './model'

export const WORDS_PER_MINUTE = 150
export const MIN_SCENE_SECONDS = 2
/** How long the screen stays still after a scene's last action when the narration is shorter than the actions. */
export const TAIL_SECONDS = 0.6

const round3 = (n: number) => Math.round(n * 1000) / 1000
/** The output's frame rate (assemble.ts OUT.fps). */
const FPS = 30
/** Rounds up to a whole frame; the small allowance keeps 1.6 (48.000000001 frames in floating point) at 48 frames. */
const wholeFrames = (seconds: number) => Math.ceil(seconds * FPS - 1e-6) / FPS

export function wordCount(text: string): number {
  return text.trim() === '' ? 0 : text.trim().split(/\s+/).length
}

/** How long the narration should take to say, before it is recorded. */
export function estimateSeconds(narration: string): number {
  return Math.max(MIN_SCENE_SECONDS, Math.round((wordCount(narration) * 600) / WORDS_PER_MINUTE) / 10)
}

export function narrationSeconds(narration: string, audioSeconds: number | null): number {
  return audioSeconds ?? estimateSeconds(narration)
}

/** While recording: when the scene may end. `overrun` means the actions took longer than the narration. */
export function holdUntil(start: number, actionsEnd: number, seconds: number): { until: number; overrun: boolean } {
  const byNarration = start + seconds * 1000
  const byActions = actionsEnd + TAIL_SECONDS * 1000
  return { until: Math.max(byNarration, byActions), overrun: byActions > byNarration }
}

/** Seconds, relative to the recording's start. `pad` is how long the last frame is held after `recorded`. */
export interface Cut {
  from: number
  length: number
  recorded: number
  pad: number
  overrun: boolean
}

/**
 * While building: which part of the recording a scene uses, given the narration's length now (the audio may have been
 * recorded after the screen). The scene never ends before its actions plus the tail, and lasts a whole number of frames.
 */
export function cutScene(scene: SceneLog, t0: number, seconds: number): Cut {
  const actions = (scene.actionsEnd - scene.start) / 1000
  const available = (scene.end - scene.start) / 1000
  // A whole number of frames, so the scenes' pictures, sound and captions stay together however many scenes there are.
  const length = wholeFrames(Math.max(seconds, actions + TAIL_SECONDS))
  const recorded = Math.min(length, round3(available))
  return {
    from: round3((scene.start - t0) / 1000),
    length,
    recorded,
    pad: round3(length - recorded),
    overrun: actions + TAIL_SECONDS > seconds,
  }
}
