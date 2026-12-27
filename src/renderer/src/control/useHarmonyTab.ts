import { useEffect, useMemo, useRef, useState } from 'react'
import { accountPassages, entryById, toColumns, type HarmonyColumns, type HarmonyEntry } from '../../../shared/harmony'
import type { StudyPrefs } from '../../../shared/studyPrefs'
import type { DisplayGroup } from '../../../shared/types'

export interface HarmonyTab {
  /** The open event, or null. */
  entry: HarmonyEntry | null
  /** The books whose accounts are unticked. */
  hidden: ReadonlySet<number>
  /** The ticked accounts with their verses; null until they have loaded. */
  shown: HarmonyColumns | null
  failed: boolean
  open(id: string): void
  toggle(bookId: number): void
  reload(): void
  close(): void
}

const NONE: ReadonlySet<number> = new Set()

/** The reading pane's harmony tab: which event is open (remembered), its verses, and which accounts are ticked. */
export function useHarmonyTab(prefs: StudyPrefs | null, update: (patch: Partial<StudyPrefs>) => void): HarmonyTab {
  const entry = entryById(prefs?.harmony ?? null)
  const id = entry?.id ?? null
  const [loaded, setLoaded] = useState<{ id: string; groups: DisplayGroup[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [ticks, setTicks] = useState<{ id: string | null; hidden: ReadonlySet<number> }>({ id: null, hidden: NONE })
  const hidden = ticks.id === id ? ticks.hidden : NONE
  const loads = useRef(0)

  useEffect(() => {
    const mine = ++loads.current
    setFailed(false)
    if (!entry) {
      setLoaded(null)
      return
    }
    window.bible.control.loadGroups(entry.accounts.flatMap(accountPassages)).then(
      groups => mine === loads.current && setLoaded({ id: entry.id, groups }),
      () => mine === loads.current && setFailed(true),
    )
  }, [id, tries])

  const shown = useMemo(() => (entry && loaded?.id === id ? toColumns(entry, loaded.groups, hidden) : null), [id, loaded, hidden])

  return {
    entry,
    hidden,
    shown,
    failed,
    open: next => update({ harmony: next, front: 'harmony' }),
    toggle: bookId => {
      if (!entry) return
      const next = new Set(hidden)
      if (!next.delete(bookId)) next.add(bookId)
      // The last one stays.
      if (next.size < entry.accounts.length) setTicks({ id, hidden: next })
    },
    reload: () => setTries(n => n + 1),
    close: () => update({ harmony: null, ...(prefs?.front === 'harmony' && { front: 'text' as const }) }),
  }
}
