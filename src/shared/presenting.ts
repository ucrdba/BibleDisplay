import type { DisplayMap } from './maps'
import type { DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'

/** A snapshot of what was last sent to the display, or what would be sent now. */
export interface Shown {
  passages: RefGroup[]
  groups: DisplayGroup[]
  strongs: DisplayStrongs | null
  /** A map instead of verses, or null. */
  map: DisplayMap | null
  /** While practicing by heart: the words to draw as blanks. */
  hidden?: string[]
}

export const NOTHING_SHOWN: Shown = { passages: [], groups: [], strongs: null, map: null }

/** Enough digits that a real move is a change and rounding noise is not. */
const round = (n: number) => Math.round(n * 1e4) / 1e4

// Highlights are left out: they reach the display by themselves.
const keyOf = ({ passages, strongs, map }: Shown) =>
  JSON.stringify([
    passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
    // Without verses the display shows no Strong's entry either.
    strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
    map ? [map.id, round(map.view.cx), round(map.view.cy), round(map.view.w), round(map.view.h)] : null,
  ])

/** Whether sending `next` would change what the display shows. */
export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)

/** What tells one passage or map on the display from another, whatever Strong's entry is with it. */
export const textKey = (shown: Shown) => keyOf({ ...shown, strongs: null })

export const toDisplayState = ({ groups, strongs, map, hidden }: Shown, blank: boolean, reading: string | null = null): DisplayState => ({
  groups,
  strongs,
  blank,
  map,
  ...(reading !== null && { reading }),
  ...(hidden && { hidden }),
})

export function shownLabel({ passages, map }: Shown, blank: boolean): string {
  const what = map ? `Map: ${map.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
  return blank ? `${what} (blank)` : what
}
