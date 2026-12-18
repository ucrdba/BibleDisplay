import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { KEY_STEP } from '../../../shared/columns'

interface Props {
  /** Find sits left of its edge; the study column sits right of its edge. */
  column: 'find' | 'study'
  /** "Find" or "Study". */
  label: string
  /** The width shown now. */
  width: number
  min: number
  max: number
  /** While dragging: the width to show, not saved yet. */
  onDrag(width: number): void
  /** The width to keep; null puts the standard width back. */
  onSet(width: number | null): void
  /** A drag ended (also when it moved nowhere or was cancelled): stop showing the unsaved width. */
  onDragEnd(): void
}

/** The edge between a side column and the reading pane: drag it, or use ← → and Home; double-click for the standard width. */
export function ColumnHandle({ column, label, width, min, max, onDrag, onSet, onDragEnd }: Props) {
  const drag = useRef<{ x: number; width: number; last: number } | null>(null)
  const clamp = (w: number) => Math.min(max, Math.max(min, Math.round(w)))
  // Moving right widens Find and narrows the study column.
  const sign = column === 'find' ? 1 : -1

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, width, last: width }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    d.last = clamp(d.width + sign * (e.clientX - d.x))
    onDrag(d.last)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.last !== d.width) onSet(d.last)
    onDragEnd()
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      onSet(clamp(width + sign * (e.key === 'ArrowRight' ? 1 : -1) * KEY_STEP))
    } else if (e.key === 'Home') {
      e.preventDefault()
      e.stopPropagation()
      onSet(null)
    }
  }

  return (
    <div
      className="col-edge"
      role="separator"
      aria-orientation="vertical"
      aria-label={`${label} column width`}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Drag to change the width; double-click for the standard width"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => onSet(null)}
      onKeyDown={key}
    />
  )
}
