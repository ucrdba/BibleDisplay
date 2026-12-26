import type { CSSProperties, MouseEvent } from 'react'
import { plural } from '../../../shared/parser'
import { isSelected, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import { buildMarkedSegments, type MarkedSegment } from '../../../shared/segments'
import type { ReadingText, Theme } from '../../../shared/studyPrefs'
import { fontStack } from '../../../shared/styles'
import { highlightTint } from '../../../shared/theme'
import type { DisplayGroup, VerseData } from '../../../shared/types'
import './reading.css'

interface Props {
  groups: DisplayGroup[]
  text: ReadingText
  theme: Theme
  /** Verses to mark; empty in the Selected verses view, where everything shown is selected. */
  marked: Passage[]
  headings: boolean
  /** The verse the audio is reading ("43.3.16"), or null. */
  playing?: string | null
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
  /** How many notes start at a verse, by "43.3.16"; each such verse gets a ✎. */
  notes?: ReadonlyMap<string, number>
  onNote?(verse: VerseRef): void
}

function segmentStyle(seg: MarkedSegment, theme: Theme): CSSProperties | undefined {
  if (seg.color === undefined) return undefined
  const tint = highlightTint(seg.color, theme)
  return { background: tint.background, outline: tint.outline ? '1px solid var(--muted)' : undefined }
}

const refOf = (v: VerseData): VerseRef => ({ bookId: v.bookId, chapter: v.chapter, verse: v.verse })

/** Bible text in the study window. Uses the same data attributes as VerseView, so word lookup works on it. */
export function ReadingView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote }: Props) {
  const clickNumber = (v: VerseData, e: MouseEvent) =>
    onVerseNumber(refOf(v), { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })

  return (
    <div className="reading" style={{ fontFamily: fontStack(text.font), fontSize: text.size }}>
      {groups.map((g, gi) => (
        <section className="reading__group" key={`${gi}-${g.label}`}>
          {headings && <h3 className="reading__heading">{g.label}</h3>}
          <div className={`reading__body reading__body--${text.layout}`}>
            {g.verses.map((v, i) => {
              const showChapter = i > 0 && v.chapter !== g.verses[i - 1].chapter
              const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
              return (
                <span
                  key={`${v.chapter}:${v.verse}`}
                  className={`reading__verse${isSelected(marked, refOf(v)) ? ' is-selected' : ''}${verseKey === playing ? ' is-playing' : ''}`}
                >
                  {text.numbers && (
                    <button
                      type="button"
                      className="reading__number"
                      title="Select this verse"
                      data-number={verseKey}
                      // Shift+click must not stretch the browser's own text selection.
                      onMouseDown={e => e.shiftKey && e.preventDefault()}
                      onClick={e => clickNumber(v, e)}
                    >
                      {showChapter ? `${v.chapter}:${v.verse}` : v.verse}
                    </button>
                  )}
                  {notes?.has(verseKey) && (
                    <button
                      type="button"
                      className="reading__note"
                      title={plural(notes.get(verseKey)!, 'note')}
                      aria-label={`${plural(notes.get(verseKey)!, 'note')} on verse ${v.verse}`}
                      onClick={() => onNote?.(refOf(v))}
                    />
                  )}
                  <span className="reading__text" data-verse-key={verseKey}>
                    {buildMarkedSegments(v.text, v.redLetter, v.highlights).map(seg => (
                      <span
                        key={seg.start}
                        data-offset={seg.start}
                        className={seg.jesus ? 'reading__red' : undefined}
                        style={segmentStyle(seg, theme)}
                      >
                        {seg.text}
                      </span>
                    ))}
                  </span>{' '}
                </span>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
