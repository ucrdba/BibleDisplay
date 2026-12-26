import { useEffect, useRef, useState } from 'react'
import type { LessonExportResult } from '../../../shared/lessonExport'

/** For a window that saves a file: whether it is busy, what came of it, and Esc to close when it is not. */
export function useFileSave(onSave: () => Promise<LessonExportResult>, onClose: () => void) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  // Runs before the study window's own key handler, so Esc can never clear the display from here.
  const latest = useRef({ busy, onClose })
  latest.current = { busy, onClose }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (!latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const save = async () => {
    setBusy(true)
    setStatus(null)
    try {
      const r = await onSave()
      if (r.kind === 'saved') setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      else if (r.kind === 'error') setStatus(`Could not save: ${r.message}`)
    } catch (e) {
      setStatus(`Could not save: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  return { busy, status, save }
}
