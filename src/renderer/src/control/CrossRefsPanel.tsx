import { useState, type ReactNode } from 'react'
import { CROSSREFS_SHOWN } from '../../../shared/crossRefs'
import { spanLabel } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { VerseSpan } from '../../../shared/types'
import type { CrossRefsView } from './useCrossRefs'
import { VerseLink } from './VerseLink'

export const CROSSREFS_SOURCE = 'https://www.openbible.info/labs/cross-references/'

interface Props {
  /** The verse whose references are listed, or null before one is chosen. Render with a key per verse so "Show all" starts fresh. */
  verse: VerseRef | null
  view: CrossRefsView
  /** False when a click on a reference already adds it, so + is not needed. */
  showAdd: boolean
  onOpen(target: VerseSpan): void
  onAdd(target: VerseSpan): void
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

export function CrossRefsPanel({ verse, view, showAdd, onOpen, onAdd }: Props) {
  const [all, setAll] = useState(false)
  const key = verse ? verseLabel(verse) : ''

  let body: ReactNode
  if (!verse) body = <p className="muted">Click a verse number to see its cross-references.</p>
  else if (view.status === 'missing') body = <p className="muted">Cross-references aren't available in this copy.</p>
  else if (view.status === 'error') {
    body = (
      <p className="crossrefs__error">
        Couldn't load cross-references.{' '}
        <button type="button" className="link-btn" onClick={view.retry}>
          Retry
        </button>
      </p>
    )
  } else if (view.status === 'loading' || view.status === 'none') body = <p className="muted">Loading…</p>
  else if (view.refs.length === 0) body = <p className="muted">No cross-references for {key}.</p>
  else {
    const shown = all ? view.refs : view.refs.slice(0, CROSSREFS_SHOWN)
    body = (
      <>
        <ul className="crossrefs__list">
          {shown.map(r => {
            const label = spanLabel(r.target)
            return (
              <li key={label} className="crossrefs__item">
                <VerseLink className="crossrefs__open" title={r.text} onOpen={() => onOpen(r.target)}>
                  <span className="crossrefs__ref">{label}</span> <span className="crossrefs__text">{r.text}</span>
                </VerseLink>
                {showAdd && (
                  <button type="button" className="icon-btn crossrefs__add" aria-label={`Add ${label} to the selection`} title="Add to the selection" onClick={() => onAdd(r.target)}>
                    +
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        {view.refs.length > CROSSREFS_SHOWN && (
          <button type="button" className="link-btn crossrefs__more" onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer' : `Show all (${view.refs.length})`}
          </button>
        )}
      </>
    )
  }

  return (
    <div className="crossrefs" data-copy-all>
      {verse && <h4 className="crossrefs__title">Cross-references: {key}</h4>}
      {body}
      <p className="crossrefs__credit muted" title={CROSSREFS_SOURCE}>
        Cross references: OpenBible.info (CC BY)
      </p>
    </div>
  )
}
