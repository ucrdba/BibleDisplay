import { useEffect, useState } from 'react'
import { missingAsText, missingLabel, namesOf, type MissingVerses, type TranslationInfo } from '../../../shared/compare'
import { plural } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import './compare.css'

interface Props {
  infos: TranslationInfo[]
  onOpen(verse: VerseRef): void
  onClose(): void
}

/** Every verse of the KJV that another translation does not have. */
export function MissingVersesDialog({ infos, onOpen, onClose }: Props) {
  const [found, setFound] = useState<MissingVerses | null>(null)
  const [failed, setFailed] = useState(false)
  const [only, setOnly] = useState('')
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    let gone = false
    window.bible.control.getMissingVerses().then(
      f => !gone && setFound(f),
      () => !gone && setFailed(true),
    )
    return () => {
      gone = true
    }
  }, [])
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

  const verses = (found?.verses ?? []).filter(v => only === '' || v.notIn.includes(only))
  const moved = (found?.moved ?? []).filter(m => only === '' || m.id === only)
  const copy = () =>
    void navigator.clipboard.writeText(missingAsText(verses, infos)).then(
      () => setCopied('Copied'),
      () => setCopied('Could not copy.'),
    )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Verses not in a translation">
      <div className="help-panel missing-verses">
        <h2>Verses not in a translation</h2>
        <p className="muted">
          These translations follow Greek texts without these verses, or put them in a footnote. Only whole verses are listed: some
          others are shorter than in the King James Version.
        </p>
        <label>
          Show{' '}
          <select
            autoFocus
            value={only}
            onChange={e => {
              setOnly(e.target.value)
              setCopied(null)
            }}
          >
            <option value="">all translations</option>
            {infos.map(i => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>{' '}
          {found && <span className="muted">{plural(verses.length, 'verse')}</span>}
        </label>
        {failed && (
          <p className="error-text" role="alert">
            The list could not be made.
          </p>
        )}
        <ul className="missing-verses__list">
          {verses.map(v => (
            <li key={`${v.bookId}.${v.chapter}.${v.verse}`}>
              <button
                type="button"
                className="link-btn"
                title="Open this chapter"
                onClick={() => {
                  onClose()
                  onOpen({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })
                }}
              >
                {missingLabel(v)}
              </button>{' '}
              <span className="muted">not in {namesOf(v.notIn, infos)}</span>
              <p>{v.text}</p>
            </li>
          ))}
        </ul>
        {moved.map(m => (
          <p className="muted" key={`${m.id}-${m.kjv}`}>
            {namesOf([m.id], infos)} has {m.kjv} at {m.own}.
          </p>
        ))}
        <div className="button-row">
          <button type="button" className="btn" disabled={verses.length === 0} onClick={copy}>
            Copy list
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          {copied && <span role="status">{copied}</span>}
        </div>
      </div>
    </div>
  )
}
