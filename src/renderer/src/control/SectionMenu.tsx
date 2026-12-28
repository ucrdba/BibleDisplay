import { useEffect, useRef, type ReactNode } from 'react'
import { SECTION_SIZE_MAX, SECTION_SIZE_MIN, USUAL_SIZE } from '../../../shared/sectionSize'
import type { SectionSize } from './SectionBody'

const WIDTH = 270
const HEIGHT = 215

interface Props {
  /** Where it was right-clicked. */
  x: number
  y: number
  onClose(): void
  children: ReactNode
}

/** The right-click menu of a section's name. */
export function SectionMenu({ x, y, onClose, children }: Props) {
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
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])

  const left = Math.min(x, Math.max(0, window.innerWidth - WIDTH))
  const top = Math.min(y, Math.max(0, window.innerHeight - HEIGHT))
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
