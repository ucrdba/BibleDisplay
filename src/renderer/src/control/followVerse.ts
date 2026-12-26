const GAP = 0.2

const find = (pane: HTMLElement, key: string) =>
  pane.querySelector(`[data-verse-key="${key}"]`)?.closest('.reading__verse, .verse') ?? null

/** On the display, the height of the heading that stays at the top and covers what is under it. */
const covered = (verse: Element | null) =>
  verse?.closest('.verse-group')?.querySelector('.verse-heading')?.getBoundingClientRect().height ?? 0

/** Some of the verse shows in the pane. A pane hidden behind a map counts as showing it: the user has not scrolled away. */
export function verseInView(pane: HTMLElement, key: string): boolean {
  if (pane.clientHeight === 0) return true
  const el = find(pane, key)
  const verse = el?.getBoundingClientRect()
  const box = pane.getBoundingClientRect()
  return !!verse && verse.bottom > box.top + covered(el) && verse.top < box.bottom
}

/** Scrolls to the verse unless all of it shows: a little below the top, so what comes next shows too.
 * `ahead` is how much of the pane's height to keep free below the verse. */
export function goToVerse(pane: HTMLElement, key: string, ahead = 0): void {
  const el = find(pane, key)
  const verse = el?.getBoundingClientRect()
  if (!verse || pane.clientHeight === 0) return
  const box = pane.getBoundingClientRect()
  const top = covered(el)
  if (verse.top >= box.top + top && verse.bottom <= box.bottom - pane.clientHeight * ahead) return
  const gap = Math.max(top, Math.min(pane.clientHeight * GAP, pane.clientHeight - verse.height))
  pane.scrollTo({ top: pane.scrollTop + verse.top - box.top - gap, behavior: 'smooth' })
}
