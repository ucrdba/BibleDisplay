import { lookupTarget, pointInRects, type VersePoint } from '../../../shared/strongs'
import type { BibleVerse } from '../../../shared/types'
import { pointToVerseOffset, verseTextRange } from './selection'

/** The text node and offset under a screen point. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?(x: number, y: number): Range | null
  }
  const p = doc.caretPositionFromPoint?.(x, y)
  if (p) return { node: p.offsetNode, offset: p.offset }
  const r = doc.caretRangeFromPoint?.(x, y)
  return r ? { node: r.startContainer, offset: r.startOffset } : null
}

/** The word of `verses` under the pointer, only if the pointer is really over it (not nearby blank space). */
export function wordUnder(root: HTMLElement | null, verses: BibleVerse[], x: number, y: number): { p: VersePoint; tagged: boolean; range: Range } | null {
  const caret = root ? caretAt(x, y) : null
  const p = root && caret ? pointToVerseOffset(root, caret.node, caret.offset) : null
  const found = p ? lookupTarget(verses, p) : null
  if (!root || !p || !found) return null
  const { start, end } = found.kind === 'tagged' ? found.span : found
  const range = verseTextRange(root, `${p.bookId}.${p.chapter}.${p.verse}`, start, end)
  if (!range || !pointInRects(Array.from(range.getClientRects()), x, y)) return null
  return { p, tagged: found.kind === 'tagged', range }
}
