import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { POPOUT_SIZES, popoutFrameName, popoutWindowTitle, type PopoutPanel } from '../../../shared/popouts'
import { copyStyles } from './copyStyles'
import { PanelWindowContext } from './panelWindow'
import { usePopoutHost } from './popoutHost'

interface Props {
  panel: PopoutPanel
  /** The user closed the window. */
  onClosed(): void
  /** No window could be opened. */
  onFailed(): void
  children: ReactNode
}

/**
 * Opens a section's own window and draws the section in it. The section stays part of the study window's page, so it
 * keeps its state and its clicks reach the study window. Going away closes the window without reporting it.
 */
export function PopoutWindow({ panel, onClosed, onFailed, children }: Props) {
  const host = usePopoutHost()
  const [target, setTarget] = useState<{ win: Window; root: HTMLElement } | null>(null)
  const latest = useRef({ onClosed, onFailed, host })
  latest.current = { onClosed, onFailed, host }

  useEffect(() => {
    const { width, height } = POPOUT_SIZES[panel]
    const win = window.open('about:blank', popoutFrameName(panel), `width=${width},height=${height}`)
    if (!win) {
      latest.current.onFailed()
      return
    }
    const doc = win.document
    doc.title = popoutWindowTitle(panel)
    const stopStyles = copyStyles(document, doc)
    const root = doc.createElement('div')
    root.id = 'root'
    doc.body.replaceChildren(root)
    const onKey = (e: KeyboardEvent) => latest.current.host.onKey(e)
    win.addEventListener('keydown', onKey)
    const stopListening = latest.current.host.onPopoutClosed(panel, () => latest.current.onClosed())
    setTarget({ win, root })
    return () => {
      stopListening()
      win.removeEventListener('keydown', onKey)
      stopStyles()
      setTarget(null)
      win.close()
    }
  }, [panel])

  if (!target) return null
  return createPortal(
    <PanelWindowContext.Provider value={target.win}>
      <div className="control popout" style={host.style}>
        {children}
      </div>
    </PanelWindowContext.Provider>,
    target.root,
  )
}
