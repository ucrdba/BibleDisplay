import { useState } from 'react'
import type { AudioState } from '../../../shared/audio'

interface Props {
  state: AudioState
  onStart(): void
  onPause(paused: boolean): void
  onStop(): void
}

const count = (n: number) => n.toLocaleString('en-US')
const mb = (n: number) => Math.round(n / 1e6).toLocaleString('en-US')

export function formatTimeLeft(seconds: number): string {
  const minutes = seconds / 60
  if (minutes >= 90) return `about ${Math.round(minutes / 60)} hours left`
  const m = Math.max(1, Math.round(minutes))
  return `about ${m} ${m === 1 ? 'minute' : 'minutes'} left`
}

/** "Find verse times" in the My recordings part of the audio settings. */
export function VerseTimesFinder({ state, onStart, onPause, onStop }: Props) {
  const [asking, setAsking] = useState(false)
  const { prefs, own, finder } = state
  if (!prefs.ownFolder || own.count === 0) return null
  if (!state.speechAvailable) return <p className="muted">Finding verse times is not set up in this copy of Bible Display.</p>

  if (finder.kind === 'downloading') {
    return (
      <div className="audio-settings__download">
        <progress max={finder.bytesTotal || 1} value={finder.bytesDone} />
        <span>
          Downloading the speech tool: {mb(finder.bytesDone)} of {mb(finder.bytesTotal)} MB
        </span>
        <button type="button" className="btn" onClick={onStop}>
          Cancel
        </button>
      </div>
    )
  }

  if (finder.kind === 'running' && finder.total === 0) {
    return (
      <div className="audio-settings__download">
        <span>Getting ready…</span>
        <button type="button" className="btn" onClick={onStop}>
          Stop
        </button>
      </div>
    )
  }

  if (finder.kind === 'running') {
    const where = `chapter ${count(finder.done + 1)} of ${count(finder.total)} (${finder.chapter})`
    const left = finder.secondsLeft === null ? 'working out the time left…' : formatTimeLeft(finder.secondsLeft)
    return (
      <div className="audio-settings__download">
        <progress max={finder.total || 1} value={finder.done} />
        <span>
          {finder.paused ? 'Paused' : 'Finding verse times'}: {where} — {left}
        </span>
        <button type="button" className="btn" onClick={() => onPause(!finder.paused)}>
          {finder.paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="btn" onClick={onStop}>
          Stop
        </button>
      </div>
    )
  }

  const left = own.count - own.withTimes
  const ended = finder.kind === 'finished' || finder.kind === 'stopped' ? finder : null
  return (
    <div className="audio-settings__finder">
      {finder.kind === 'finished' && <p>Verse times found for {count(finder.found)} {finder.found === 1 ? 'chapter' : 'chapters'}.</p>}
      {ended && ended.failed.length > 0 && (
        <>
          <p>
            {ended.failed.length} {ended.failed.length === 1 ? 'recording' : 'recordings'} could not be read:
          </p>
          <ul className="audio-settings__unmatched">
            {ended.failed.map(n => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <p>They play from the start of the chapter.</p>
        </>
      )}
      {ended?.fallback && <p className="muted">Your recordings folder can&apos;t be written to, so the verse times are kept on this computer only.</p>}
      {finder.kind === 'error' && (
        <p className="error-text" role="alert">
          {finder.message}
        </p>
      )}
      {asking ? (
        <div className="audio-settings__ask">
          <p>
            Bible Display listens to each recording and notes where every verse starts, so you can play from any verse. It
            takes several hours for a whole Bible (overnight on most laptops). You can keep using Bible Display, pause while
            you teach, stop, and carry on later. The first time, it downloads the speech tool (about 250 MB, once).
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setAsking(false)
              onStart()
            }}
          >
            Start
          </button>
          <button type="button" className="btn" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </div>
      ) : left === 0 ? (
        <>
          <button type="button" className="btn" disabled>
            Find verse times for new recordings
          </button>
          <p className="muted">All your recordings have verse times.</p>
        </>
      ) : own.withTimes > 0 ? (
        <button type="button" className="btn" onClick={onStart}>
          Carry on finding verse times ({count(left)} {left === 1 ? 'chapter' : 'chapters'} left)
        </button>
      ) : (
        <button type="button" className="btn" onClick={() => setAsking(true)}>
          Find verse times…
        </button>
      )}
    </div>
  )
}
