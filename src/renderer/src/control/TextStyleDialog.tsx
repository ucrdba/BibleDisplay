import { useEffect, useState } from 'react'
import type { ReadingText } from '../../../shared/studyPrefs'
import type { Styles } from '../../../shared/styles'
import type { MonitorInfo } from '../../../shared/types'
import { MonitorSelect } from './MonitorSelect'
import { ReadingTextPanel } from './ReadingTextPanel'
import { StylePanel } from './StylePanel'

type Tab = 'reading' | 'display'

const TABS: { id: Tab; label: string }[] = [
  { id: 'reading', label: 'Reading' },
  { id: 'display', label: 'Display' },
]

interface Props {
  fonts: string[]
  text: ReadingText
  onText(text: ReadingText): void
  styles: Styles
  onStyles(styles: Styles): void
  monitors: MonitorInfo[]
  chosenMonitorId: number | null
  onMonitor(id: number | null): void
  onClose(): void
}

export function TextStyleDialog(props: Props) {
  const { fonts, onClose } = props
  const [tab, setTab] = useState<Tab>('reading')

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
        <div className="list-tabs" role="tablist">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              className={t.id === tab ? 'list-tab is-active' : 'list-tab'}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'reading' ? (
          <ReadingTextPanel text={props.text} fonts={fonts} onChange={props.onText} />
        ) : (
          <>
            <MonitorSelect monitors={props.monitors} chosenId={props.chosenMonitorId} onChange={props.onMonitor} />
            <StylePanel styles={props.styles} fonts={fonts} onChange={props.onStyles} />
          </>
        )}
      </div>
    </div>
  )
}
