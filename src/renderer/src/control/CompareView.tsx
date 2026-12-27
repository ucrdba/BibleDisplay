import type { LoadedTranslation } from '../../../shared/compare'
import { isSelected } from '../../../shared/pickerSelection'
import { fontStack } from '../../../shared/styles'
import { numberOf, type ReadingViewProps } from './ReadingView'
import { ReadingVerse } from './ReadingVerse'
import './compare.css'

interface Props extends ReadingViewProps {
  translations: LoadedTranslation[]
}

/** Bible text in the study window with other translations beside it, each verse level with its partners.
 * The page holds one column after another, so words dragged over in a column stay in it. */
export function CompareView({ groups, text, theme, marked, headings, playing = null, onVerseNumber, notes, onNote, translations }: Props) {
  const count = translations.length + 1
  const grid = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }
  return (
    <div className="reading compare" style={{ fontFamily: fontStack(text.font), fontSize: text.size, ['--compare-columns' as string]: count }}>
      <div className="compare__names" style={grid}>
        {['KJV', ...translations.map(t => t.short)].map((name, i) => (
          <h3 key={i}>{name}</h3>
        ))}
      </div>
      {groups.map((g, gi) => (
        <section className="reading__group" key={`${gi}-${g.label}`}>
          {headings && <h3 className="reading__heading">{g.label}</h3>}
          <div className="reading__body reading__body--lines compare__rows" style={grid}>
            <div className="compare__column" role="group" aria-label="KJV">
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
                    style={{ gridColumn: 1, gridRow: i + 1 }}
                  />
                )
              })}
            </div>
            {translations.map((t, c) => (
              <div className="compare__column compare__column--other" role="group" aria-label={t.short} key={t.id}>
                {t.verses === null ? (
                  <span className="compare__none" role="alert" style={{ gridColumn: c + 2, gridRow: 1 }}>
                    This translation could not be opened.
                  </span>
                ) : (
                  g.verses.map((v, i) => {
                    const verseKey = `${v.bookId}.${v.chapter}.${v.verse}`
                    const other = t.verses!.get(verseKey)
                    const style = { gridColumn: c + 2, gridRow: i + 1 }
                    return other ? (
                      <ReadingVerse
                        key={`${v.chapter}:${v.verse}`}
                        v={{ bookId: v.bookId, chapter: v.chapter, verse: v.verse, text: other.text, redLetter: other.redLetter, highlights: [] }}
                        number={text.numbers ? (other.own ?? numberOf(g.verses, i)) : null}
                        theme={theme}
                        selected={isSelected(marked, v)}
                        playing={verseKey === playing}
                        onVerseNumber={onVerseNumber}
                        other
                        style={style}
                      />
                    ) : (
                      <span className="compare__none" key={`${v.chapter}:${v.verse}`} style={style}>
                        Not in this translation
                      </span>
                    )
                  })
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
