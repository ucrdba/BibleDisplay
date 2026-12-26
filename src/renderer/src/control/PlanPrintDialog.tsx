import { useEffect, useRef, useState } from 'react'
import type { LessonExportResult } from '../../../shared/lessonExport'
import { PLAN_TITLE_MAX, type PlanPrintRequest } from '../../../shared/readingPlan'

export type PlanPrintPrefs = Omit<PlanPrintRequest, 'plan' | 'title'>

interface Props {
  title: string
  onTitle(title: string): void
  prefs: PlanPrintPrefs
  onPrefs(prefs: PlanPrintPrefs): void
  onSave(): Promise<LessonExportResult>
  onClose(): void
}

/** Print plan: saves it as Word or PDF, to print from there. */
export function PlanPrintDialog({ title, onTitle, prefs, onPrefs, onSave, onClose }: Props) {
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
  const radio = <K extends 'numbers' | 'format'>(key: K, value: PlanPrintPrefs[K], label: string) => (
    <label className="export-choice">
      <input type="radio" name={`plan-${key}`} checked={prefs[key] === value} onChange={() => onPrefs({ ...prefs, [key]: value })} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Print plan">
      <div className="help-panel export-panel lesson-export plan-print">
        <h2>Print plan</h2>
        <p className="muted">Saves the whole year as a file to print, with an empty box beside each reading.</p>
        <fieldset disabled={busy}>
          <legend>Title</legend>
          <input type="text" aria-label="Title" maxLength={PLAN_TITLE_MAX} value={title} onChange={e => onTitle(e.target.value)} />
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Show</legend>
          {radio('numbers', false, 'Dates')}
          {radio('numbers', true, 'Day numbers (Day 1, Day 2…)')}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Format</legend>
          {radio('format', 'docx', 'Word (.docx)')}
          {radio('format', 'pdf', 'PDF')}
          <label className="export-choice export-choice--block">
            <input type="checkbox" checked={prefs.open} onChange={e => onPrefs({ ...prefs, open: e.target.checked })} />
            Open it when saved
          </label>
        </fieldset>
        <div className="button-row">
          <button type="button" className="btn btn--primary" autoFocus disabled={busy} onClick={() => void save()}>
            Save…
          </button>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Close
          </button>
        </div>
        {status && (
          <p className="muted" role="status">
            {status}
          </p>
        )}
      </div>
    </div>
  )
}
