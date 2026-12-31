import { useEffect, useRef, type ReactNode } from 'react'
import { SECTION_SIZE_MAX, SECTION_SIZE_MIN, USUAL_SIZE } from '../../../shared/sectionSize'
import { usePanelWindow } from './panelWindow'
import type { SectionSize } from './SectionBody'

const WIDTH = 270
const HEIGHT = 215

interface Props {
  /** Where it was right-clicked. */
  x: number
  y: number
  onClose(): void
  /** About how tall it is, to keep it in the window. */
  height?: number
  children: ReactNode
}

/** The right-click menu of a section's name, or of something in a section. */
export function SectionMenu({ x, y, onClose, height = HEIGHT, children }: Props) {
  const win = usePanelWindow()
  const menuRef = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) close.current()
    }
    // Before the study window's own keys, so Esc only closes the menu.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close.current()
    }
    win.addEventListener('mousedown', onDown)
    win.addEventListener('keydown', onKey, true)
    return () => {
      win.removeEventListener('mousedown', onDown)
      win.removeEventListener('keydown', onKey, true)
    }
  }, [win])

  const left = Math.min(x, Math.max(0, win.innerWidth - WIDTH))
  const top = Math.min(y, Math.max(0, win.innerHeight - height))
  return (
    <div className="context-menu" ref={menuRef} style={{ left, top }} role="menu">
      {children}
    </div>
  )
}

/** The menu's text sizes. Larger and Smaller leave the menu open, to be clicked again. */
export function SizeItems({ size, onClose }: { size: SectionSize; onClose(): void }) {
  return (
    <>
      <button type="button" role="menuitem" disabled={size.value >= SECTION_SIZE_MAX} onClick={() => size.onStep(1)}>
        Larger text
      </button>
      <button type="button" role="menuitem" disabled={size.value <= SECTION_SIZE_MIN} onClick={() => size.onStep(-1)}>
        Smaller text
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={size.value === USUAL_SIZE}
        onClick={() => {
          size.onUsual()
          onClose()
        }}
      >
        Usual size
      </button>
    </>
  )
}
