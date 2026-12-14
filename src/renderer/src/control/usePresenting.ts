import { useCallback, useEffect, useRef, useState } from 'react'
import { NOTHING_SHOWN, toDisplayState, wouldChange, type Shown } from '../../../shared/presenting'

export interface Presenting {
  presenting: boolean
  follow: boolean
  blank: boolean
  /** What the display shows now. */
  shown: Shown
  /** Sending would change the display. */
  changed: boolean
  start(): void
  stop(): void
  send(): void
  setFollow(on: boolean): void
  toggleBlank(): void
  /** Reloads the verses already on the display, e.g. after a highlight. Never sends anything new. */
  refresh(): Promise<void>
}

/**
 * The only code that tells the display what to show. It keeps its own snapshot, so changes to the
 * selection (`next`) stay private until they are sent, or Follow is on.
 */
export function usePresenting(next: Shown): Presenting {
  const [presenting, setPresenting] = useState(false)
  const [follow, setFollow] = useState(false)
  const [blank, setBlank] = useState(false)
  const [shown, setShown] = useState<Shown>(NOTHING_SHOWN)
  const live = useRef({ presenting: false, blank: false, shown: NOTHING_SHOWN })
  // Counts the times presenting was started, to tell a late failure of an old start from the current one.
  const starts = useRef(0)

  const put = useCallback((now: Shown, isBlank: boolean) => {
    live.current = { ...live.current, shown: now, blank: isBlank }
    setShown(now)
    setBlank(isBlank)
    window.bible.control.present(toDisplayState(now, isBlank))
  }, [])

  const ended = useCallback(() => {
    live.current = { presenting: false, blank: false, shown: NOTHING_SHOWN }
    setPresenting(false)
    setFollow(false)
    setBlank(false)
    setShown(NOTHING_SHOWN)
  }, [])

  useEffect(() => window.bible.control.onPresentingEnded(ended), [ended])

  useEffect(() => {
    if (follow) put(next, live.current.blank)
  }, [follow, next.groups, next.strongs])

  return {
    presenting,
    follow,
    blank,
    shown,
    changed: wouldChange(shown, next),
    start: () => {
      if (live.current.presenting) return
      live.current.presenting = true
      setPresenting(true)
      const mine = ++starts.current
      // Sent first: the display window asks for it as soon as it opens.
      put(next, false)
      // If the window cannot be opened there is nothing to control, unless the user has stopped and started again since.
      window.bible.control.startPresenting().catch(() => {
        if (starts.current === mine && live.current.presenting) ended()
      })
    },
    stop: () => {
      ended()
      void window.bible.control.stopPresenting()
    },
    send: () => {
      if (live.current.presenting) put(next, live.current.blank)
    },
    setFollow,
    toggleBlank: () => {
      if (live.current.presenting) put(live.current.shown, !live.current.blank)
    },
    refresh: async () => {
      // A send while loading may have used verses loaded before the highlight was saved, so load again for it.
      for (let attempt = 0; attempt < 3; attempt++) {
        const before = live.current.shown
        if (!live.current.presenting || before.passages.length === 0) return
        // If they cannot be loaded, the display stays as it was.
        const groups = await window.bible.control.loadGroups(before.passages).catch(() => null)
        if (!groups || !live.current.presenting) return
        if (live.current.shown === before) {
          put({ ...before, groups }, live.current.blank)
          return
        }
      }
    },
  }
}
