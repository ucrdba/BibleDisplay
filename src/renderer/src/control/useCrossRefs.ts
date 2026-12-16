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
  const [state, setState] = useState<{ status: CrossRefsStatus; refs: CrossRef[] }>({ status: 'none', refs: EMPTY })
  const [attempt, setAttempt] = useState(0)
  const key = verse ? `${verse.bookId}.${verse.chapter}.${verse.verse}` : ''

  useEffect(() => {
    if (!verse) {
      setState({ status: 'none', refs: EMPTY })
      return
    }
    let live = true
    setState({ status: 'loading', refs: EMPTY })
    window.bible.control.getCrossRefs(verse).then(
      refs => live && setState(refs === null ? { status: 'missing', refs: EMPTY } : { status: 'ready', refs }),
      () => live && setState({ status: 'error', refs: EMPTY }),
    )
    return () => {
      live = false
    }
    // The verse is read through its key, so a new object for the same verse does not ask again.
  }, [key, attempt])

  return { ...state, retry: () => setAttempt(n => n + 1) }
}
