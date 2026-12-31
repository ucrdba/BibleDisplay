import { useEffect, useRef, useState, type ReactNode } from 'react'
import { findReferences } from '../../../shared/findReferences'
import { NOTE_MAX, notesFor, searchNotes, verseSpan, type VerseNote } from '../../../shared/notes'
import { plural, spanLabel } from '../../../shared/parser'
import type { Passage, VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex } from '../../../shared/types'
import type { NoteDraft, Notes } from './useNotes'
import { VerseLink } from './VerseLink'
import './notes.css'

export type NotesView = 'verse' | 'all'

interface Props {
  /** The verse the section follows, the same as Cross-references; null before one is chosen. */
  verse: VerseRef | null
  view: NotesView
  onView(view: NotesView): void
  notes: Notes
  index: BibleIndex | null
  /** Starts a note on the verse, or on the selected passage that has it. */
  onAdd(): void
  /** Opens a reference in a note, or a note's own passage. */
  onOpen(passages: Passage[]): void
}

/** A note's text with its references as links. Always text, never HTML. */
function withLinks(text: string, index: BibleIndex | null, onOpen: Props['onOpen']): ReactNode[] {
  const out: ReactNode[] = []
  let done = 0
  for (const r of index ? findReferences(text, index) : []) {
    out.push(
      text.slice(done, r.start),
      <VerseLink key={r.start} className="notes__ref" onOpen={() => onOpen(r.groups)}>
        {text.slice(r.start, r.end)}
      </VerseLink>,
    )
    done = r.end
  }
  return [...out, text.slice(done)]
}

/** Keeps the note's box focused, so pressing a button beside it does not finish the note first. */
const keepFocus = (e: { preventDefault(): void }) => e.preventDefault()

function NoteBox({ draft, verse, notes }: { draft: NoteDraft; verse: VerseRef | null; notes: Notes }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(notes)
  latest.current = notes
  useEffect(() => {
    const el = box.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
    // Folding the section, or moving it to or from its own window, takes the box away without a blur.
    return () => void latest.current.save()
  }, [])
  const label = spanLabel(draft.span)
  const only = verse ? spanLabel(verseSpan(verse)) : label
  return (
    <div className="notes__draft">
      <div className="notes__head">
        <strong>{label}</strong>
        {draft.fresh && verse && only !== label && (
          <button type="button" className="link-btn" onMouseDown={keepFocus} onClick={() => notes.narrow(verseSpan(verse))}>
            {`Only ${only}`}
          </button>
        )}
        <button type="button" className="link-btn notes__delete" onMouseDown={keepFocus} onClick={() => notes.remove(draft.id)}>
          Delete
        </button>
      </div>
      <textarea
        ref={box}
        className="notes__box"
        aria-label={`Note on ${label}`}
        maxLength={NOTE_MAX}
        value={draft.text}
        onChange={e => notes.type(e.target.value)}
        onBlur={e => {
          // Still the focused element: the whole window lost focus, perhaps to copy something from another program.
          if (e.target.ownerDocument.activeElement === e.target) notes.save()
          else notes.finish()
        }}
        onKeyDown={e => {
          // Shift+Esc goes to the verse box, and leaving the note saves it.
          if (e.shiftKey && e.key === 'Escape') return
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            notes.finish()
          } else if (e.key === 'PageUp' || e.key === 'PageDown') e.stopPropagation()
        }}
      />
      {draft.failed && (
        <p className="notes__problem" role="alert">
          Could not save this note.{' '}
          <button type="button" className="link-btn" onMouseDown={keepFocus} onClick={() => notes.save()}>
            Try again
          </button>
        </p>
      )}
    </div>
  )
}

/** The study window's private notes: the ones on a verse, or all of them. */
export function NotesPanel({ verse, view, onView, notes, index, onAdd, onOpen }: Props) {
  const [query, setQuery] = useState('')
  const { draft, list } = notes
  const label = verse ? spanLabel(verseSpan(verse)) : ''
  const matches = view === 'all' ? searchNotes(list, query) : verse ? notesFor(list, verse) : []
  // A new note stays at the top while it is written; one being changed stays in its place, whatever the search says.
  const shown = list.filter(n => (n.id === draft?.id ? !draft.fresh : matches.includes(n)))
  const box = draft && <NoteBox key={draft.key} draft={draft} verse={verse} notes={notes} />

  const item = (n: VerseNote) => (
    <li key={n.id} className="notes__item">
      {n.id === draft?.id ? (
        box
      ) : (
        <>
          <div className="notes__head">
            <VerseLink className="notes__passage" onOpen={() => onOpen([{ ...n.span, whole: false }])}>
              {spanLabel(n.span)}
            </VerseLink>
            <button type="button" className="link-btn notes__delete" onClick={() => notes.remove(n.id)}>
              Delete
            </button>
          </div>
          <VerseLink className="notes__text" title="Click to change" onOpen={() => notes.edit(n)}>
            {withLinks(n.text, index, onOpen)}
          </VerseLink>
        </>
      )}
    </li>
  )

  let empty: string | null = null
  if (notes.status === 'loading') empty = 'Loading…'
  else if (notes.status === 'ready' && shown.length === 0 && !draft) {
    if (view === 'all') empty = list.length === 0 ? 'No notes yet.' : 'No notes match.'
    else empty = verse ? `No notes on ${label}.` : 'Click a verse to see its notes.'
  }

  return (
    <div className="notes" data-copy-all>
      <div className="notes__bar">
        <div className="btn-group" role="group" aria-label="Notes to show">
          {(['verse', 'all'] as const).map(v => (
            <button key={v} type="button" className={view === v ? 'btn btn--primary' : 'btn'} aria-pressed={view === v} onClick={() => onView(v)}>
              {v === 'verse' ? 'This verse' : 'All notes'}
            </button>
          ))}
        </div>
        {view === 'verse' && verse && (
          <button type="button" className="btn" onClick={onAdd}>
            Add note
          </button>
        )}
      </div>
      {view === 'verse' && verse && <h4 className="notes__title">Notes · {label}</h4>}
      {view === 'all' && (
        <div className="notes__bar">
          <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={e => setQuery(e.target.value)} />
          <span className="muted">
            {query.trim() ? `${matches.length} of ${plural(list.length, 'note')}` : plural(list.length, 'note')}
          </span>
        </div>
      )}
      {(notes.deleted || notes.notice) && (
        <p className="notes__notice" role="status">
          {notes.notice ?? 'Note deleted'}{' '}
          {notes.deleted && (
            <button type="button" className="link-btn" onClick={notes.undo}>
              Undo
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Dismiss" title="Dismiss" onClick={notes.dismiss}>
            ✕
          </button>
        </p>
      )}
      {notes.status === 'error' && (
        <p className="notes__problem" role="alert">
          Couldn&apos;t load your notes.{' '}
          <button type="button" className="link-btn" onClick={notes.load}>
            Retry
          </button>
        </p>
      )}
      {draft && !shown.some(n => n.id === draft.id) && box}
      {empty && <p className="muted">{empty}</p>}
      <ul className="notes__list">{shown.map(item)}</ul>
      {view === 'all' && (
        <div className="notes__files">
          <button type="button" className="btn" disabled={list.length === 0} onClick={() => void notes.saveFile()}>
            Save all notes…
          </button>
          <button type="button" className="btn" onClick={() => void notes.bringIn()}>
            Bring in notes…
          </button>
          <button type="button" className="btn" title="Open the folder with the copies the app makes each day" onClick={() => void window.bible.control.openNotesCopies()}>
            Automatic copies
          </button>
        </div>
      )}
    </div>
  )
}
