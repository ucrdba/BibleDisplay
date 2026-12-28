import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { spanLabel } from '../../../shared/parser'
import { markedPieces, type SearchHit, type SearchScope } from '../../../shared/search'
import type { VerseSpan } from '../../../shared/types'
import { inForm, inScope, studyScopes, translations } from '../../../shared/wordStudy'
import { zoomOf } from './ctrlWheel'
import { VerseLink } from './VerseLink'

/** Verses listed at first, and added by each Show more. */
const STEP = 200
/** Translations listed before "more". */
const FORMS = 12

interface Props {
  /** The Strong's number, e.g. G26. */
  id: string
  /** False when a click on a verse already adds it, so + is not needed. */
  showAdd: boolean
  onOpen(target: VerseSpan): void
  onAdd(target: VerseSpan): void
}

const spanOf = (h: SearchHit): VerseSpan => ({ bookId: h.bookId, startChapter: h.chapter, startVerse: h.verse, endChapter: h.chapter, endVerse: h.verse })
const verses = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'verse' : 'verses'}`

/** The part of the section that scrolls, or null when all of it fits. */
function paneOf(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const overflow = el.ownerDocument.defaultView?.getComputedStyle(p).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return null
}

/** Around a Strong's entry: the link above it, where a short section shows it too, and below it every verse that uses the
 * word. Stays open from one word to the next. */
export function WordStudy({ children, ...props }: Props & { children: ReactNode }) {
  const { id } = props
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState<{ id: string; n: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  /** Opened by a click: bring the list into view once it is there, as the section is often too short to show it. */
  const reveal = useRef(false)
  const listed = () => {
    const pane = reveal.current && box.current && paneOf(box.current)
    reveal.current = false
    if (pane) pane.scrollTop += (box.current!.getBoundingClientRect().top - pane.getBoundingClientRect().top) / zoomOf(pane)
  }
  // Another word: back to the top, where its entry is.
  const lastId = useRef(id)
  useEffect(() => {
    if (lastId.current === id) return
    lastId.current = id
    const pane = box.current && paneOf(box.current)
    if (pane) pane.scrollTop = 0
  })
  useEffect(() => {
    let live = true
    window.bible.control.getWordCount(id).then(
      n => live && setCount({ id, n }),
      () => live && setCount(null),
    )
    return () => {
      live = false
    }
  }, [id])

  if (!count?.n) {
    return (
      <>
        {count && <p className="word-study__toggle muted">Not used in the KJV text.</p>}
        {children}
      </>
    )
  }
  return (
    <>
      <button type="button" className="link-btn word-study__toggle" aria-expanded={open} onClick={() => {
          reveal.current = !open
          setOpen(!open)
        }}>
        Used in {verses(count.n)} <span aria-hidden="true">{open ? '\u25be' : '\u25b8'}</span>
      </button>
      {children}
      <div className="word-study" ref={box}>
        {open && <StudyList key={id} {...props} onListed={listed} onHide={() => setOpen(false)} />}
      </div>
    </>
  )
}

function StudyList({ id, showAdd, onOpen, onAdd, onListed, onHide }: Props & { onListed(): void; onHide(): void }) {
  const [hits, setHits] = useState<SearchHit[] | 'loading' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [scope, setScope] = useState<SearchScope>('bible')
  const [picked, setPicked] = useState<string | null>(null)
  const [allForms, setAllForms] = useState(false)
  const [limit, setLimit] = useState(STEP)
  useEffect(() => {
    let live = true
    setHits('loading')
    window.bible.control.getWordStudy(id).then(
      h => live && setHits(h),
      () => live && setHits('error'),
    )
    return () => {
      live = false
    }
  }, [id, attempt])

  const all = typeof hits === 'string' ? null : hits
  useEffect(() => {
    if (all) onListed()
  }, [all])
  const scopes = useMemo(() => studyScopes(all ?? []), [all])
  const here = useMemo(() => inScope(all ?? [], scope), [all, scope])
  const forms = useMemo(() => translations(here), [here])
  // A translation that is not used in the part of the Bible chosen no longer counts.
  const form = forms.some(f => f.key === picked) ? picked : null
  const listed = useMemo(() => inForm(here, form), [here, form])

  if (hits === 'loading') return <p className="muted">Loading…</p>
  if (hits === 'error') {
    return (
      <p>
        Couldn't load the verses.{' '}
        <button type="button" className="link-btn" onClick={() => setAttempt(n => n + 1)}>
          Retry
        </button>
      </p>
    )
  }
  const shownForms = allForms ? forms : forms.filter((f, i) => i < FORMS || f.key === form)
  return (
    <>
      <div className="word-study__forms">
        <span className="strongs-entry__label">Translated</span>{' '}
        {shownForms.map((f, i) => (
          <span key={f.key}>
            {i > 0 && ' \u00b7 '}
            <span
              role="button"
              tabIndex={0}
              className={f.key === form ? 'word-study__form is-on' : 'word-study__form'}
              aria-pressed={f.key === form}
              title={f.key === form ? 'Show every translation' : 'Show only these'}
              onClick={() => {
                setPicked(f.key === form ? null : f.key)
                setLimit(STEP)
              }}
              onKeyDown={e => {
                if (e.ctrlKey || (e.key !== 'Enter' && e.key !== ' ')) return
                e.preventDefault()
                setPicked(f.key === form ? null : f.key)
                setLimit(STEP)
              }}
            >
              {f.label} {f.count.toLocaleString('en-US')}
            </span>
          </span>
        ))}
        {forms.length > FORMS && (
          <button type="button" className="link-btn word-study__more" onClick={() => setAllForms(a => !a)}>
            {allForms ? 'fewer' : `${forms.length - shownForms.length} more\u2026`}
          </button>
        )}
      </div>
      <div className="word-study__bar">
        <select
          aria-label="Show verses in"
          value={scope}
          onChange={e => {
            setScope(e.target.value as SearchScope)
            setLimit(STEP)
          }}
        >
          {scopes.map(o => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="muted">
          {listed.length > limit ? `First ${limit} of ${verses(listed.length)}` : verses(listed.length)}
        </span>
        <button type="button" className="link-btn word-study__hide" onClick={onHide}>
          Hide
        </button>
      </div>
      <ul className="word-study__list">
        {listed.slice(0, limit).map(h => {
          const label = spanLabel(spanOf(h))
          return (
            <li key={label} className="word-study__item">
              <VerseLink className="word-study__open" onOpen={() => onOpen(spanOf(h))}>
                <span className="word-study__ref">{label}</span>{' '}
                {markedPieces(h.text, h.marks, Infinity).map((p, i) => (p.bold ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
              </VerseLink>
              {showAdd && (
                <button type="button" className="icon-btn word-study__add" aria-label={`Add ${label} to the selection`} title="Add to the selection" onClick={() => onAdd(spanOf(h))}>
                  +
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {listed.length > limit && (
        <button type="button" className="link-btn word-study__more" onClick={() => setLimit(n => n + STEP)}>
          Show more
        </button>
      )}
    </>
  )
}
