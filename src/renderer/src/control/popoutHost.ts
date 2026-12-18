import { createContext, useContext, type CSSProperties } from 'react'
import type { PopoutPanel } from '../../../shared/popouts'

/** What a section's own window needs from the study window. */
export interface PopoutHost {
  /** The theme variables of the study window, so the pop-out looks the same. */
  style: CSSProperties
  /** The study window's keyboard shortcuts. */
  onKey(e: KeyboardEvent): void
  /** Calls back when the user closes this section's window; returns how to stop listening. */
  onPopoutClosed(panel: PopoutPanel, cb: () => void): () => void
}

export const PopoutHostContext = createContext<PopoutHost>({
  style: {},
  onKey: () => {},
  onPopoutClosed: () => () => {},
})

export const usePopoutHost = () => useContext(PopoutHostContext)
