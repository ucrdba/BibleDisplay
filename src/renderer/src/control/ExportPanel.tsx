import { useEffect, useMemo, useRef, useState } from 'react'
import { BOOKS } from '../../../shared/books'
import {
  BOOK_SETS,
  needsSizeWarning,
  type ExportFormat,
  type ExportProgress,
  type ExportRequest,
  type ExportSelection,
  type ExportSize,
} from '../../../shared/exportSelection'
import { parseReferences } from '../../../shared/parser'
import type { BibleIndex, SaveResult } from '../../../shared/types'

interface Props {
  index: BibleIndex
  strongsAvailable: boolean
  onExport(request: ExportRequest): Promise<SaveResult>
  onCancel(): void
  onProgress(cb: (progress: ExportProgress) => void): () => void
  onClose(): void
}

const TESTAMENTS = [
  { label: 'Old Testament', books: BOOKS.slice(0, 39) },
  { label: 'New Testament', books: BOOKS.slice(39) },
]

export function ExportPanel({ index, strongsAvailable, onExport, onCancel, onProgress, onClose }: Props) {
  const [mode, setMode] = useState<ExportSelection['kind']>('books')
  const [bookIds, setBookIds] = useState<number[]>([])
  const [text, setText] = useState('')
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [size, setSize] = useState<ExportSize>('standard')
  const [strongs, setStrongs] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const cancelPressed = useRef(false)

  const parsed = useMemo(() => parseReferences(text, index), [text, index])
  const ready = mode === 'books' ? bookIds.length > 0 : parsed.groups.length > 0 && parsed.errors.length === 0

  const request: ExportRequest = {
    selection:
      mode === 'books'
        ? { kind: 'books', bookIds }
        : {
            kind: 'passages',
            passages: parsed.groups.map(({ label, bookId, startChapter, startVerse, endChapter, endVerse }) => ({
              label,
              bookId,
              startChapter,
              startVerse,
              endChapter,
              endVerse,
            })),
          },
    format,
    size,
    strongs: format === 'pdf' && strongsAvailable && strongs,
  }

  useEffect(() => onProgress(setProgress), [onProgress])

  // Runs before the control window's own key handler, so Esc can never clear the display from here.
  const latest = useRef({ busy, onClose })
  latest.current = { busy, onClose }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (!latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const toggleBook = (id: number) =>
    setBookIds(cur => (cur.includes(id) ? cur.filter(b => b !== id) : [...cur, id].sort((a, b) => a - b)))

  const run = async () => {
    cancelPressed.current = false
    setBusy(true)
    setProgress(null)
    setStatus(null)
    try {
      const result = await onExport(request)
      if (result.kind === 'saved') setStatus(`Saved: ${result.fileName}`)
      else if (result.kind === 'error') setStatus(`Could not export: ${result.message}`)
      else if (cancelPressed.current) setStatus('Export canceled')
    } catch (e) {
      setStatus(`Could not export: ${(e as Error).message}`)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const cancel = () => {
    cancelPressed.current = true
    onCancel()
  }

  const radio = <T extends string>(name: string, value: T, current: T, set: (v: T) => void, label: string) => (
    <label className="export-choice">
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => set(value)} />
      {label}
    </label>
  )

  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Export">
      <div className="help-panel export-panel">
        <h2>Export</h2>
        <button
          type="button"
          className="icon-btn help-close"
          aria-label="Close export"
          autoFocus
          disabled={busy}
          onClick={onClose}
        >
          ✕
        </button>

        <fieldset disabled={busy}>
          <legend>What to export</legend>
          {radio('export-mode', 'books', mode, setMode, 'Books')}
          {radio('export-mode', 'passages', mode, setMode, 'Passages')}

          {mode === 'books' ? (
            <>
              <div className="button-row export-sets">
                {BOOK_SETS.map(s => (
                  <button key={s.label} type="button" className="btn" onClick={() => setBookIds(s.bookIds)}>
                    {s.label}
                  </button>
                ))}
                <button type="button" className="btn" onClick={() => setBookIds([])}>
                  None
                </button>
              </div>
              <div className="export-books">
                {TESTAMENTS.map(t => (
                  <section key={t.label} aria-label={t.label}>
                    <h3>{t.label}</h3>
                    <div className="export-books__list">
                      {t.books.map(b => (
                        <label key={b.id} className="export-choice">
                          <input type="checkbox" checked={bookIds.includes(b.id)} onChange={() => toggleBook(b.id)} />
                          {b.name}
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                className="export-passages"
                aria-label="Passages"
                placeholder="ps 23, jn 3:16-18, rom 8"
                spellCheck={false}
                autoFocus
                value={text}
                onChange={e => setText(e.target.value)}
              />
              {parsed.errors.length > 0 && (
                <ul className="ref-input__errors">
                  {parsed.errors.map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </fieldset>

        <fieldset disabled={busy}>
          <legend>Format</legend>
          {radio('export-format', 'pdf', format, setFormat, 'PDF')}
          {radio('export-format', 'text', format, setFormat, 'Plain text')}
        </fieldset>

        {format === 'pdf' && (
          <fieldset disabled={busy}>
            <legend>Text size</legend>
            {radio('export-size', 'standard', size, setSize, 'Standard')}
            {radio('export-size', 'large', size, setSize, 'Large print')}
            {strongsAvailable && (
              <label className="export-choice export-choice--block">
                <input type="checkbox" checked={strongs} onChange={e => setStrongs(e.target.checked)} />
                Include Strong's numbers
              </label>
            )}
          </fieldset>
        )}

        {ready && needsSizeWarning(request, index) && (
          <p className="export-warning">Large print of this much text can run to thousands of pages.</p>
        )}

        <div className="button-row">
          {busy ? (
            <>
              <progress aria-label="Export progress" max={progress?.total ?? 1} value={progress?.done ?? 0} />
              <button type="button" className="btn" onClick={cancel}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" disabled={!ready} onClick={() => void run()}>
              Export…
            </button>
          )}
          <span role="status">{status}</span>
        </div>
      </div>
    </div>
  )
}
