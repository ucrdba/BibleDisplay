import type { ReactNode } from 'react'
import { COMMENTARIES, noteParagraphs, type CommentaryWork, type NoteRun } from '../../../shared/commentary'
import { spanLabel } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { CommentaryView } from './useCommentary'

interface Props {
  /** The verse the notes are on (the one Cross-references follows), or null before one is chosen. */
  verse: VerseRef | null
  work: CommentaryWork
  onWork(work: CommentaryWork): void
  view: CommentaryView
  /** Shown under the switch (the online resources' buttons). */
  children?: ReactNode
}

const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

function Run({ run }: { run: NoteRun }) {
  const text = run.italic ? <em>{run.text}</em> : run.text
  return run.bold ? <strong>{text}</strong> : <>{text}</>
}

/** The study window's commentary on one verse. Notes are text, never HTML. */
export function CommentaryPanel({ verse, work, onWork, view, children }: Props) {
  const info = COMMENTARIES.find(c => c.id === work) ?? COMMENTARIES[0]

  let body: ReactNode
  if (!verse) body = <p className="muted">Click a verse to see its commentary.</p>
  else if (view.status === 'missing') body = <p className="muted">No commentary is installed.</p>
  else if (view.status === 'error') {
    body = (
      <p className="commentary__error">
        Couldn&apos;t load the commentary.{' '}
        <button type="button" className="link-btn" onClick={view.retry}>
          Retry
        </button>
      </p>
    )
  } else if (view.status === 'loading' || view.status === 'none') body = <p className="muted">Loading…</p>
  else if (view.notes.length === 0) body = <p className="muted">No note on this verse.</p>
  else {
    body = view.notes.map((note, i) => (
      <article key={i} className="commentary__note">
        <h5 className="commentary__range">{spanLabel(note.range)}</h5>
        {noteParagraphs(note.text).map((runs, j) => (
          <p key={j}>
            {runs.map((run, k) => (
              <Run key={k} run={run} />
            ))}
          </p>
        ))}
      </article>
    ))
  }

  return (
    <div className="commentary" data-copy-all>
      <div className="commentary__works" role="group" aria-label="Commentary to show">
        {COMMENTARIES.map(c => (
          <button
            key={c.id}
            type="button"
            className={`btn commentary__work${c.id === work ? ' commentary__work--on' : ''}`}
            aria-pressed={c.id === work}
            title={c.name}
            onClick={() => onWork(c.id)}
          >
            {c.short}
          </button>
        ))}
      </div>
      {children}
      {verse && <h4 className="commentary__title">Commentary · {verseLabel(verse)}</h4>}
      <div className="commentary__notes">{body}</div>
      <p className="commentary__credit muted">{info.credit}</p>
    </div>
  )
}
