import type { ReactNode } from 'react'
import { DICTIONARIES, dictionaryKey, type ArticleRun } from '../../../shared/dictionary'
import { NameBox } from './NameBox'
import type { DictionaryView } from './useDictionary'
import { VerseLink } from './VerseLink'
import './dictionary.css'

interface Props {
  dictionary: DictionaryView
  /** Opens verses, given as the verse box takes them. */
  onOpen(refs: string): void
}

const info = (work: string) => DICTIONARIES.find(d => d.id === work)!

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
      <NameBox id="dictionary-matches" label="Look up a name or word" matching="Matching articles" none="No article with that name." suggest={dictionary.suggest} onOpen={dictionary.openKey} />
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
