import type { CSSProperties } from 'react'
import { plural } from '../../../shared/parser'
import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
import { buildMarkedSegments, type MarkedSegment } from '../../../shared/segments'
import type { Theme } from '../../../shared/studyPrefs'
import { highlightInk, highlightTint } from '../../../shared/theme'
import type { VerseData } from '../../../shared/types'

interface Props {
  v: VerseData
  /** Its number as shown, or null for none. */
  number: string | null
  theme: Theme
  selected: boolean
  playing: boolean
  /** How many notes start here; with any there is a ✎. */
  notes?: number
  onNote?(verse: VerseRef): void
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
  /** From another translation: only to read and copy, so words are not looked up or highlighted in it. */
  other?: boolean
  style?: CSSProperties
}

function segmentStyle(seg: MarkedSegment, theme: Theme): CSSProperties | undefined {
  if (seg.color === undefined) return undefined
  const tint = highlightTint(seg.color, theme)
  return { color: highlightInk(seg.color, theme) ?? undefined, background: tint.background, outline: tint.outline ? '1px solid var(--muted)' : undefined }
}

const refOf = (v: VerseData): VerseRef => ({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })

/** One verse in the study window. */
export function ReadingVerse({ v, number, theme, selected, playing, notes = 0, onNote, onVerseNumber, other = false, style }: Props) {
  const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
  return (
    <span className={`reading__verse${selected ? ' is-selected' : ''}${playing ? ' is-playing' : ''}`} style={style}>
      {number !== null && (
        <button
          type="button"
          className="reading__number"
          title="Select this verse"
          data-number={other ? undefined : verseKey}
          // Shift+click must not stretch the browser's own text selection.
          onMouseDown={e => e.shiftKey && e.preventDefault()}
          onClick={e => onVerseNumber(refOf(v), { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })}
        >
          {number}
        </button>
      )}
      {notes > 0 && (
        <button
          type="button"
          className="reading__note"
          title={plural(notes, 'note')}
          aria-label={`${plural(notes, 'note')} on verse ${v.verse}`}
          onClick={() => onNote?.(refOf(v))}
        />
      )}
      <span className="reading__text" data-verse-key={other ? undefined : verseKey}>
        {buildMarkedSegments(v.text, v.redLetter, v.highlights, v.marks).map(seg => (
          <span
            key={seg.start}
            data-offset={seg.start}
            className={[seg.jesus && 'reading__red', seg.bold && 'word-bold', seg.underline && 'word-underline'].filter(Boolean).join(' ') || undefined}
            style={segmentStyle(seg, theme)}
          >
            {seg.text}
          </span>
        ))}
      </span>{' '}
    </span>
  )
}
