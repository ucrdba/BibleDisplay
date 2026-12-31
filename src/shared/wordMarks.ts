import type { Span, VerseData, VerseRange, WordMark, WordMarkKind } from './types'

export const isWordMarkKind = (v: unknown): v is WordMarkKind => v === 'bold' || v === 'underline'

/** Whether every character of the span has the mark, from one mark or several side by side. */
export function covered(span: Span, marks: readonly WordMark[], kind: WordMarkKind): boolean {
  let at = span.start
  for (const m of marks.filter(m => m.kind === kind).sort((a, b) => a.start - b.start)) {
    if (m.start > at) break
    at = Math.max(at, m.end)
  }
  return at >= span.end
}

/** Whether all the chosen words have the mark, so that pressing its button takes it off. */
export function allMarked(verses: readonly VerseData[], words: readonly VerseRange[], kind: WordMarkKind): boolean {
  return (
    words.length > 0 &&
    words.every(w => {
      const v = verses.find(v => v.bookId === w.bookId && v.chapter === w.chapter && v.verse === w.verse)
      return !!v && covered(w, v.marks ?? [], kind)
    })
  )
}
