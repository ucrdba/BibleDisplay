import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { DICTIONARIES, dictionaryKey, type ArticleRun } from '../../../shared/dictionary'
import type { DictionaryView } from './useDictionary'
import { VerseLink } from './VerseLink'
import './dictionary.css'

interface Props {
  dictionary: DictionaryView
  /** Opens verses, given as the verse box takes them. */
  onOpen(refs: string): void
}

const info = (work: string) => DICTIONARIES.find(d => d.id === work)!

/** The box to type a name in, with the headings that match. */
function NameBox({ dictionary }: { dictionary: DictionaryView }) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const matches = dictionary.suggest(typed)
  const set = (text: string) => {
    setTyped(text)
    setActive(0)
  }
  const open = (key: string) => {
    set('')
    dictionary.openKey(key)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step === undefined && e.key !== 'Enter' && e.key !== 'Escape') return
    if (e.ctrlKey) return
    e.preventDefault()
    e.stopPropagation()
    if (step !== undefined) setActive(a => Math.min(matches.length - 1, Math.max(0, typed && matches.length ? a + step : 0)))
    else if (e.key === 'Escape') set('')
    else if (matches[active]) open(matches[active].key)
  }
  return (
    <div className="dictionary__find">
      <input
        type="text"
        role="combobox"
        aria-label="Look up a name or word"
        aria-expanded={matches.length > 0}
        aria-controls="dictionary-matches"
        placeholder="Look up a name or word"
        value={typed}
        onChange={e => set(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {typed.trim() !== '' &&
        (matches.length > 0 ? (
          <ul id="dictionary-matches" className="dictionary__matches" role="listbox" aria-label="Matching articles">
            {matches.map((m, i) => (
              <li key={m.key} role="option" aria-selected={i === active} onMouseDown={e => e.preventDefault()} onClick={() => open(m.key)}>
                {m.heading}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No article with that name.</p>
        ))}
    </div>
  )
}

/** The study window's Bible dictionary. Articles are text, never HTML. */
export function DictionaryPanel({ dictionary, onOpen }: Props) {
  const { status, head, also, asked, article } = dictionary
  if (status === 'missing') return <p className="muted">The dictionary isn&apos;t available in this copy.</p>

  const run = (r: ArticleRun, i: number): ReactNode => {
    if (typeof r === 'string') return r
    if ('i' in r) return <em key={i}>{r.i}</em>
    return (
      <VerseLink key={i} className="dictionary__link" onOpen={() => ('refs' in r ? onOpen(r.refs) : dictionary.follow(r.see))}>
        {r.text}
      </VerseLink>
    )
  }

  let body: ReactNode
  if (status === 'error') {
    body = (
      <p className="dictionary__error" role="alert">
        Couldn&apos;t load the article.{' '}
        <button type="button" className="link-btn" onClick={dictionary.retry}>
          Retry
        </button>
      </p>
    )
  } else if (status === 'empty') body = <p className="muted">Click a word in the text, or type a name.</p>
  else if (!head || !article) body = <p className="muted">Loading…</p>
  else {
    body = (
      <>
        {article.meaning && <p className="dictionary__p">Meaning (Hitchcock): {article.meaning}</p>}
        {also.length > 0 && (
          <div className="dictionary__p">
            Also:{' '}
            {also.map((h, i) => (
              <span key={h.heading}>
                {i > 0 && ', '}
                <VerseLink className="dictionary__link" onOpen={() => dictionary.follow(dictionaryKey(h.heading))}>
                  {h.heading}
                </VerseLink>
              </span>
            ))}
          </div>
        )}
        {article.blocks.map((b, i) => (
          <div key={i} className={b.n === undefined ? 'dictionary__p' : 'dictionary__p dictionary__item'}>
            {b.n !== undefined && `${b.n}. `}
            {b.runs.map(run)}
          </div>
        ))}
      </>
    )
  }

  return (
    <div className="dictionary" data-copy-all>
      <NameBox dictionary={dictionary} />
      <div className="dictionary__bar">
        <div className="btn-group" role="group" aria-label="Dictionary to show">
          {DICTIONARIES.map(d => (
            <button
              key={d.id}
              type="button"
              className={asked === d.id ? 'btn btn--primary' : 'btn'}
              aria-pressed={asked === d.id}
              title={d.name}
              onClick={() => dictionary.choose(d.id)}
            >
              {d.short}
            </button>
          ))}
        </div>
        {dictionary.canGoBack && (
          <button type="button" className="btn" onClick={dictionary.back}>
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
      <div className="dictionary__article" key={head ? `${head.work}/${head.heading}` : ''}>
        {body}
      </div>
      {head && <p className="dictionary__credit muted">{info(head.work).name} · public domain</p>}
    </div>
  )
}
