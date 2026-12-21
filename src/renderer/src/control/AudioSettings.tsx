import { useEffect, useState } from 'react'
import { LIBRIVOX_CHAPTERS, type AudioPrefs, type AudioSource, type AudioState } from '../../../shared/audio'
import { VerseTimesFinder } from './VerseTimesFinder'

interface Props {
  state: AudioState
  onPrefs(patch: Partial<AudioPrefs>): void
  onChooseFolder(kind: AudioSource): void
  onDownload(): void
  onCancel(): void
  onClose(): void
  onFindVerseTimes(): void
  onPauseFinder(paused: boolean): void
  onStopFinder(): void
}

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`
const count = (n: number) => n.toLocaleString('en-US')

export function AudioSettings({ state, onPrefs, onChooseFolder, onDownload, onCancel, onClose, onFindVerseTimes, onPauseFinder, onStopFinder }: Props) {
  const { prefs, own, librivox, download } = state
  const [name, setName] = useState(prefs.ownName)
  const [showUnmatched, setShowUnmatched] = useState(false)
  const librivoxFolder = prefs.librivoxFolder ?? state.defaultLibrivoxFolder
  const running = download.kind === 'running'

  // Runs before the study window's own key handler, so Esc only closes this window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // Main tidies the name (trim, length, default when empty), so follow what it saved.
  useEffect(() => setName(prefs.ownName), [prefs.ownName])

  const saveName = () => {
    const trimmed = name.trim()
    if (trimmed === prefs.ownName) setName(trimmed)
    else onPrefs({ ownName: trimmed })
  }

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Audio settings">
      <div className="help-panel audio-settings">
        <h2>Audio settings</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close audio settings" autoFocus onClick={onClose}>
          ✕
        </button>

        <fieldset className="audio-settings__voice">
          <legend>Preferred voice</legend>
          <label>
            <input type="radio" name="voice" value="librivox" checked={prefs.preferred === 'librivox'} onChange={() => onPrefs({ preferred: 'librivox' })} />{' '}
            LibriVox
          </label>
          <label>
            <input type="radio" name="voice" value="own" checked={prefs.preferred === 'own'} onChange={() => onPrefs({ preferred: 'own' })} />{' '}
            {prefs.ownName}
          </label>
          <p className="muted">When the preferred voice has no recording of a chapter, the other one reads it.</p>
        </fieldset>

        <section className="audio-settings__section" aria-label="LibriVox reading">
          <h3>LibriVox reading</h3>
          <p className="muted">The King James Bible read by Michael Armenta, for LibriVox. Public domain.</p>
          <div className="audio-settings__folder">
            <span className="audio-settings__path" title={librivoxFolder}>
              {librivoxFolder}
            </span>
            <button type="button" className="btn" disabled={running} onClick={() => onChooseFolder('librivox')}>
              Change…
            </button>
          </div>
          {running ? (
            <div className="audio-settings__download">
              <progress max={download.bytesTotal || 1} value={download.bytesDone} />
              <span>
                Downloading {download.filesDone} of {download.filesTotal}
                {download.bytesTotal > 0 && ` — ${gb(download.bytesDone)} of ${gb(download.bytesTotal)}`}
              </span>
              <button type="button" className="btn" onClick={onCancel}>
                Cancel
              </button>
            </div>
          ) : librivox.ready ? (
            <p>Ready: all {count(LIBRIVOX_CHAPTERS)} chapters in the reading</p>
          ) : (
            <div className="audio-settings__download">
              {librivox.count > 0 && (
                <span>
                  {count(librivox.count)} of {count(LIBRIVOX_CHAPTERS)} chapters downloaded.
                </span>
              )}
              <button type="button" className="btn btn--primary" onClick={onDownload}>
                {librivox.count > 0 ? 'Download the rest' : `Download (${gb(librivox.totalBytes)})`}
              </button>
            </div>
          )}
          {download.kind === 'error' && (
            <p className="error-text" role="alert">
              {download.message}
            </p>
          )}
        </section>

        <section className="audio-settings__section" aria-label="My recordings">
          <h3>My recordings</h3>
          <label className="audio-settings__name">
            Name{' '}
            <input
              type="text"
              aria-label="Name of your recordings"
              maxLength={40}
              value={name}
              onChange={e => setName(e.target.value)}
              onBlur={saveName}
              onKeyDown={e => e.key === 'Enter' && saveName()}
            />
          </label>
          <div className="audio-settings__folder">
            <span className="audio-settings__path" title={prefs.ownFolder ?? ''}>
              {prefs.ownFolder ?? 'No folder chosen'}
            </span>
            <button
              type="button"
              className="btn"
              disabled={state.finder.kind === 'running' || state.finder.kind === 'downloading'}
              onClick={() => onChooseFolder('own')}
            >
              Choose…
            </button>
          </div>
          {prefs.ownFolder && <p>{own.summary}</p>}
          {own.unmatched.length > 0 && (
            <>
              <button type="button" className="link-btn" aria-expanded={showUnmatched} onClick={() => setShowUnmatched(v => !v)}>
                {showUnmatched ? 'Hide' : 'Show'} unmatched files ({own.unmatched.length})
              </button>
              {showUnmatched && (
                <ul className="audio-settings__unmatched">
                  {own.unmatched.map(n => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
            </>
          )}
          {own.duplicates.length > 0 && <p className="muted">Second copies, not played: {own.duplicates.join(', ')}</p>}
          <VerseTimesFinder state={state} onStart={onFindVerseTimes} onPause={onPauseFinder} onStop={onStopFinder} />
        </section>

        <label className="audio-settings__continue">
          <input type="checkbox" checked={prefs.autoContinue} onChange={e => onPrefs({ autoContinue: e.target.checked })} /> Auto-continue into
          the next chapter
        </label>
      </div>
    </div>
  )
}
