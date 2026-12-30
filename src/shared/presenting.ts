import type { DisplayMap } from './maps'
import type { DisplaySlide } from './slides'
import type { DisplayColumns, DisplayGroup, DisplayState, DisplayStrongs, OtherText, RefGroup } from './types'

/** A snapshot of what was last sent to the display, or what would be sent now. */
export interface Shown {
  passages: RefGroup[]
  groups: DisplayGroup[]
  strongs: DisplayStrongs | null
  /** A map instead of verses, or null. */
  map: DisplayMap | null
  /** A slide of the lesson instead of verses. */
  slide?: DisplaySlide
  /** While practicing by heart: the words to draw as blanks. */
  hidden?: string[]
  /** An event from the harmony: the groups side by side. */
  columns?: DisplayColumns
  /** Other translations beside the verses. usePresenting puts them in. */
  others?: OtherText[]
}

export const NOTHING_SHOWN: Shown = { passages: [], groups: [], strongs: null, map: null }

/** Enough digits that a real move is a change and rounding noise is not. */
const round = (n: number) => Math.round(n * 1e4) / 1e4

// Highlights are left out: they reach the display by themselves.
const keyOf = ({ passages, strongs, map, columns, others, slide }: Shown) =>
  JSON.stringify([
    passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
    // Without verses the display shows no Strong's entry either.
    strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
    map ? [map.id, round(map.view.cx), round(map.view.cy), round(map.view.w), round(map.view.h)] : null,
    columns ? [columns.title, columns.accounts.map(a => a.label)] : null,
    others ? others.map(o => o.id) : null,
    slide ?? null,
  ])

/** Whether sending `next` would change what the display shows. */
export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)

/** What tells one passage or map on the display from another, whatever Strong's entry or translations are with it. */
export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null, others: undefined })

export const toDisplayState = ({ groups, strongs, map, hidden, columns, others, slide }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
  groups,
  strongs,
  blank,
  map,
  ...(reading !== null && { reading }),
  ...(slide && { slide }),
  ...(hidden && { hidden }),
  ...(columns && { columns }),
  ...(others && { others }),
})

export function shownLabel({ passages, map, columns, slide }: Shown, blank: boolean): string {
  const what = map ? `Map: ${map.title}` : slide ? `Slide: ${slide.name || 'a picture'}` : columns ? `Harmony: ${columns.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
  return blank ? `${what} (blank)` : what
}
