import { useState } from 'react'
import {
  fillLink,
  isWebAddress,
  linkProblem,
  MAX_LINK_NAME,
  MAX_LINKS,
  newLinkId,
  SAMPLE_CHAPTER,
  unknownCodes,
  type OpenLinkResult,
  type ResourceLink,
} from '../../../shared/resourceLinks'

interface Props {
  links: ResourceLink[]
  onLinks(links: ResourceLink[]): void
  /** Opens a saved link for John 3. */
  onTry(id: string): Promise<OpenLinkResult>
}

const SAMPLE = 'John 3'
const CODES_HELP = 'Codes: {book} john · {Book} John · {osis} John · {chapter} 3 · {chapter:3} 003 · {enduringword} john-3 · {c2000} Jhn/Jhn_003'

/** Settings' list of online resource links, with an editor for one link at a time. */
export function OnlineResources({ links, onLinks, onTry }: Props) {
  // A link's id, 'new', or null when nothing is being edited.
  const [editing, setEditing] = useState<string | null>(null)
  const [failed, setFailed] = useState<{ id: string; error: string } | null>(null)

  const save = (link: ResourceLink) => {
    onLinks(editing === 'new' ? [...links, link] : links.map(l => (l.id === link.id ? link : l)))
    setEditing(null)
  }
  const tryLink = (id: string) => {
    setFailed(null)
    onTry(id).then(
      r => {
        if (!r.ok) setFailed({ id, error: r.error })
      },
      e => setFailed({ id, error: e instanceof Error ? e.message : 'something went wrong' }),
    )
  }

  return (
    <div className="links">
      <h3>Online resources</h3>
      <p className="muted">
        Buttons in the Commentary section. A link that follows the passage opens the chapter of the verse the Commentary section shows, or else the chapter you are reading.
      </p>
      <ul className="links__list">
        {links.map(l =>
          editing === l.id ? (
            <li key={l.id}>
              <LinkEditor start={l} onSave={save} onCancel={() => setEditing(null)} />
            </li>
          ) : (
            <li key={l.id} className="links__item">
              <span className="links__name">{l.name}</span>
              <span className="links__url muted">{l.url}</span>
              <span className="links__kind muted">{l.follows ? 'Follows the passage' : 'Always the same page'}</span>
              <span className="links__actions">
                <button type="button" className="btn" title={`Open it for ${SAMPLE}`} onClick={() => tryLink(l.id)}>
                  Try it
                </button>
                <button type="button" className="btn" disabled={editing !== null} onClick={() => setEditing(l.id)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={editing !== null}
                  aria-label={`Remove ${l.name}`}
                  onClick={() => onLinks(links.filter(x => x.id !== l.id))}
                >
                  Remove
                </button>
              </span>
              {failed?.id === l.id && (
                <p className="links__error" role="alert">
                  Could not open the link: {failed.error}
                </p>
              )}
            </li>
          ),
        )}
      </ul>
      {editing === 'new' && <LinkEditor start={null} onSave={save} onCancel={() => setEditing(null)} />}
      <button type="button" className="btn" disabled={editing !== null || links.length >= MAX_LINKS} onClick={() => setEditing('new')}>
        Add link
      </button>
      {links.length >= MAX_LINKS && <p className="muted">You can keep up to {MAX_LINKS} links.</p>}
    </div>
  )
}

function LinkEditor({ start, onSave, onCancel }: { start: ResourceLink | null; onSave(link: ResourceLink): void; onCancel(): void }) {
  const [name, setName] = useState(start?.name ?? '')
  const [url, setUrl] = useState(start?.url ?? '')
  const [follows, setFollows] = useState(start?.follows ?? false)
  const [problem, setProblem] = useState<string | null>(null)
  const unknown = follows ? unknownCodes(url) : []
  const opens = isWebAddress(url) ? fillLink({ url, follows }, SAMPLE_CHAPTER) : null

  const submit = () => {
    const link = { id: start?.id ?? newLinkId(), name: name.trim(), url: url.trim(), follows }
    const p = linkProblem(link)
    if (p) setProblem(p)
    else onSave(link)
  }

  return (
    <form
      className="links__editor"
      aria-label={start ? `Edit ${start.name}` : 'New link'}
      onSubmit={e => {
        e.preventDefault()
        submit()
      }}
    >
      <label>
        Name <input value={name} maxLength={MAX_LINK_NAME} onChange={e => setName(e.target.value)} />
      </label>
      <label>
        Web address <input value={url} placeholder="https://" onChange={e => setUrl(e.target.value)} />
      </label>
      <label className="settings__check">
        <input type="checkbox" checked={follows} onChange={e => setFollows(e.target.checked)} /> Follows the passage
      </label>
      {follows && <p className="muted links__codes">{CODES_HELP}</p>}
      {unknown.length > 0 && <p className="links__warning">Not a code this app knows: {unknown.map(c => `{${c}}`).join(', ')}</p>}
      {opens && (
        <p className="muted links__preview">
          {follows ? `${SAMPLE} opens: ` : 'Opens: '}
          {opens}
        </p>
      )}
      {problem && (
        <p className="links__error" role="alert">
          {problem}
        </p>
      )}
      <div className="links__editor-actions">
        <button type="submit" className="btn">
          Save
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
