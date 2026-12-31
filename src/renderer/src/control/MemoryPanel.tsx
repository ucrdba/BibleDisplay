import { useContext } from 'react'
import { dueLater, dueNow, dueText, type MemoryVerse } from '../../../shared/memory'
import { spanLabel } from '../../../shared/parser'
import type { VerseSpan } from '../../../shared/types'
import { WorkButtonsContext, WorkChoices } from './WorkChoices'
import type { MemoryControl } from './useMemory'
import './memory.css'

const MENU_HEIGHT = 100

interface Props {
  control: MemoryControl
  /** Adds the selected passages; null when none are selected. */
  onAdd: (() => void) | null
  onOpen(span: VerseSpan): void
  onPractice(verses: MemoryVerse[]): void
  onPrint(): void
}

/** The Memory tab: the verses being learned by heart, and when each comes back. */
export function MemoryPanel({ control, onAdd, onOpen, onPractice, onPrint }: Props) {
  const { list, today, failed } = control
  const inMenu = useContext(WorkButtonsContext) === 'menu'
  if (!list)
    return failed ? (
      <p className="error-text" role="alert">
        Your memory verses couldn&apos;t be read.{' '}
        <button type="button" className="link-btn" onClick={control.retry}>
          Retry
        </button>
      </p>
    ) : (
      <p className="muted">Loading…</p>
    )
  const now = dueNow(list, today)
  const later = dueLater(list, today)
  const rows = (verses: MemoryVerse[], due: boolean) => (
    <ul>
      {verses.map(v => {
        const label = spanLabel(v)
        return (
          <li key={label} className="memory-verse">
            <button type="button" className="link-btn" onClick={() => onOpen(v)}>
              {label}
            </button>
            {!due && <span className="muted">{dueText(v.due, today)}</span>}
            <button type="button" className="btn btn--small" aria-label={`Practice ${label}`} onClick={() => onPractice([v])}>
              Practice
            </button>
            <button type="button" className="icon-btn" title={`Remove ${label}`} aria-label={`Remove ${label}`} onClick={() => control.remove(v)}>
              ×
            </button>
          </li>
        )
      })}
    </ul>
  )
  return (
    <section className="list memory" aria-label="Memory verses">
      {failed && (
        <p className="error-text" role="alert">
          Couldn&apos;t save your memory verses.
        </p>
      )}
      <WorkChoices
        groups={[
          [
            { label: 'Practice due verses', primary: true, disabled: now.length === 0, onClick: () => onPractice(now) },
            { label: 'Add these verses', title: 'Add the selected verses to this list', disabled: !onAdd, onClick: () => onAdd?.() },
            { label: 'Print cards…', disabled: list.length === 0, onClick: onPrint },
          ],
        ]}
        small
        main="Practice due verses"
        more="Practice, add verses, or print cards"
        menuHeight={MENU_HEIGHT}
      />
      {control.undo && (
        <p className="muted" role="status">
          Removed.{' '}
          <button type="button" className="link-btn" onClick={control.undo}>
            Undo
          </button>
        </p>
      )}
      {list.length === 0 ? (
        <p className="muted">Select a verse, then click {inMenu && '▾ and '}Add these verses. You can also right-click a verse.</p>
      ) : (
        <>
          <h4>Due today</h4>
          {now.length > 0 ? rows(now, true) : <p className="muted">Nothing is due today.</p>}
          {later.length > 0 && (
            <>
              <h4>Later</h4>
              {rows(later, false)}
            </>
          )}
        </>
      )}
    </section>
  )
}
