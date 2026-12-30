import { shownLabel } from '../../../shared/presenting'
import type { EmptyScreen } from '../../../shared/styles'
import type { ScrollCommand } from '../../../shared/types'
import type { Presenting } from './usePresenting'

interface Props {
  presenting: Presenting
  /** What Blank shows in place of the verses. */
  empty: EmptyScreen
  followAudio: boolean
  /** Left out when no audio is set up: there is nothing to follow. */
  onFollowAudio?(on: boolean): void
  onScroll(cmd: ScrollCommand): void
  onScale(dir: 1 | -1): void
  /** Left out while it cannot be opened. */
  onTeacher?(): void
}

/** Controls for the display, shown only while presenting. */
export function PresentBar({ presenting: p, empty, followAudio, onFollowAudio, onScroll, onScale, onTeacher }: Props) {
  const label = shownLabel(p.shown, p.blank)
  // Text size does not apply to a map, nor scrolling to a map or a slide.
  const onMap = p.shown.map !== null
  const still = onMap || !!p.shown.slide
  return (
    <div className="present-bar" role="toolbar" aria-label="Display">
      <span className="present-bar__shown" title={label}>
        On display: <strong>{label}</strong>
      </span>
      <button
        type="button"
        className={p.changed && !p.follow ? 'btn btn--primary' : 'btn'}
        title="Send what is in front of you to the display (Ctrl+Enter)"
        disabled={p.follow}
        onClick={p.send}
      >
        Send to display
      </button>
      <label className="present-bar__follow" title="Send every change to the display at once">
        <input
          type="checkbox"
          checked={p.follow}
          onChange={e => {
            p.setFollow(e.target.checked)
            e.currentTarget.blur() // so B and the arrow keys work straight away
          }}
        />{' '}
        Follow
      </label>
      {onFollowAudio && (
        <label className="present-bar__follow" title="While the audio plays, show the class the chapter and the verse being read">
          <input
            type="checkbox"
            checked={followAudio}
            onChange={e => {
              onFollowAudio(e.target.checked)
              e.currentTarget.blur()
            }}
          />{' '}
          Follow audio
        </label>
      )}
      <button
        type="button"
        className={p.blank ? 'btn btn--active' : 'btn'}
        title={`Hide the verses and show ${empty === 'blank' ? 'a blank screen' : 'the logo'}, or bring them back (B)`}
        onClick={p.toggleBlank}
      >
        {p.blank ? 'Unblank' : 'Blank'}
      </button>
      <button type="button" className="btn" title="Scroll the display up" disabled={still} onClick={() => onScroll({ kind: 'pageUp' })}>
        ▲
      </button>
      <button type="button" className="btn" title="Scroll the display down" disabled={still} onClick={() => onScroll({ kind: 'pageDown' })}>
        ▼
      </button>
      <button type="button" className="btn" title="Smaller text on the display" disabled={onMap} onClick={() => onScale(-1)}>
        A−
      </button>
      <button type="button" className="btn" title="Bigger text on the display" disabled={onMap} onClick={() => onScale(1)}>
        A+
      </button>
      <button
        type="button"
        className="btn"
        title="What the class sees, your note, the next step and the time, for you alone (T)"
        disabled={!onTeacher}
        onClick={onTeacher}
      >
        Teacher view
      </button>
      <button type="button" className="btn" title="Stop presenting and close the display" onClick={p.stop}>
        Stop
      </button>
    </div>
  )
}
