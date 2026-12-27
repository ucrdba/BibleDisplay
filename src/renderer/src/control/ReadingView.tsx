import { isSelected, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import type { ReadingText, Theme } from '../../../shared/studyPrefs'
import { fontStack } from '../../../shared/styles'
import type { DisplayGroup, VerseData } from '../../../shared/types'
import { ReadingVerse } from './ReadingVerse'
import './reading.css'

export interface ReadingViewProps {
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

/** A verse's number, with its chapter where a passage goes into another one. */
export const numberOf = (verses: VerseData[], i: number) =>
  i > 0 && verses[i].chapter !== verses[i - 1].chapter ? `${verses[i].chapter}:${verses[i].verse}` : `${verses[i].verse}`

/** Bible text in the study window. Uses the same data attributes as VerseView, so word lookup works on it. */
export function ReadingView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote }: ReadingViewProps) {
  return (
    <div className="reading" style={{ fontFamily: fontStack(text.font), fontSize: text.size }}>
      {groups.map((g, gi) => (
        <section className="reading__group" key={`${gi}-${g.label}`}>
          {headings && <h3 className="reading__heading">{g.label}</h3>}
          <div className={`reading__body reading__body--${text.layout}`}>
            {g.verses.map((v, i) => {
              const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
              return (
                <ReadingVerse
                  key={`${v.chapter}:${v.verse}`}
                  v={v}
                  number={text.numbers ? numberOf(g.verses, i) : null}
                  theme={theme}
                  selected={isSelected(marked, v)}
                  playing={verseKey === playing}
                  notes={notes?.get(verseKey)}
                  onNote={onNote}
                  onVerseNumber={onVerseNumber}
                />
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
