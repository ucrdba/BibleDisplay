import { useState, type ReactNode } from 'react'
import { plural, spanLabel } from '../../../shared/parser'
import type { VerseRef } from '../../../shared/pickerSelection'
import { FOLD_OVER, groupPoints, TOPIC_BOOKS, VERSE_TOPICS_SHOWN, type TopicPoint, type TopicWork } from '../../../shared/topics'
import type { BibleIndex } from '../../../shared/types'
import { NameBox } from './NameBox'
import { TopicPointRow } from './TopicPoint'
import type { TopicsView, VerseTopicsView } from './useTopics'
import { VerseLink } from './VerseLink'
import './dictionary.css'
import './topics.css'

const info = (work: TopicWork) => TOPIC_BOOKS.find(b => b.id === work)!
const verseLabel = (v: VerseRef) => spanLabel({ bookId: v.bookId, startChapter: v.chapter, startVerse: v.verse, endChapter: v.chapter, endVerse: v.verse })

interface PointProps {
  index: BibleIndex | null
  showAdd: boolean
  /** Opens verses, given as the verse box takes them. */
  onOpen(refs: string): void
  onAdd(refs: string[]): void
}

interface Props extends PointProps {
  topics: TopicsView
  /** The verse whose subjects are listed, or null before one is chosen. */
  verse: VerseRef | null
  verseTopics: VerseTopicsView
  listOpen: boolean
  onListOpen(open: boolean): void
}

/** The subjects that cite a verse. Render with a key per verse so "Show all" starts fresh. */
function VerseSubjects({ label, view, open, onOpen, onPick }: { label: string; view: VerseTopicsView; open: boolean; onOpen(open: boolean): void; onPick: TopicsView['openCited'] }) {
  const [all, setAll] = useState(false)
  let body: ReactNode
  if (view.status === 'error') {
    body = (
      <p className="topics__error" role="alert">
        Couldn&apos;t load the subjects.{' '}
        <button type="button" className="link-btn" onClick={view.retry}>
          Retry
        </button>
      </p>
    )
  } else if (view.status !== 'ready') body = <p className="muted">Loading…</p>
  else if (view.topics.length === 0) body = <p className="muted">No subject cites {label}.</p>
  else {
    body = (
      <>
        <ul className="topics__cited">
          {(all ? view.topics : view.topics.slice(0, VERSE_TOPICS_SHOWN)).map(t => (
            <li key={`${t.work}/${t.heading}`}>
              <VerseLink className="dictionary__link" onOpen={() => onPick(t)}>
                {t.heading}
              </VerseLink>{' '}
              <span className="muted">{info(t.work).short}</span>
            </li>
          ))}
        </ul>
        {view.topics.length > VERSE_TOPICS_SHOWN && (
          <button type="button" className="link-btn" onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer' : `Show all (${view.topics.length})`}
          </button>
        )}
      </>
    )
  }
  return (
    <div className="topics__for">
      <button type="button" className="topics__for-head" aria-expanded={open} onClick={() => onOpen(!open)}>
        {open ? '▾' : '▸'} Subjects for {label}
      </button>
      {open && body}
    </div>
  )
}

/** A subject's points. A long one starts with its headings folded, apart from the one that holds the marked point. */
function Subject({ points, mark, onFollow, ...row }: PointProps & { points: TopicPoint[]; mark: number | null; onFollow(key: string): void }) {
  const groups = groupPoints(points)
  const folds = points.length > FOLD_OVER
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(groups.filter(g => mark !== null && g.under.includes(mark)).map(g => g.at)))
  const line = (at: number, children?: ReactNode) => (
    <TopicPointRow key={at} point={points[at]} marked={at === mark} onFollow={onFollow} {...row}>
      {children}
    </TopicPointRow>
  )
  const toggle = (at: number) =>
    setOpen(o => {
      const next = new Set(o)
      if (!next.delete(at)) next.add(at)
      return next
    })
  return groups.map(g => {
    if (g.under.length === 0) return line(g.at)
    const shown = !folds || open.has(g.at)
    const fold = folds && (
      <button type="button" className="link-btn topics__fold" aria-expanded={shown} onClick={() => toggle(g.at)}>
        {shown ? `Hide ${plural(g.under.length, 'point')}` : `Show ${plural(g.under.length, 'point')}`}
      </button>
    )
    return (
      <div key={g.at} className="topics__group">
        {line(g.at, fold)}
        {shown && g.under.map(at => line(at))}
      </div>
    )
  })
}

/** The study window's subject index. Its words are text, never HTML. */
export function TopicsPanel({ topics, verse, verseTopics, listOpen, onListOpen, ...row }: Props) {
  const { status, head, asked, points } = topics
  if (status === 'missing') return <p className="muted">Topics aren&apos;t available in this copy.</p>
  const label = verse ? verseLabel(verse) : ''

  let body: ReactNode
  if (status === 'error') {
    body = (
      <p className="topics__error" role="alert">
        Couldn&apos;t load the subject.{' '}
        <button type="button" className="link-btn" onClick={topics.retry}>
          Retry
        </button>
      </p>
    )
  } else if (status === 'empty') body = <p className="muted">Type a subject, or click a verse to see its subjects.</p>
  else if (!head || !points) body = <p className="muted">Loading…</p>
  else body = <Subject key={topics.visit} points={points} mark={topics.mark} onFollow={topics.follow} {...row} />

  return (
    <div className={`dictionary topics${head ? ' topics--open' : ''}`} data-copy-all>
      <NameBox id="topic-matches" label="Look up a subject" matching="Matching subjects" none="No subject with that name." suggest={topics.suggest} onOpen={topics.openKey} />
      {verse && <VerseSubjects key={label} label={label} view={verseTopics} open={listOpen} onOpen={onListOpen} onPick={topics.openCited} />}
      <div className="dictionary__bar">
        <div className="btn-group" role="group" aria-label="Book to show">
          {TOPIC_BOOKS.map(b => (
            <button key={b.id} type="button" className={asked === b.id ? 'btn btn--primary' : 'btn'} aria-pressed={asked === b.id} title={b.name} onClick={() => topics.choose(b.id)}>
              {b.short}
            </button>
          ))}
        </div>
        {topics.canGoBack && (
          <button type="button" className="btn" onClick={topics.back}>
            ‹ Back
          </button>
        )}
      </div>
      {head && <h4 className="dictionary__title">{head.heading}</h4>}
      {head && head.work !== asked && (
        <p className="dictionary__other muted">
          Not in {info(asked).short}; this is from {info(head.work).short}.
        </p>
      )}
      <div className="dictionary__article" key={topics.visit}>
        {body}
      </div>
      {head && <p className="dictionary__credit muted">{info(head.work).name} · public domain</p>}
    </div>
  )
}
