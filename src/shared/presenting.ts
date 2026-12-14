import type { DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'

/** A snapshot of what was last sent to the display, or what would be sent now. */
export interface Shown {
  passages: RefGroup[]
  groups: DisplayGroup[]
  strongs: DisplayStrongs | null
}

export const NOTHING_SHOWN: Shown = { passages: [], groups: [], strongs: null }

// Highlights are left out: they reach the display by themselves.
const keyOf = ({ passages, strongs }: Shown) =>
  JSON.stringify([
    passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
    // Without verses the display shows no Strong's entry either.
    strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
  ])

/** Whether sending `next` would change what the display shows. */
export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)

export const toDisplayState = ({ groups, strongs }: Shown, blank: boolean): DisplayState => ({ groups, strongs, blank })

export function shownLabel({ passages }: Shown, blank: boolean): string {
  const what = passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
  return blank ? `${what} (blank)` : what
}
