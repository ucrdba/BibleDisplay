import { useCallback, useEffect, useState } from 'react'
import { addMemory, answerMemory, removeMemory, type MemoryVerse } from '../../../shared/memory'
import type { BibleIndex, VerseSpan } from '../../../shared/types'
import { useToday } from './useToday'

export interface MemoryControl {
  /** undefined until it has been read. */
  list: MemoryVerse[] | undefined
  today: string
  /** The list could not be read, so nothing is written over it, or the last change is not in the database. */
  failed: 'read' | 'save' | null
  retry(): void
  /** Adds passages and says what happened. */
  add(spans: VerseSpan[], index: BibleIndex): string
  answer(span: VerseSpan, knew: boolean): void
  remove(span: VerseSpan): void
  /** Takes the last removal back; null once something else has changed. */
  undo: (() => void) | null
}

/** The verses being learned by heart. Every change is kept at once. */
export function useMemory(): MemoryControl {
  const today = useToday()
  const [list, setList] = useState<MemoryVerse[]>()
  const [before, setBefore] = useState<MemoryVerse[] | null>(null)
  const [failed, setFailed] = useState<MemoryControl['failed']>(null)

  const read = useCallback(() => {
    setFailed(null)
    window.bible.control.getMemory().then(setList, () => setFailed('read'))
  }, [])
  useEffect(read, [read])

  const keep = (next: MemoryVerse[], undo: MemoryVerse[] | null = null) => {
    setList(next)
    setBefore(undo)
    window.bible.control.setMemory(next).then(
      () => setFailed(null),
      () => setFailed('save'),
    )
  }
  return {
    list,
    today,
    failed,
    retry: read,
    add: (spans, index) => {
      if (!list) return "Your memory verses couldn't be read."
      const added = addMemory(list, spans, index, today)
      if (added.list !== list) keep(added.list)
      return added.message
    },
    answer: (span, knew) => list && keep(answerMemory(list, span, knew, today)),
    remove: span => list && keep(removeMemory(list, span), list),
    undo: before && (() => keep(before)),
  }
}
