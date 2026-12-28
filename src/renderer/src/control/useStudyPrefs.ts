import { useCallback, useEffect, useRef, useState } from 'react'
import { FOLDED_AT_FIRST, PANEL_NAMES, type PanelName } from '../../../shared/panels'
import type { StudyPrefs } from '../../../shared/studyPrefs'

type Patch = Partial<StudyPrefs> | ((now: StudyPrefs) => Partial<StudyPrefs>)

/** Saved study window choices; null until they have loaded. */
export function useStudyPrefs(): {
  prefs: StudyPrefs | null
  /** Given a function, it gets the choices as they are now, for steps that come faster than the window is drawn. */
  update(patch: Patch): void
} {
  const [prefs, setPrefs] = useState<StudyPrefs | null>(null)
  const latest = useRef<StudyPrefs | null>(null)

  useEffect(() => {
    void window.bible.control.getStudyPrefs().then(p => {
      latest.current = p
      setPrefs(p)
    })
  }, [])

  const update = useCallback((patch: Patch) => {
    if (!latest.current) return
    latest.current = { ...latest.current, ...(typeof patch === 'function' ? patch(latest.current) : patch) }
    setPrefs(latest.current)
    void window.bible.control.setStudyPrefs(latest.current)
  }, [])

  return { prefs, update }
}

export type Folded = Record<PanelName, boolean>

/** Which columns and sections are folded. */
export function usePanels(): { folded: Folded; fold(panel: PanelName, folded: boolean): void } {
  const [folded, setFolded] = useState<Folded>(
    () => Object.fromEntries(PANEL_NAMES.map(p => [p, FOLDED_AT_FIRST.includes(p)])) as Folded,
  )

  useEffect(() => {
    for (const p of PANEL_NAMES) {
      void window.bible.control.getPanelCollapsed(p).then(value => setFolded(f => ({ ...f, [p]: value })))
    }
  }, [])

  const fold = useCallback((panel: PanelName, value: boolean) => {
    setFolded(f => ({ ...f, [panel]: value }))
    void window.bible.control.setPanelCollapsed(panel, value)
  }, [])

  return { folded, fold }
}
