import type { VersePoint } from '../../../shared/strongs'
import type { VerseRange } from '../../../shared/types'

function offsetWithin(el: HTMLElement, node: Node, offset: number): number {
  const r = el.ownerDocument.createRange()
  r.setStart(el, 0)
  r.setEnd(node, offset)
  return r.toString().length
}

const verseTexts = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-verse-key]'))

/** The verses a selection touches: which one on the page (a verse can be there twice), and its characters. */
function selectedParts(root: HTMLElement, range: Range): { at: number; range: VerseRange }[] {
  const out: { at: number; range: VerseRange }[] = []
  for (const [at, el] of verseTexts(root).entries()) {
    if (!range.intersectsNode(el)) continue
    const [bookId, chapter, verse] = (el.dataset.verseKey ?? '').split('.').map(Number)
    const length = el.textContent?.length ?? 0
    const start = el.contains(range.startContainer) ? offsetWithin(el, range.startContainer, range.startOffset) : 0
    const end = el.contains(range.endContainer) ? offsetWithin(el, range.endContainer, range.endOffset) : length
    if (end > start) out.push({ at, range: { bookId, chapter, verse, start, end } })
  }
  return out
}

export const selectionToRanges = (root: HTMLElement, range: Range): VerseRange[] => selectedParts(root, range).map(p => p.range)

/**
 * Remembers a selection by its characters. The answer finds it again after the same verses are drawn anew,
 * or gives null when they are gone.
 */
export function keepSelection(root: HTMLElement, range: Range): () => Range | null {
  const parts = selectedParts(root, range)
  if (parts.length === 0) return () => null
  const first = parts[0]
  const last = parts[parts.length - 1]
  return () => {
    const els = verseTexts(root)
    const from = els[first.at] && textRange(els[first.at], first.range.start, first.range.end)
    const to = els[last.at] && textRange(els[last.at], last.range.start, last.range.end)
    if (!from || !to) return null
    from.setEnd(to.endContainer, to.endOffset)
    return from
  }
}

/** The verse and character offset of a point in the verse text (e.g. a click's caret), or null outside verse text. */
export function pointToVerseOffset(root: HTMLElement, node: Node, offset: number): VersePoint | null {
  const start = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  const el = start?.closest<HTMLElement>('[data-verse-key]')
  if (!el || !root.contains(el)) return null
  const [bookId, chapter, verse] = (el.dataset.verseKey ?? '').split('.').map(Number)
  return { bookId, chapter, verse, offset: offsetWithin(el, node, offset) }
}

/** A DOM range over characters [start, end) of one verse's text, or null if that verse isn't shown. */
export function verseTextRange(root: HTMLElement, verseKey: string, start: number, end: number): Range | null {
  const el = root.querySelector<HTMLElement>(`[data-verse-key="${verseKey}"]`)
  return el && textRange(el, start, end)
}

function textRange(el: HTMLElement, start: number, end: number): Range | null {
  const doc = el.ownerDocument
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = doc.createRange()
  let pos = 0
  let started = false
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const len = n.textContent?.length ?? 0
    if (!started && start <= pos + len) {
      range.setStart(n, start - pos)
      started = true
    }
    if (started && end <= pos + len) {
      range.setEnd(n, end - pos)
      return range
    }
    pos += len
  }
  return null
}
