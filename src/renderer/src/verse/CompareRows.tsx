import type { CSSProperties } from 'react'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayGroup, OtherText } from '../../../shared/types'
import { Verse } from './VerseView'
import './verse.css'

interface Props {
  groups: DisplayGroup[]
  /** The translations beside the KJV. */
  others: OtherText[]
  styles: Styles
  reading: string | null
}

/** Two columns keep the text's size; with more it gets smaller, down to a size that can still be read from the back. */
const TEXT_SCALE = [1, 1, 1, 0.85, 0.72]
export const compareScale = (columns: number) => TEXT_SCALE[Math.min(columns, TEXT_SCALE.length - 1)]

/** Verses with other translations beside them, each level with its partners: on the display and in its previews. */
export function CompareRows({ groups, others, styles, reading }: Props) {
  const columns = others.length + 1
  const k = styles.scale * compareScale(columns)
  const marking = reading !== null && groups.some(g => g.verses.some(v => `${v.bookId}.${v.chapter}.${v.verse}` === reading))
  const heading: CSSProperties = {
    fontFamily: fontStack(styles.heading.font),
    fontSize: styles.heading.size * k,
    color: styles.heading.color,
    fontWeight: styles.heading.bold ? 700 : 400,
  }
  const grid = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
  return (
    <div className={`verse-view compare-rows${marking ? ' verse-view--reading' : ''}`} style={{ background: styles.background }}>
      {groups.map((g, gi) => (
        <section className="verse-group" key={`${gi}-${g.label}`}>
          <div className="verse-heading" style={{ background: styles.background }}>
            <h2 className="compare-rows__label" style={heading}>
              {g.label}
            </h2>
            <div className="compare-rows__grid compare-rows__names" style={grid}>
              {['KJV', ...others.map(o => o.short)].map((name, i) => (
                <h3 key={i} style={{ ...heading, fontSize: styles.heading.size * k * 0.7 }}>
                  {name}
                </h3>
              ))}
            </div>
          </div>
          <div
            className="verse-body verse-body--lines compare-rows__grid"
            style={{ ...grid, fontFamily: fontStack(styles.verse.font), fontSize: styles.verse.size * k, color: styles.verse.color }}
          >
            {g.verses.map((v, i) => {
              const key = `${v.bookId}.${v.chapter}.${v.verse}`
              const same = { styles, read: key === reading, hidden: null, showChapter: i > 0 && v.chapter !== g.verses[i - 1].chapter }
              return [
                <Verse key={key} v={v} {...same} />,
                ...others.map(o => {
                  const other = o.verses[key]
                  return other ? (
                    <Verse
                      key={`${key}-${o.id}`}
                      v={{ bookId: v.bookId, chapter: v.chapter, verse: v.verse, text: other.text, redLetter: other.redLetter, highlights: [] }}
                      {...same}
                      other={{ number: other.own }}
                    />
                  ) : (
                    <span key={`${key}-${o.id}`} className={`verse compare-rows__none${same.read ? ' is-reading' : ''}`}>
                      Not in this translation
                    </span>
                  )
                }),
              ]
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
