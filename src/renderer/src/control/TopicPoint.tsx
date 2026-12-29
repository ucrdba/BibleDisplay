import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ADD_ASKS_OVER, ADD_MOST, firstVerses, REFS_AT_ONCE, refsOf, type TopicPoint } from '../../../shared/topics'
import type { BibleIndex } from '../../../shared/types'
import { VerseLink } from './VerseLink'

interface RefVerses {
  label: string
  verses: { key: string; number: string; text: string }[]
  /** Where the passage ends, when only its first verses are here. */
  until: string | null
}

/** The verses of a point's references, asked for as they are needed. */
function useRefVerses(refs: string[], index: BibleIndex | null) {
  const [got, setGot] = useState<Record<number, RefVerses>>({})
  const [failed, setFailed] = useState(false)
  const asked = useRef(0)
  const load = (count: number) => {
    const from = asked.current
    const to = Math.min(refs.length, count)
    if (!index || to <= from) return
    asked.current = to
    setFailed(false)
    const wanted = refs.slice(from, to).flatMap((r, i) => {
      const first = firstVerses(r, index)
      return first ? [{ at: from + i, ...first }] : []
    })
    window.bible.control.loadGroups(wanted.map(w => w.group)).then(
      groups =>
        setGot(g => ({
          ...g,
          ...Object.fromEntries(
            wanted.map((w, i) => [
              w.at,
              {
                label: w.group.label,
                until: w.until,
                verses: groups[i].verses.map(v => ({
                  key: `${v.chapter}.${v.verse}`,
                  number: v.chapter === w.group.startChapter ? `${v.verse}` : `${v.chapter}:${v.verse}`,
                  text: v.text,
                })),
              },
            ]),
          ),
        })),
      () => {
        asked.current = from
        setFailed(true)
      },
    )
  }
  return { got, failed, load }
}

interface Props {
  point: TopicPoint
  index: BibleIndex | null
  /** Opened from a verse this point cites. */
  marked: boolean
  /** False when a click on a reference already adds it, so + is not needed on each. */
  showAdd: boolean
  onOpen(refs: string): void
  onAdd(refs: string[]): void
  onFollow(key: string): void
  /** For a heading that folds. */
  children?: ReactNode
}

/** One line of a subject: its words and references, and its verses when it is opened. */
export function TopicPointRow({ point, index, marked, showAdd, onOpen, onAdd, onFollow, children }: Props) {
  const refs = refsOf(point)
  const { got, failed, load } = useRefVerses(refs, index)
  const [shown, setShown] = useState(0)
  const [asking, setAsking] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (marked) row.current?.scrollIntoView({ block: 'nearest' })
  }, [marked])

  const show = (count: number) => {
    setShown(count)
    load(count)
  }
  const add = () => {
    setAsking(false)
    onAdd(refs)
  }
  let at = -1
  const words = point.runs.map((r, i) => {
    if (typeof r === 'string') return r
    if ('see' in r) {
      return (
        <VerseLink key={i} className="dictionary__link" onOpen={() => onFollow(r.see)}>
          {r.text}
        </VerseLink>
      )
    }
    const n = ++at
    return (
      <span key={i} onMouseEnter={() => load(Math.ceil((n + 1) / REFS_AT_ONCE) * REFS_AT_ONCE)}>
        <VerseLink className="dictionary__link" title={got[n]?.verses.map(v => v.text).join(' ')} onOpen={() => onOpen(r.refs)}>
          {r.text}
        </VerseLink>
      </span>
    )
  })

  return (
    <div ref={row} className={`topics__point${point.under ? ' topics__point--under' : ''}${marked ? ' is-marked' : ''}`}>
      <div className="topics__line">
        {refs.length > 0 ? (
          <button type="button" className="icon-btn" aria-expanded={shown > 0} aria-label="Verses written out" title={shown > 0 ? 'Hide the verses' : 'Show the verses'} onClick={() => (shown > 0 ? setShown(0) : show(REFS_AT_ONCE))}>
            {shown > 0 ? '▾' : '▸'}
          </button>
        ) : (
          <span className="topics__gap" />
        )}
        <div className="topics__words">{words}</div>
        {refs.length > 0 && refs.length <= ADD_MOST && !asking && (
          <button type="button" className="icon-btn" aria-label="Add all these verses to the selection" title="Add all these verses to the selection" onClick={() => (refs.length > ADD_ASKS_OVER ? setAsking(true) : add())}>
            +
          </button>
        )}
      </div>
      {asking && (
        <p className="topics__ask">
          Add {refs.length} passages?{' '}
          <button type="button" className="link-btn" onClick={add}>
            Add
          </button>{' '}
          ·{' '}
          <button type="button" className="link-btn" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </p>
      )}
      {children}
      {shown > 0 && (
        <div className="topics__verses">
          {refs.slice(0, shown).map((r, i) => {
            const v = got[i]
            if (!v) return failed ? null : <p key={i} className="muted">Loading…</p>
            return (
              <div key={i} className="topics__passage">
                <div>
                  <strong>{v.label}</strong>{' '}
                  {v.verses.map(x => (
                    <span key={x.key}>
                      {v.verses.length > 1 && <sup>{x.number}</sup>}
                      {x.text}{' '}
                    </span>
                  ))}
                  {v.until && <span className="muted">… to {v.until}</span>}
                </div>
                {showAdd && (
                  <button type="button" className="icon-btn" aria-label={`Add ${v.label} to the selection`} title="Add to the selection" onClick={() => onAdd([r])}>
                    +
                  </button>
                )}
              </div>
            )
          })}
          {failed && (
            <p className="topics__error" role="alert">
              Couldn&apos;t load the verses.{' '}
              <button type="button" className="link-btn" onClick={() => load(shown)}>
                Retry
              </button>
            </p>
          )}
          {refs.length > shown && (
            <button type="button" className="link-btn" onClick={() => show(shown + REFS_AT_ONCE)}>
              Show more ({refs.length - shown})
            </button>
          )}
        </div>
      )}
    </div>
  )
}
