import { createContext, useContext } from 'react'

/** The window a section is drawn in: the study window, or the section's own window when it is popped out. */
// (globalThis.window: modules that only import this for a pure helper are also loaded where there is no window.)
export const PanelWindowContext = createContext<Window>(globalThis.window)

export const usePanelWindow = () => useContext(PanelWindowContext)

/** A ResizeObserver from the element's own window, so it keeps measuring in a pop-out. */
export function observeSize(el: Element, cb: ResizeObserverCallback): ResizeObserver {
  const Observer = (el.ownerDocument.defaultView as (Window & typeof globalThis) | null)?.ResizeObserver ?? ResizeObserver
  return new Observer(cb)
}
