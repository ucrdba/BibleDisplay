import { useEffect } from 'react'
import { RELEASE_NOTES, releaseDate } from '../../../shared/releaseNotes'

interface Props {
  /** The running version, marked in the list. */
  version: string
  onBack(): void
}

/** What changed in each version, shown in place of the Help text. */
export function ReleaseNotes({ version, onBack }: Props) {
  useEffect(() => {
    // Capture phase on window: runs before the study window's own key handler, which would close Help.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onBack()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onBack])

  return (
    <>
      <button type="button" className="btn" autoFocus onClick={onBack}>
        ‹ Back to Help
      </button>
      <div className="release-notes" data-copy-all>
        <h2>Release notes</h2>
        {RELEASE_NOTES.map(n => (
          <section key={n.version} aria-label={`Version ${n.version}`}>
            <h3>
              Version {n.version} <span className="muted">· {releaseDate(n.date)}</span>
              {n.version === version && <span className="release-notes__yours"> · Your version</span>}
            </h3>
            <ul>
              {n.changes.map(c => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}
