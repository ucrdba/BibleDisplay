import { useEffect, type ReactNode } from 'react'

interface Props {
  onClose(): void
  children: ReactNode
}

export function TextStyleDialog({ onClose, children }: Props) {
  // Runs before the study window's own key handler, so Esc only closes this dialog.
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

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Text style">
      <div className="help-panel text-style">
        <h2>Text style</h2>
        <button type="button" className="icon-btn help-close" aria-label="Close text style" autoFocus onClick={onClose}>
          ✕
        </button>
        {children}
      </div>
    </div>
  )
}
