import { useEffect, useState } from 'react'
import type { CrossRef } from '../../../shared/crossRefs'
import type { VerseRef } from '../../../shared/pickerSelection'

export type CrossRefsStatus = 'none' | 'loading' | 'ready' | 'missing' | 'error'

export interface CrossRefsView {
  status: CrossRefsStatus
  refs: CrossRef[]
  retry(): void
}

const EMPTY: CrossRef[] = []

/** The cross-references of the chosen verse. A late answer for an earlier verse is ignored. */
export function useCrossRefs(verse: VerseRef | null): CrossRefsView {
  const [state, setState] = useState<{ key: string; status: CrossRefsStatus; refs: CrossRef[] }>({ key: '', status: 'none', refs: EMPTY })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) {
      setState({ key, status: 'none', refs: EMPTY })
      return
    }
    let live = true
    setState({ key, status: 'loading', refs: EMPTY })
    window.bible.control.getCrossRefs(verse).then(
      refs => live && setState(refs === null ? { key, status: 'missing', refs: EMPTY } : { key, status: 'ready', refs }),
      () => live && setState({ key, status: 'error', refs: EMPTY }),
    )
    return () => {
      live = false
    }
    // The verse is read through its key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  // Until the effect has run for this verse, the stored answer belongs to an earlier one.
  const current = state.key === key ? state : { status: (verse ? 'loading' : 'none') as CrossRefsStatus, refs: EMPTY }
  return { status: current.status, refs: current.refs, retry: () => setAttempt(n => n + 1) }
}
