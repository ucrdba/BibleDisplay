import { useCallback, useRef, useState } from 'react'
import type { ChapterRef } from '../../../shared/chapters'
import { parseReferences } from '../../../shared/parser'
import { addRange, pickerClick, toReferenceText, wholeChapter, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import type { BibleIndex, DisplayGroup, RefGroup } from '../../../shared/types'

interface Loaded {
  passages: RefGroup[]
  groups: DisplayGroup[]
}

const NOTHING: Loaded = { passages: [], groups: [] }

export interface Selection extends Loaded {
  error: string | null
  /** Replaces the selection. Resolves false if it could not be loaded or a newer request replaced it. */
  set(next: RefGroup[]): Promise<boolean>
  /** A click on a verse in Browse or on a verse number; `adds` makes a plain click add the verse. Returns the new selection as verse box text. */
  pick(verse: VerseRef, mods: ClickMods, adds?: boolean): string
  /** Adds passages (as picking verses would: each joins a passage it touches). Returns the new selection as verse box text. */
  add(...passages: Passage[]): string
  /** Selects one whole chapter. Returns it as verse box text. */
  pickChapter(chapter: ChapterRef): string
  remove(i: number): void
  clear(): void
  /** Loads the same verses again, e.g. after a highlight. */
  reload(): void
  /** The newest selection as verse box text, before its verses have loaded too. */
  text(): string
  /** Resolves true when the newest load has finished, false if it failed or a newer one replaced it. */
  whenLoaded(): Promise<boolean>
}

/** The verses the user has chosen. It knows nothing about the display. */
export function useSelection(index: BibleIndex | null): Selection {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING)
  const [error, setError] = useState<string | null>(null)
  const request = useRef(0)
  const shown = useRef<RefGroup[]>([])
  // The newest request, so quick clicks build on each other before the verses have loaded.
  const wanted = useRef<RefGroup[]>([])
  const anchor = useRef<VerseRef | null>(null)
  const latest = useRef<Promise<boolean>>(Promise.resolve(true))

  const run = useCallback(async (next: RefGroup[]): Promise<boolean> => {
    const n = ++request.current
    wanted.current = next
    try {
      const groups = next.length > 0 ? await window.bible.control.loadGroups(next) : []
      if (n !== request.current) return false
      shown.current = next
      setLoaded({ passages: next, groups })
      setError(null)
      return true
    } catch (e) {
      if (n === request.current) {
        wanted.current = shown.current
        setError(`Could not load the verses: ${(e as Error).message}`)
      }
      return false
    }
  }, [])

  const load = useCallback((next: RefGroup[]): Promise<boolean> => {
    latest.current = run(next)
    return latest.current
  }, [run])

  const set = useCallback(
    (next: RefGroup[]) => {
      anchor.current = null
      return load(next)
    },
    [load],
  )

  // Goes through the verse box's text, so labels match what typing the same reference would give.
  const choose = (next: Passage[]): string => {
    const text = toReferenceText(next)
    if (index) void load(next.length > 0 ? parseReferences(text, index).groups : [])
    return text
  }

  return {
    ...loaded,
    error,
    set,
    pick: (verse, mods, adds = false) => {
      if (!index) return ''
      const result = pickerClick(wanted.current, verse, mods, anchor.current, index, adds)
      anchor.current = result.anchor
      return choose(result.passages)
    },
    add: (...passages) => {
      if (!index) return ''
      anchor.current = null
      return choose(passages.reduce((all, p) => addRange(all, p, index), wanted.current as Passage[]))
    },
    pickChapter: ({ bookId, chapter }) => {
      if (!index) return ''
      anchor.current = null
      return choose([wholeChapter(bookId, chapter, index)])
    },
    remove: i => void set(wanted.current.filter((_, j) => j !== i)),
    clear: () => void set([]),
    reload: () => void load(wanted.current),
    text: () => toReferenceText(wanted.current),
    whenLoaded: () => latest.current,
  }
}
