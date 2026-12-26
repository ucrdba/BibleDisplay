/** The part of an <audio> element the player uses. */
export interface AudioLike {
  src: string
  currentTime: number
  /** 0 to 1. */
  volume: number
  playbackRate: number
  /** What playbackRate goes back to when a file loads. */
  defaultPlaybackRate: number
  preservesPitch: boolean
  readonly duration: number
  readonly paused: boolean
  play(): Promise<void>
  pause(): void
  load(): void
  addEventListener(type: 'loadedmetadata' | 'error' | 'ended', cb: () => void): void
  removeEventListener(type: 'loadedmetadata' | 'error' | 'ended', cb: () => void): void
}

/** A new <audio> element. Tests replace this module. */
export function createAudioElement(): AudioLike {
  const a = new Audio()
  a.preload = 'metadata'
  return a
}
