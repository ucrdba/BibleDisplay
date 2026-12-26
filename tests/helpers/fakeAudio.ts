import type { AudioLike } from '../../src/renderer/src/control/audioElement'

type Ev = 'loadedmetadata' | 'error' | 'ended'

/** Every FakeAudio made, newest last. */
export const fakeAudios: FakeAudio[] = []

/** An <audio> element whose time the test moves by hand. */
export class FakeAudio implements AudioLike {
  src = ''
  currentTime = 0
  volume = 1
  playbackRate = 1
  defaultPlaybackRate = 1
  preservesPitch = false
  duration = NaN
  paused = true
  plays = 0
  private listeners = new Map<Ev, Set<() => void>>()

  constructor() {
    fakeAudios.push(this)
  }

  play() {
    this.paused = false
    this.plays++
    return Promise.resolve()
  }

  pause() {
    this.paused = true
  }

  /** Like a real element: loading a file resets the time and the rate. */
  load() {
    this.currentTime = 0
    this.playbackRate = this.defaultPlaybackRate
  }

  addEventListener(type: Ev, cb: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(cb)
  }

  removeEventListener(type: Ev, cb: () => void) {
    this.listeners.get(type)?.delete(cb)
  }

  fire(type: Ev) {
    for (const cb of this.listeners.get(type) ?? []) cb()
  }
}
