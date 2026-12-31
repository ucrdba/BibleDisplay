import type { VerseSpan } from '../../../shared/types'
import type { StrongsState } from './strongsState'
import { StrongsEntryView } from './StrongsEntryView'
import { WordStudy } from './WordStudy'

interface Props {
  state: StrongsState
  onLink(id: string): void
  onBack(): void
  onDisplay: boolean
  onToggleDisplay(on: boolean): void
  /** The word study's verses: false when a click already adds one, so + is not needed. */
  showAdd: boolean
  onOpen(target: VerseSpan): void
  onAdd(target: VerseSpan): void
}

const DOT = '\u00b7'

/** What was looked up, or why there is nothing. */
export function strongsBody(state: StrongsState, onLink: (id: string) => void) {
  const v = state.view
  switch (v.kind) {
    case 'empty':
      return <p className="muted">Click a word in the text to see its Strong&apos;s entry.</p>
    case 'unavailable':
      return <p className="muted">Strong&apos;s data not installed {'\u2014'} run npm run import-strongs.</p>
    case 'untagged':
      return <p className="muted">{`No Strong's number for '${v.word}'.`}</p>
    case 'missing':
      return <p className="muted">{`No entry for ${v.id}.`}</p>
    case 'entry':
      return <StrongsEntryView entry={v.entry} onLink={onLink} />
  }
}

/** "G2316 · Greek · “God” in John 3:16". */
export const strongsTitle = ({ view: v }: StrongsState) =>
  v.kind === 'entry' ? [v.entry.id, v.entry.id.startsWith('H') ? 'Hebrew' : 'Greek', ...(v.context ? [v.context] : [])].join(` ${DOT} `) : ''

export function StrongsPanel({ state, onLink, onBack, onDisplay, onToggleDisplay, showAdd, onOpen, onAdd }: Props) {
  const v = state.view
  return (
    <div className="strongs-panel" data-copy-all>
      <div className="strongs-panel__bar">
        {v.kind === 'entry' && (
          <span className="strongs-panel__title">
            {strongsTitle(state)}
          </span>
        )}
        <label className="strongs-panel__display" title="Also show the entry on the display, under the verses">
          <input type="checkbox" checked={onDisplay} onChange={e => { onToggleDisplay(e.target.checked); e.currentTarget.blur() }} /> Show on display
        </label>
        {state.back.length > 0 && (
          <button type="button" className="btn strongs-panel__back" onClick={onBack}>
            Back
          </button>
        )}
      </div>
      <div className="strongs-panel__body">
        {v.kind === 'entry' ? (
          <WordStudy id={v.entry.id} showAdd={showAdd} onOpen={onOpen} onAdd={onAdd}>
            {strongsBody(state, onLink)}
          </WordStudy>
        ) : (
          strongsBody(state, onLink)
        )}
      </div>
    </div>
  )
}
