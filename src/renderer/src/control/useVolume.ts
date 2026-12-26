import { useCallback, useEffect, useRef, useState } from 'react'

/** How long the slider must rest before its volume is saved. */
const SAVE_MS = 300

export interface VolumeView {
  /** Percent, 5 to 100: the volume in use, or the one to come back to while muted. */
  volume: number
  muted: boolean
  /** The slider moved. 0 is a mute: the volume from before the drag is kept to come back to. */
  setVolume(volume: number): void
  toggleMute(): void
}

/** The reading's volume: changes at once and is saved once the slider rests. A mute is never saved, so the app opens with sound. */
export function useVolume(saved: number, save: (volume: number) => void): VolumeView {
  // Once the user has moved the slider, that counts, not what main sends back.
  const [moved, setMoved] = useState<number | null>(null)
  const [muted, setMuted] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** The volume last saved here. */
  const settled = useRef<number | null>(null)
  const saveRef = useRef(save)
  saveRef.current = save

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => cancel, [])

  const setVolume = useCallback((volume: number) => {
    cancel()
    if (volume <= 0) {
      setMuted(true)
      setMoved(settled.current)
      return
    }
    setMuted(false)
    setMoved(volume)
    timer.current = setTimeout(() => {
      settled.current = volume
      saveRef.current(volume)
    }, SAVE_MS)
  }, [])

  return { volume: moved ?? saved, muted, setVolume, toggleMute: useCallback(() => setMuted(m => !m), []) }
}
