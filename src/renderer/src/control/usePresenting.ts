import { useCallback, useEffect, useRef, useState } from 'react'
import { NOTHING_SHOWN, toDisplayState, wouldChange, type Shown } from '../../../shared/presenting'

/** Follow sends map moves at most this often. */
export const FOLLOW_MAP_MS = 100

/** Whether Follow is on, and how to change it. The caller keeps it, so it outlasts Stop and restarts. */
export interface FollowState {
  follow: boolean
  setFollow(on: boolean): void
}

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
  /** Shows something other than what is in front, at once (Show on display). */
  showNow(shown: Shown): void
  setFollow(on: boolean): void
  toggleBlank(): void
  /** Reloads the verses already on the display, e.g. after a highlight. Never sends anything new. */
  refresh(): Promise<void>
}

/**
 * The only code that tells the display what to show. It keeps its own snapshot, so changes to the
 * selection (`next`) stay private until they are sent, or Follow is on.
 */
export function usePresenting(next: Shown, followState: FollowState): Presenting {
  const [presenting, setPresenting] = useState(false)
  const { follow, setFollow } = followState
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
    setBlank(false)
    setShown(NOTHING_SHOWN)
  }, [])

  useEffect(() => window.bible.control.onPresentingEnded(ended), [ended])

  // Follow: verses go at once; a map being zoomed or dragged goes at most every FOLLOW_MAP_MS, ending with the latest view.
  const nextRef = useRef(next)
  nextRef.current = next
  const followRef = useRef(follow)
  followRef.current = follow
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastFollow = useRef(0)
  useEffect(() => {
    if (!follow || followTimer.current) return
    const go = () => {
      followTimer.current = null
      if (!followRef.current || !live.current.presenting) return
      lastFollow.current = Date.now()
      put(nextRef.current, live.current.blank)
    }
    const wait = nextRef.current.map ? lastFollow.current + FOLLOW_MAP_MS - Date.now() : 0
    if (wait > 0) followTimer.current = setTimeout(go, wait)
    else go()
  }, [follow, next.groups, next.strongs, next.map])
  useEffect(
    () => () => {
      if (followTimer.current) clearTimeout(followTimer.current)
    },
    [],
  )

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
    showNow: shown => {
      if (live.current.presenting) put(shown, live.current.blank)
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
