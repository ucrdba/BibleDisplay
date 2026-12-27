import { useEffect, useRef, useState } from 'react'
import type { MapEntry, MapView } from '../../../shared/maps'
import { WHOLE_VIEW } from '../../../shared/mapView'
import type { ReadingFront, StudyPrefs } from '../../../shared/studyPrefs'

/** How long the view must stay still before it is saved. */
const SAVE_AFTER_MS = 500

export interface MapTab {
  /** The open map, or null when there is none (or the catalog has not loaded yet). */
  entry: MapEntry | null
  /** The part of the open map being looked at. */
  view: MapView
  /** What the reading pane shows; never 'map' without one. */
  front: ReadingFront
  /** Opens a map and brings it forward: at the given view, else as last seen (the same map) or whole. */
  open(id: string, view?: MapView): void
  setView(view: MapView): void
  setFront(front: ReadingFront): void
  close(): void
}

/** The reading pane's map tab: which map is open, how it is zoomed, and which tab is in front. All remembered. */
export function useMapTab(
  catalog: MapEntry[] | null,
  prefs: StudyPrefs | null,
  update: (patch: Partial<StudyPrefs>) => void,
): MapTab {
  const saved = prefs?.map ?? null
  const entry = saved && catalog ? (catalog.find(m => m.id === saved.id) ?? null) : null
  const [view, setViewState] = useState<MapView>(WHOLE_VIEW)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedFront = prefs?.front ?? 'text'

  const cancelSave = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  // The remembered view, once the settings have loaded or when another map opens.
  useEffect(() => {
    if (saved) setViewState(saved.view)
  }, [saved?.id, prefs !== null])

  // A remembered map that is no longer in the catalog is forgotten.
  useEffect(() => {
    if (catalog && saved && !entry) update({ map: null, front: savedFront === 'map' ? 'text' : savedFront })
  }, [catalog, saved?.id])

  useEffect(() => cancelSave, [])

  return {
    entry,
    view,
    front: savedFront === 'map' && !entry ? 'text' : savedFront,
    open: (id, at) => {
      cancelSave()
      if (at) {
        setViewState(at)
        update({ map: { id, view: at }, front: 'map' })
        return
      }
      if (saved?.id === id) {
        // The same map: keep (and save) the newest view, and bring it forward.
        update({ map: { id, view }, front: 'map' })
        return
      }
      setViewState(WHOLE_VIEW)
      update({ map: { id, view: WHOLE_VIEW }, front: 'map' })
    },
    setView: next => {
      if (!saved) return
      setViewState(next)
      cancelSave()
      const id = saved.id
      timer.current = setTimeout(() => {
        timer.current = null
        update({ map: { id, view: next } })
      }, SAVE_AFTER_MS)
    },
    setFront: front => {
      if (front !== savedFront) update({ front })
    },
    close: () => {
      cancelSave()
      update({ map: null, front: savedFront === 'map' ? 'text' : savedFront })
    },
  }
}
