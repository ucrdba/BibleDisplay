import { useEffect, useRef, useState, type WheelEvent } from 'react'
import { VOLUME_STEP } from '../../../shared/audio'

/** Wheel movement that counts as one step: a notch of a mouse wheel, or several small touchpad moves. */
const WHEEL_STEP = 50

interface Props {
  /** Percent. */
  volume: number
  muted: boolean
  onVolume(volume: number): void
  onMute(): void
}

/** The speaker on the audio bar; clicking it opens an up-and-down volume slider above it. */
export function VolumeControl({ volume, muted, onVolume, onMute }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const wheeled = useRef(0)
  const shown = muted ? 0 : volume

  useEffect(() => {
    if (!open) return
    // Runs before the study window's own key handler, so Esc only closes this.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
    }
    const onDown = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [open])

  const onWheel = (e: WheelEvent) => {
    wheeled.current += e.deltaY
    if (Math.abs(wheeled.current) < WHEEL_STEP) return
    const next = Math.min(100, Math.max(0, shown - Math.sign(wheeled.current) * VOLUME_STEP))
    wheeled.current = 0
    if (next !== shown) onVolume(next)
  }

  return (
    <span className="volume" ref={root}>
      <button
        type="button"
        className="icon-btn"
        aria-label={muted ? 'Volume: muted' : `Volume ${volume}%`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={muted ? 'Volume: muted' : `Volume: ${volume}%`}
        onClick={() => setOpen(o => !o)}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      {open && (
        <div className="volume__popup" role="dialog" aria-label="Volume" onWheel={onWheel}>
          <span className="volume__percent">{shown}%</span>
          <input
            type="range"
            className="volume__slider"
            aria-label="Volume"
            aria-orientation="vertical"
            autoFocus
            min={0}
            max={100}
            step={VOLUME_STEP}
            value={shown}
            onChange={e => onVolume(Number(e.target.value))}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={muted ? 'Unmute' : 'Mute'}
            title={muted ? 'Turn the sound back on' : 'Mute'}
            onClick={onMute}
          >
            {muted ? '🔊' : '🔇'}
          </button>
        </div>
      )}
    </span>
  )
}
