import { useEffect, useRef, useState } from 'react'
import type { LessonExportFormat, LessonExportPrefs, LessonExportResult } from '../../../shared/lessonExport'

interface Props {
  /** Steps marked ⚠: they appear as "not found". */
  problemCount: number
  prefs: LessonExportPrefs
  onPrefs(prefs: LessonExportPrefs): void
  onExport(prefs: LessonExportPrefs): Promise<LessonExportResult>
  onClose(): void
}

const warning = (n: number) =>
  n === 1
    ? `1 step can't be shown (⚠). It will appear as "not found". Export anyway?`
    : `${n} steps can't be shown (⚠). They will appear as "not found". Export anyway?`

/** Export lesson: Word or PDF, with or without the teacher's notes, opened afterwards or not. */
export function LessonExportDialog({ problemCount, prefs: initial, onPrefs, onExport, onClose }: Props) {
  const [prefs, setPrefs] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [askAnyway, setAskAnyway] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const change = (patch: Partial<LessonExportPrefs>) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    onPrefs(next)
  }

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

  const run = async () => {
    setAskAnyway(false)
    setBusy(true)
    setStatus(null)
    try {
      const r = await onExport(prefs)
      if (r.kind === 'saved') {
        setSaved(true)
        setStatus(r.openError ? `Saved: ${r.fileName}. Windows could not open it: ${r.openError}` : `Saved: ${r.fileName}`)
      } else if (r.kind === 'error') setStatus(`Could not export: ${r.message}`)
    } catch (e) {
      setStatus(`Could not export: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const format = (value: LessonExportFormat, label: string) => (
    <label className="export-choice">
      <input type="radio" name="lesson-export-format" checked={prefs.format === value} onChange={() => change({ format: value })} />
      {label}
    </label>
  )
  const tick = (key: 'includeNotes' | 'open', label: string) => (
    <label className="export-choice export-choice--block">
      <input type="checkbox" checked={prefs[key]} onChange={e => change({ [key]: e.target.checked })} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Export lesson">
      <div className="help-panel export-panel lesson-export">
        <h2>Export lesson</h2>
        <fieldset disabled={busy || askAnyway}>
          <legend>Format</legend>
          {format('docx', 'Word (.docx)')}
          {format('pdf', 'PDF')}
          {tick('includeNotes', 'Include my notes')}
          {tick('open', 'Open it when saved')}
        </fieldset>
        {askAnyway ? (
          <div className="button-row confirm-row">
            <span>{warning(problemCount)}</span>
            <button type="button" className="btn" autoFocus onClick={() => void run()}>
              Export anyway
            </button>
            <button type="button" className="btn" onClick={() => setAskAnyway(false)}>
              Back
            </button>
          </div>
        ) : (
          <div className="button-row">
            <button
              type="button"
              className="btn"
              autoFocus
              disabled={busy}
              onClick={() => (problemCount > 0 ? setAskAnyway(true) : void run())}
            >
              Export…
            </button>
            <button type="button" className="btn" disabled={busy} onClick={onClose}>
              {saved ? 'Close' : 'Cancel'}
            </button>
          </div>
        )}
        {status && <p className="muted" role="status">{status}</p>}
      </div>
    </div>
  )
}
