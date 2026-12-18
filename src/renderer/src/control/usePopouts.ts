import { useCallback, useEffect, useState } from 'react'
import { emptyPopouts, openFlags, type PopoutOpen, type PopoutPanel } from '../../../shared/popouts'

export interface Popouts {
  /** Which sections are in their own windows. */
  out: PopoutOpen
  /** The section whose window could not be opened just now. */
  failed: PopoutPanel | null
  popOut(panel: PopoutPanel): void
  bringBack(panel: PopoutPanel): void
  /** Brings a section's window to the front. */
  show(panel: PopoutPanel): void
  failedToOpen(panel: PopoutPanel): void
}

const api = () => window.bible.control

export function usePopouts(): Popouts {
  const [out, setOut] = useState<PopoutOpen>(() => openFlags(emptyPopouts()))
  const [failed, setFailed] = useState<PopoutPanel | null>(null)

  useEffect(() => {
    let live = true
    void api()
      .getPopouts()
      .then(saved => {
        if (live) setOut(saved)
      })
    return () => {
      live = false
    }
  }, [])

  const set = useCallback((panel: PopoutPanel, open: boolean) => {
    setOut(o => (o[panel] === open ? o : { ...o, [panel]: open }))
    void api().setPopoutOpen(panel, open)
  }, [])

  const popOut = useCallback(
    (panel: PopoutPanel) => {
      setFailed(null)
      set(panel, true)
    },
    [set],
  )
  const bringBack = useCallback((panel: PopoutPanel) => set(panel, false), [set])
  const show = useCallback((panel: PopoutPanel) => void api().focusPopout(panel), [])
  const failedToOpen = useCallback(
    (panel: PopoutPanel) => {
      setFailed(panel)
      set(panel, false)
    },
    [set],
  )

  return { out, failed, popOut, bringBack, show, failedToOpen }
}
