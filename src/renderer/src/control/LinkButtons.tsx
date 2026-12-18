import { useEffect, useState } from 'react'
import type { ChapterRef } from '../../../shared/chapters'
import { BOOKS } from '../../../shared/books'
import type { OpenLinkResult, ResourceLink } from '../../../shared/resourceLinks'

interface Props {
  links: ResourceLink[]
  /** The chapter a following link opens; null disables them. */
  chapter: ChapterRef | null
  onOpen(id: string): Promise<OpenLinkResult>
}

/** The online resources as buttons; each opens in the web browser. */
export function LinkButtons({ links, chapter, onOpen }: Props) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [chapter?.bookId, chapter?.chapter])
  if (links.length === 0) return null
  const where = chapter ? `${BOOKS[chapter.bookId - 1].name} ${chapter.chapter}` : null
  const open = (id: string) => {
    setFailed(false)
    onOpen(id).then(
      r => setFailed(!r.ok),
      () => setFailed(true),
    )
  }
  return (
    <div className="commentary__links">
      {links.map(l => (
        <button
          key={l.id}
          type="button"
          className="btn commentary__link"
          disabled={l.follows && !chapter}
          title={l.follows && where ? `${l.name}: ${where}` : l.name}
          onClick={() => open(l.id)}
        >
          {l.name} ↗
        </button>
      ))}
      {failed && (
        <p className="commentary__error" role="alert">
          Could not open the link.
        </p>
      )}
    </div>
  )
}
