import { useState } from 'react'
import type { LessonExportFormat, LessonExportResult } from '../../../shared/lessonExport'
import { inBibleOrder, type CardsRequest, type MemoryVerse } from '../../../shared/memory'
import { spanLabel } from '../../../shared/parser'
import { useFileSave } from './useFileSave'
import './memory.css'

export type CardsFilePrefs = Omit<CardsRequest, 'verses'>

interface Props {
  list: MemoryVerse[]
  prefs: CardsFilePrefs
  onPrefs(prefs: CardsFilePrefs): void
  onSave(verses: MemoryVerse[]): Promise<LessonExportResult>
  onClose(): void
}

/** Print cards: saves the ticked verses as cards to cut out, in Word or PDF, to print from there. */
export function CardsPrintDialog({ list, prefs, onPrefs, onSave, onClose }: Props) {
  const verses = inBibleOrder(list)
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const ticked = verses.filter(v => !off.has(spanLabel(v)))
  const { busy, status, save } = useFileSave(() => onSave(ticked), onClose)
  const format = (value: LessonExportFormat, label: string) => (
    <label className="export-choice">
      <input type="radio" name="cards-format" checked={prefs.format === value} onChange={() => onPrefs({ ...prefs, format: value })} />
      {label}
    </label>
  )
  return (
    <div className="help-overlay" role="dialog" aria-modal="true" aria-label="Print cards">
      <div className="help-panel export-panel lesson-export cards-print">
        <h2>Print cards</h2>
        <p className="muted">Saves cards to cut out, eight to a page. A long passage gets a wider card.</p>
        <fieldset disabled={busy}>
          <legend>Verses</legend>
          <div className="button-row">
            <button type="button" className="btn btn--small" onClick={() => setOff(new Set())}>
              Select all
            </button>
            <button type="button" className="btn btn--small" onClick={() => setOff(new Set(verses.map(spanLabel)))}>
              Select none
            </button>
          </div>
          <div className="cards-print__verses">
            {verses.map(spanLabel).map(label => (
              <label key={label} className="export-choice export-choice--block">
                <input
                  type="checkbox"
                  checked={!off.has(label)}
                  onChange={e => setOff(new Set(e.target.checked ? [...off].filter(x => x !== label) : [...off, label]))}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Format</legend>
          {format('docx', 'Word (.docx)')}
          {format('pdf', 'PDF')}
          <label className="export-choice export-choice--block">
            <input type="checkbox" checked={prefs.open} onChange={e => onPrefs({ ...prefs, open: e.target.checked })} />
            Open it when saved
          </label>
        </fieldset>
        <div className="button-row">
          <button type="button" className="btn btn--primary" autoFocus disabled={busy || ticked.length === 0} onClick={() => void save()}>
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
