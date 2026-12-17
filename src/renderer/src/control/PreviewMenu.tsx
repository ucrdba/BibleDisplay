import { useEffect, type RefObject } from 'react'

interface Props {
  x: number
  y: number
  menuRef: RefObject<HTMLDivElement | null>
  /** False when nothing is on screen; every item is then disabled. */
  canSave: boolean
  onClose(): void
  onSaveList(): void
  onSaveText(): void
  onPrint(): void
  onAddRecent(): void
  onAddToLesson(): void
  onClear(): void
}

/** The reading pane's right-click menu. */
export function PreviewMenu({
  x,
  y,
  menuRef,
  canSave,
  onClose,
  onSaveList,
  onSaveText,
  onPrint,
  onAddRecent,
  onAddToLesson,
  onClear,
}: Props) {
  // Runs before the study window's own key handler, so Esc only closes the menu, wherever focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const item = (label: string, action: () => void, autoFocus = false) => (
    <button
      type="button"
      role="menuitem"
      autoFocus={autoFocus}
      disabled={!canSave}
      onClick={() => {
        onClose()
        action()
      }}
    >
      {label}
    </button>
  )

  return (
    <div
      className="context-menu"
      ref={menuRef}
      style={{ left: x, top: y }}
      role="menu"
    >
      {item('Save verse list…', onSaveList, true)}
      {item('Save verse text…', onSaveText)}
      {item('Print…', onPrint)}
      <div className="context-menu__sep" role="separator" />
      {item('Add to Recent', onAddRecent)}
      {item('Add to lesson', onAddToLesson)}
      {item('Clear', onClear)}
    </div>
  )
}
