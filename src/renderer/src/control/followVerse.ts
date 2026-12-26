const GAP = 0.2

const find = (pane: HTMLElement, key: string) => pane.querySelector(`[data-verse-key="${key}"]`)?.closest('.reading__verse') ?? null

/** Some of the verse shows in the pane. A pane hidden behind a map counts as showing it: the user has not scrolled away. */
export function verseInView(pane: HTMLElement, key: string): boolean {
  if (pane.clientHeight === 0) return true
  const verse = find(pane, key)?.getBoundingClientRect()
  const box = pane.getBoundingClientRect()
  return !!verse && verse.bottom > box.top && verse.top < box.bottom
}

/** Scrolls to the verse unless all of it shows: a little below the top, so what comes next shows too. */
export function goToVerse(pane: HTMLElement, key: string): void {
  const verse = find(pane, key)?.getBoundingClientRect()
  if (!verse || pane.clientHeight === 0) return
  const box = pane.getBoundingClientRect()
  if (verse.top >= box.top && verse.bottom <= box.bottom) return
  const gap = Math.max(0, Math.min(pane.clientHeight * GAP, pane.clientHeight - verse.height))
  pane.scrollTo({ top: pane.scrollTop + verse.top - box.top - gap, behavior: 'smooth' })
}
