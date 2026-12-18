import { useEffect, useState } from 'react'
import type { CommentaryNote, CommentaryWork } from '../../../shared/commentary'
import type { VerseRef } from '../../../shared/pickerSelection'

export type CommentaryStatus = 'none' | 'loading' | 'ready' | 'missing' | 'error'

export interface CommentaryView {
  status: CommentaryStatus
  notes: CommentaryNote[]
  retry(): void
}

const EMPTY: CommentaryNote[] = []

/** One commentary's notes on the chosen verse. A late answer for an earlier verse or commentary is ignored. */
export function useCommentary(work: CommentaryWork, verse: VerseRef | null): CommentaryView {
  const [state, setState] = useState<{ key: string; status: CommentaryStatus; notes: CommentaryNote[] }>({ key: '', status: 'none', notes: EMPTY })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${work}:${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) {
      setState({ key, status: 'none', notes: EMPTY })
      return
    }
    let live = true
    setState({ key, status: 'loading', notes: EMPTY })
    window.bible.control.getCommentary(work, verse).then(
      notes => live && setState(notes === null ? { key, status: 'missing', notes: EMPTY } : { key, status: 'ready', notes }),
      () => live && setState({ key, status: 'error', notes: EMPTY }),
    )
    return () => {
      live = false
    }
    // The verse and commentary are read through the key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  const current = state.key === key ? state : { status: (verse ? 'loading' : 'none') as CommentaryStatus, notes: EMPTY }
  return { status: current.status, notes: current.notes, retry: () => setAttempt(n => n + 1) }
}
