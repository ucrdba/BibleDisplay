import { useLayoutEffect, useRef, useState, type DependencyList, type MouseEvent, type RefObject } from 'react'
import type { VersePoint } from '../../../shared/strongs'
import type { BibleVerse, VerseRange } from '../../../shared/types'
import { setHighlight } from '../verse/highlights'
import { keepSelection, selectionToRanges } from './selection'
import { wordUnder } from './wordUnder'

const TOOLBAR_HEIGHT = 40

interface Options {
  /** What holds the verses on the page. */
  root: RefObject<HTMLElement | null>
  verses: BibleVerse[]
  /** Words dragged over, for highlighting; [] when nothing is. */
  words: VerseRange[]
  onWords(ranges: VerseRange[]): void
  onLookup(p: VersePoint): void
  /** Words with a Strong's number are underlined under the pointer. */
  hover: boolean
  toolbarWidth: number
  /** Changes when the verses are drawn anew. */
  drawn: DependencyList
}

/** The mouse over verses: a click on a word looks it up, and dragging over words chooses them for the highlight toolbar. */
export function useVersePointer({ root, verses, words, onWords, onLookup, hover, toolbarWidth, drawn }: Options) {
  /** Where the toolbar goes. */
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null)
  const wordAt = (x: number, y: number) => wordUnder(root.current, verses, x, y)

  // Bold and underline draw the words anew; they stay selected, so another change can follow.
  const findPicked = useRef<() => Range | null>(() => null)
  const picking = useRef(false)
  picking.current = words.length > 0
  useLayoutEffect(() => {
    if (!picking.current) return
    const range = findPicked.current()
    const sel = window.getSelection()
    if (!range || !sel) return
    sel.removeAllRanges()
    sel.addRange(range)
  }, drawn)

  return {
    anchor,
    wordAt,
    drop: () => {
      window.getSelection()?.removeAllRanges()
      setAnchor(null)
      onWords([])
    },
    handlers: {
      onMouseMove: (e: MouseEvent<HTMLElement>) => {
        const el = root.current
        if (!hover || !el) return
        const hit = wordAt(e.clientX, e.clientY)
        setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
        el.style.cursor = hit?.tagged ? 'pointer' : ''
      },
      onMouseLeave: () => setHighlight('strongs-hover', null),
      // Pressing the mouse on words that are still selected would start to move them; it must choose words anew instead.
      onMouseDown: (e: MouseEvent<HTMLElement>) => {
        if (e.button === 0 && !e.shiftKey) window.getSelection()?.removeAllRanges()
      },
      onMouseUp: (e: MouseEvent<HTMLElement>) => {
        const sel = window.getSelection()
        const el = root.current
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !el) {
          onWords([])
          setAnchor(null)
          // A click (no text dragged) looks up the word under the pointer.
          const hit = e.button === 0 ? wordAt(e.clientX, e.clientY) : null
          if (hit) onLookup(hit.p)
          return
        }
        const range = sel.getRangeAt(0)
        const ranges = selectionToRanges(el, range)
        findPicked.current = keepSelection(el, range)
        onWords(ranges)
        if (ranges.length === 0) {
          setAnchor(null)
          return
        }
        const rect = range.getBoundingClientRect()
        const below = rect.bottom + 6
        setAnchor({
          x: Math.min(rect.left, Math.max(0, window.innerWidth - toolbarWidth)),
          y: below + TOOLBAR_HEIGHT > window.innerHeight ? rect.top - 6 - TOOLBAR_HEIGHT : below,
        })
      },
    },
  }
}
