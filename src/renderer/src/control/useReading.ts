import { useCallback, useRef, useState } from 'react'
import { chapterGroup, chapterLabel, FIRST_CHAPTER, sameChapter, type ChapterRef } from '../../../shared/chapters'
import type { VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex, DisplayGroup } from '../../../shared/types'

/** Where the reading pane should scroll. `n` changes with every request, so the same verse can be asked for again. */
export interface ScrollRequest {
  /** null means the top. */
  verse: VerseRef | null
  n: number
}

export interface Reading {
  chapter: ChapterRef
  /** The chapter's verses; null until the first one has loaded. */
  group: DisplayGroup | null
  target: ScrollRequest
  error: string | null
  open(chapter: ChapterRef, verse?: VerseRef | null): void
  scrollTo(verse: VerseRef): void
  /** Loads the same chapter again, e.g. after a highlight, without scrolling. */
  reload(): void
}

/** The one chapter open in the reading pane. It knows nothing about the selection or the display. */
export function useReading(index: BibleIndex | null): Reading {
  const [loaded, setLoaded] = useState<{ chapter: ChapterRef; group: DisplayGroup | null }>({ chapter: FIRST_CHAPTER, group: null })
  const [target, setTarget] = useState<ScrollRequest>({ verse: null, n: 0 })
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const current = useRef(loaded)

  const scroll = useCallback((verse: VerseRef | null) => setTarget(t => ({ verse, n: t.n + 1 })), [])

  const load = async (chapter: ChapterRef, done: () => void) => {
    if (!index) return
    const n = ++request.current
    try {
      const [group] = await window.bible.control.loadGroups([chapterGroup(chapter, index)])
      if (n !== request.current) return
      current.current = { chapter, group }
      setLoaded(current.current)
      setError(null)
      done()
    } catch (e) {
      if (n === request.current) setError(`Could not open ${chapterLabel(chapter)}: ${(e as Error).message}`)
    }
  }

  return {
    ...loaded,
    target,
    error,
    open: (chapter, verse = null) => {
      if (current.current.group && sameChapter(chapter, current.current.chapter)) {
        request.current++ // a chapter still loading is no longer wanted
        setError(null)
        scroll(verse)
        return
      }
      void load(chapter, () => scroll(verse))
    },
    scrollTo: scroll,
    reload: () => void load(current.current.chapter, () => {}),
  }
}
