import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NOTHING_SHOWN, textKey, toDisplayState, wouldChange, type Shown } from '../../../shared/presenting'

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
  /** The verse the audio is reading, marked on the display, or null. */
  reading: string | null
  /** Sending would change the display. */
  changed: boolean
  start(): void
  stop(): void
  send(): void
  /** Shows something other than what is in front, at once (Show on display). */
  showNow(shown: Shown): void
  /** Shows the chapter the audio is reading. Follow leaves it there until the user chooses other verses or a map. */
  showReading(shown: Shown): void
  markReading(verse: string | null): void
  setFollow(on: boolean): void
  toggleBlank(): void
  /** Practicing by heart with the class: shows a passage with blanks. Nothing else reaches the display until finishPractice. */
  practice(shown: Shown): void
  /** Puts back what practice took the place of. */
  finishPractice(): void
  /** Reloads the verses already on the display, e.g. after a highlight. Never sends anything new. */
  refresh(): Promise<void>
}

const asItIs = (shown: Shown) => shown

/**
 * The only code that tells the display what to show. It keeps its own snapshot, so changes to the
 * selection (`next`) stay private until they are sent, or Follow is on. `forClass` puts the translations
 * the class sees beside whatever is sent.
 */
export function usePresenting(chosen: Shown, followState: FollowState, forClass: (shown: Shown) => Shown = asItIs): Presenting {
  const next = useMemo(() => forClass(chosen), [chosen, forClass])
  const forClassRef = useRef(forClass)
  forClassRef.current = forClass
  const [presenting, setPresenting] = useState(false)
  const { follow, setFollow } = followState
  const [blank, setBlank] = useState(false)
  const [shown, setShown] = useState<Shown>(NOTHING_SHOWN)
  const live = useRef({ presenting: false, blank: false, shown: NOTHING_SHOWN })
  const [reading, setReading] = useState<string | null>(null)
  const readingRef = useRef<string | null>(null)
  /** While the audio's chapter is on the display: the selection it was put over. */
  const under = useRef<string | null>(null)
  /** While practicing with the class: what the display had before, and the selection then. */
  const held = useRef<{ shown: Shown; blank: boolean; next: Shown } | null>(null)
  // Counts the times presenting was started, to tell a late failure of an old start from the current one.
  const starts = useRef(0)

  const put = useCallback((now: Shown, isBlank: boolean) => {
    live.current = { ...live.current, shown: now, blank: isBlank }
    setShown(now)
    setBlank(isBlank)
    window.bible.control.present(toDisplayState(now, isBlank, held.current ? null : readingRef.current))
  }, [])

  const ended = useCallback(() => {
    live.current = { presenting: false, blank: false, shown: NOTHING_SHOWN }
    under.current = null
    held.current = null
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
  const wasFollowing = useRef(follow)
  useEffect(() => {
    // Ticking Follow sends what is in front, whatever the audio has put on the display.
    if (follow && !wasFollowing.current) under.current = null
    wasFollowing.current = follow
    if (!follow || followTimer.current) return
    const go = () => {
      followTimer.current = null
      if (!followRef.current || !live.current.presenting || held.current) return
      lastFollow.current = Date.now()
      // Only a Strong's entry or the translations are new: they join the chapter being read.
      if (under.current !== null && under.current === textKey(nextRef.current)) {
        put(forClassRef.current({ ...live.current.shown, strongs: nextRef.current.strongs }), live.current.blank)
        return
      }
      under.current = null
      put(nextRef.current, live.current.blank)
    }
    const wait = nextRef.current.map ? lastFollow.current + FOLLOW_MAP_MS - Date.now() : 0
    if (wait > 0) followTimer.current = setTimeout(go, wait)
    else go()
  }, [follow, next.groups, next.strongs, next.map, next.columns, next.slide, forClass])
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
    reading: held.current ? null : reading,
    changed: wouldChange(shown, next),
    start: () => {
      if (live.current.presenting) return
      live.current.presenting = true
      setPresenting(true)
      const mine = ++starts.current
      under.current = null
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
      if (held.current) return
      under.current = null
      if (live.current.presenting) put(next, live.current.blank)
    },
    showNow: shown => {
      if (held.current) return
      under.current = null
      if (live.current.presenting) put(forClass(shown), live.current.blank)
    },
    showReading: shown => {
      if (!live.current.presenting || held.current) return
      under.current = textKey(nextRef.current)
      put(forClass(shown), live.current.blank)
    },
    markReading: verse => {
      if (verse === readingRef.current) return
      readingRef.current = verse
      setReading(verse)
      if (live.current.presenting && !held.current) put(live.current.shown, live.current.blank)
    },
    practice: shown => {
      if (!live.current.presenting) return
      const begins = !held.current
      held.current ??= { shown: live.current.shown, blank: live.current.blank, next: nextRef.current }
      put(shown, begins ? false : live.current.blank)
    },
    finishPractice: () => {
      const before = held.current
      if (!before) return
      held.current = null
      // Follow missed what was chosen meanwhile (in a section's own window).
      const missed = followRef.current && wouldChange(before.next, nextRef.current)
      put(missed ? nextRef.current : before.shown, before.blank)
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
