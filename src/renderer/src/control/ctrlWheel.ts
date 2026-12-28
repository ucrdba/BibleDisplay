/** How far the wheel turns for one step: less than a notch of a mouse wheel, so a pinch on a touchpad (many small turns) works too. */
const STEP_PX = 25

/**
 * Reports Ctrl + mouse wheel over an element, 1 for up (larger). Not React's onWheel, which cannot stop the browser's
 * own answer to it. Returns the way to stop listening.
 */
export function onCtrlWheel(el: HTMLElement, onStep: (dir: 1 | -1) => void): () => void {
  let turned = 0
  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey) {
      turned = 0
      return
    }
    e.preventDefault()
    if (e.deltaY === 0) return
    // Turned back: start again.
    if (turned * e.deltaY < 0) turned = 0
    turned += e.deltaMode === 0 ? e.deltaY : e.deltaY * STEP_PX
    if (Math.abs(turned) < STEP_PX) return
    onStep(turned < 0 ? 1 : -1)
    turned = 0
  }
  el.addEventListener('wheel', onWheel, { passive: false })
  return () => el.removeEventListener('wheel', onWheel)
}

/** How much an element is enlarged. Places on the screen are divided by it to get places inside the element. */
export const zoomOf = (el: Element): number => el.currentCSSZoom ?? 1
