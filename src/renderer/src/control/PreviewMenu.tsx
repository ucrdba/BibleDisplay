import { useEffect, useRef } from 'react'
import type { VerseAudioActions } from './verseAudioMenu'

/** Copying from the reading pane. */
export interface CopyActions {
  /** Words are dragged over, so Copy has something to copy. */
  hasText: boolean
  onCopy(): void
  /** "Copy verses" or "Copy chapter": the text with its reference and verse numbers. */
  versesLabel: string
  onCopyVerses(): void
}

/** For all the selected verses. */
export interface SelectionActions {
  /** False when nothing is on screen; every item is then disabled. */
  canSave: boolean
  onSaveList(): void
  onSaveText(): void
  onPrint(): void
  onAddRecent(): void
  onAddToLesson(): void
  onClear(): void
}

interface Props {
  x: number
  y: number
  onClose(): void
  /** The items for all the selected verses. In the teacher view they are left out, all together. */
  selection?: SelectionActions
  /** Play from and correct the right-clicked verse; null or missing when its chapter's audio has no verse starts. */
  verseAudio?: VerseAudioActions | null
  copy?: CopyActions | null
  /** Starts a note on the right-clicked verse; null when no verse was. */
  onAddNote?: (() => void) | null
  /** Adds the right-clicked verse, or its selected passage, to the memory verses; null when no verse was. */
  onAddMemory?: (() => void) | null
  /** Opens the right-clicked verse's event in the harmony of the Gospels; null when it has none. */
  onHarmony?: (() => void) | null
  /** The dictionary article on the right-clicked word; null when it has none. */
  lookUp?: { heading: string; onLookUp(): void } | null
}

/** The right-click menu of the reading pane, and of the verses in the teacher view. */
export function PreviewMenu({
  x,
  y,
  onClose,
  selection,
  verseAudio,
  copy,
  onAddNote,
  onAddMemory,
  onHarmony,
  lookUp,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [onClose])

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

  const item = (label: string, action: () => void, o: { autoFocus?: boolean; enabled?: boolean } = {}) => (
    <button
      type="button"
      role="menuitem"
      autoFocus={o.autoFocus ?? false}
      disabled={!(o.enabled ?? selection?.canSave)}
      // The dragged words stay selected, so Copy can copy them.
      onMouseDown={e => e.preventDefault()}
      onClick={() => {
        onClose()
        action()
      }}
    >
      {label}
    </button>
  )
  const v = verseAudio

  return (
    <div className="context-menu" ref={menuRef} style={{ left: x, top: y }} role="menu">
      {copy && (
        <>
          {item('Copy', copy.onCopy, { autoFocus: copy.hasText, enabled: copy.hasText })}
          {item(copy.versesLabel, copy.onCopyVerses, { autoFocus: !copy.hasText, enabled: true })}
          <div className="context-menu__sep" role="separator" />
        </>
      )}
      {v && (
        <>
          {item(`Play from verse ${v.verse}`, v.onPlay, { autoFocus: !copy, enabled: true })}
          {!v.playOnly && (
            <>
              {v.canMark && item(`Verse ${v.verse} starts here`, v.onMark, { enabled: true })}
              {item('Start ½ second earlier', v.onEarlier, { enabled: true })}
              {item('Start ½ second later', v.onLater, { enabled: true })}
              {v.fixed && item('Use the automatic time', v.onAutomatic, { enabled: true })}
            </>
          )}
          <div className="context-menu__sep" role="separator" />
        </>
      )}
      {lookUp && item(`Look up “${lookUp.heading}”`, lookUp.onLookUp, { enabled: true })}
      {lookUp && !onAddNote && <div className="context-menu__sep" role="separator" />}
      {onAddNote && (
        <>
          {item('Add note…', onAddNote, { enabled: true })}
          {onAddMemory && item('Add to memory verses', onAddMemory, { enabled: true })}
          {onHarmony && item('Show in harmony', onHarmony, { enabled: true })}
          <div className="context-menu__sep" role="separator" />
        </>
      )}
      {selection && (
        <>
          {item('Save verse list…', selection.onSaveList, { autoFocus: !v && !copy })}
          {item('Save verse text…', selection.onSaveText)}
          {item('Print…', selection.onPrint)}
          <div className="context-menu__sep" role="separator" />
          {item('Add to Recent', selection.onAddRecent)}
          {item('Add to lesson', selection.onAddToLesson)}
          {item('Clear', selection.onClear)}
        </>
      )}
    </div>
  )
}
