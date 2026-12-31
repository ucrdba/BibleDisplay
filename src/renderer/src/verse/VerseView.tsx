import type { CSSProperties, ReactNode } from 'react'
import { verseWords } from '../../../shared/handout'
import { wordId } from '../../../shared/memory'
import { buildSegments, type Segment } from '../../../shared/segments'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayGroup, VerseData } from '../../../shared/types'
import './verse.css'

interface Props {
  groups: DisplayGroup[]
  styles: Styles
  blank: boolean
  /** The verse the audio is reading ("43.3.16"): the others are dimmed, if it is among them. */
  reading?: string | null
  /** Practicing by heart: the words drawn as blanks ("43.3.16/5"). */
  hidden?: string[]
}

function segmentStyle(seg: Segment, styles: Styles): CSSProperties | undefined {
  if (seg.kind === 'highlight') return { color: seg.color }
  if (seg.kind === 'jesus') return { color: styles.jesusColor }
  return undefined
}

/** While practicing by heart an underline would look like a blank, so it is left out. */
const segmentClass = (seg: Segment, practicing: boolean) =>
  [seg.bold && 'word-bold', seg.underline && !practicing && 'word-underline'].filter(Boolean).join(' ') || undefined

const keyOf = (v: VerseData) => `${v.bookId}.${v.chapter}.${v.verse}`

/** The segment's text with every word on its own, so the line is as wide whether a word is hidden or not. */
function PracticeWords({ v, seg, hidden, color }: { v: VerseData; seg: Segment; hidden: ReadonlySet<string>; color: string }) {
  const parts: ReactNode[] = []
  let at = seg.start
  for (const w of verseWords(v.text)) {
    const start = Math.max(w.start, seg.start)
    const end = Math.min(w.end, seg.end)
    if (start >= end) continue
    const blank = hidden.has(wordId(keyOf(v), w.at))
    parts.push(v.text.slice(at, start))
    parts.push(
      <span key={w.at} className={blank ? 'verse-blank' : undefined} style={blank ? { textDecorationColor: color } : undefined}>
        {v.text.slice(start, end)}
      </span>,
    )
    at = end
  }
  parts.push(v.text.slice(at, seg.end))
  return parts
}

interface VerseProps {
  v: VerseData
  styles: Styles
  showChapter: boolean
  read: boolean
  hidden: ReadonlySet<string> | null
  /** From another translation, whose own number is shown if it has one. Words are not marked in it. */
  other?: { number?: string }
}

export function Verse({ v, styles, showChapter, read, hidden, other }: VerseProps) {
  return (
    <span className={read ? 'verse is-reading' : 'verse'}>
      {styles.verseNumbers.show && (
        <sup className="verse-num" style={{ color: styles.verseNumbers.color }}>
          {other?.number ?? (showChapter ? `${v.chapter}:${v.verse}` : v.verse)}
        </sup>
      )}
      <span className="verse-text" data-verse-key={other ? undefined : keyOf(v)}>
        {buildSegments(v.text, v.redLetter, v.highlights, v.marks).map(seg => (
          <span key={seg.start} data-offset={seg.start} className={segmentClass(seg, hidden !== null)} style={segmentStyle(seg, styles)}>
            {hidden ? <PracticeWords v={v} seg={seg} hidden={hidden} color={styles.verse.color} /> : seg.text}
          </span>
        ))}
      </span>{' '}
    </span>
  )
}

export function VerseView({ groups, styles, blank, reading = null, hidden }: Props) {
  const blanks = hidden ? new Set(hidden) : null
  const marking = reading !== null && groups.some(g => g.verses.some(v => keyOf(v) === reading))
  const scale = styles.scale
  const headingStyle: CSSProperties = {
    fontFamily: fontStack(styles.heading.font),
    fontSize: styles.heading.size * scale,
    color: styles.heading.color,
    fontWeight: styles.heading.bold ? 700 : 400,
    background: styles.background,
  }
  const bodyStyle: CSSProperties = {
    fontFamily: fontStack(styles.verse.font),
    fontSize: styles.verse.size * scale,
    color: styles.verse.color,
  }
  return (
    <div className={marking ? 'verse-view verse-view--reading' : 'verse-view'} style={{ background: styles.background }}>
      {!blank &&
        groups.map((g, gi) => (
          <section className="verse-group" key={`${gi}-${g.label}`}>
            <h2 className="verse-heading" style={headingStyle}>
              {g.label}
            </h2>
            <div className={`verse-body verse-body--${styles.layout}`} style={bodyStyle}>
              {g.verses.map((v, i) => (
                <Verse
                  key={`${v.chapter}:${v.verse}`}
                  v={v}
                  styles={styles}
                  read={keyOf(v) === reading}
                  hidden={blanks}
                  showChapter={i > 0 && v.chapter !== g.verses[i - 1].chapter}
                />
              ))}
            </div>
          </section>
        ))}
    </div>
  )
}
