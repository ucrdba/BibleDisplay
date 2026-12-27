import type { CSSProperties } from 'react'
import { columnGroups } from '../../../shared/harmony'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayColumns, DisplayGroup } from '../../../shared/types'
import { Verse } from './VerseView'
import './verse.css'

interface Props {
  /** The verses of all the accounts, one after another. */
  groups: DisplayGroup[]
  columns: DisplayColumns
  styles: Styles
}

/** The text gets smaller as accounts are added, down to a size that can still be read from the back. */
const TEXT_SCALE = [1, 1, 0.85, 0.72, 0.62]
export const columnScale = (count: number) => TEXT_SCALE[Math.min(count, TEXT_SCALE.length - 1)]

/** An event as the Gospels tell it, side by side: on the display and in its preview. */
export function ColumnsView({ groups, columns, styles }: Props) {
  const accounts = columnGroups(groups, columns)
  const k = styles.scale * columnScale(accounts.length)
  const heading: CSSProperties = {
    fontFamily: fontStack(styles.heading.font),
    color: styles.heading.color,
    fontWeight: styles.heading.bold ? 700 : 400,
  }
  const grid = { gridTemplateColumns: `repeat(${accounts.length}, minmax(0, 1fr))` }
  return (
    <div className="columns-view" style={{ background: styles.background }}>
      <div className="columns-view__top" style={{ ...heading, background: styles.background }}>
        <h2 className="columns-view__title" style={{ fontSize: styles.heading.size * k }}>
          {columns.title}
        </h2>
        <div className="columns-view__grid" style={{ ...grid, fontSize: styles.heading.size * k * 0.75 }}>
          {accounts.map(a => (
            <h3 className="columns-view__label" key={a.label}>
              {a.label}
            </h3>
          ))}
        </div>
      </div>
      <div
        className="columns-view__grid"
        style={{ ...grid, fontFamily: fontStack(styles.verse.font), fontSize: styles.verse.size * k, color: styles.verse.color }}
      >
        {accounts.map(a => (
          <div className={`verse-body verse-body--${styles.layout}`} key={a.label}>
            {a.groups.map((g, gi) => (
              <div className="columns-view__passage" key={gi}>
                {g.verses.map((v, i) => (
                  <Verse
                    key={`${v.chapter}:${v.verse}`}
                    v={v}
                    styles={styles}
                    read={false}
                    hidden={null}
                    showChapter={i > 0 && v.chapter !== g.verses[i - 1].chapter}
                  />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
