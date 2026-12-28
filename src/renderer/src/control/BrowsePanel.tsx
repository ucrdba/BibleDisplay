import { Fragment, useEffect, useRef, type MouseEvent } from 'react'
import { BOOKS, bookById } from '../../../shared/books'
import type { ChapterRef } from '../../../shared/chapters'
import {
  isSelected,
  selectedBooks,
  selectedChapters,
  type ClickMods,
  type Passage,
  type VerseRef,
} from '../../../shared/pickerSelection'
import type { BibleIndex } from '../../../shared/types'
import { zoomOf } from './ctrlWheel'

const LAST_OT_BOOK = 39
const LOADING = 'Loading\u2026'
const MARK = '\u25cf'
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

/** Scrolls the item's own list, and nothing around it, just far enough to show it. */
function reveal(item: Element) {
  const list = item.closest('.browse__list')
  if (!list) return
  const at = item.getBoundingClientRect()
  const box = list.getBoundingClientRect()
  const zoom = zoomOf(list)
  if (at.top < box.top) list.scrollTop -= (box.top - at.top) / zoom
  else if (at.bottom > box.bottom) list.scrollTop += (at.bottom - box.bottom) / zoom
}

interface Props {
  index: BibleIndex | null
  /** The chapter open in the reading pane. */
  open: ChapterRef
  passages: Passage[]
  /** The verse the reading pane was last asked to show, kept in view here too. */
  focus: VerseRef | null
  onOpen(chapter: ChapterRef): void
  onVerse(verse: VerseRef, mods: ClickMods): void
  onWholeChapter(chapter: ChapterRef): void
}

export function BrowsePanel({ index, open, passages, focus, onOpen, onVerse, onWholeChapter }: Props) {
  const { bookId, chapter } = open
  const rootRef = useRef<HTMLDivElement>(null)

  // Keep the open book and chapter, and the verse asked for, in view.
  useEffect(() => {
    const el = rootRef.current
    const show = (selector: string) => {
      const item = el?.querySelector(selector)
      if (item) reveal(item)
    }
    show('[data-book].is-current')
    show('[data-chapter].is-current')
    const inChapter = focus && focus.bookId === bookId && focus.chapter === chapter
    show(`[data-verse="${inChapter ? focus.verse : 1}"]`)
  }, [bookId, chapter, focus, index])

  const markedBooks = selectedBooks(passages)
  const markedChapters = selectedChapters(passages, bookId)

  const clickVerse = (verse: number, e: MouseEvent) =>
    onVerse({ bookId, chapter, verse }, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })

  return (
    <div className="browse" ref={rootRef}>
      <div className="browse__col browse__col--books">
        <h4 className="browse__head">Books</h4>
        <ul className="browse__list">
          {BOOKS.map(b => (
            <Fragment key={b.id}>
              <li>
                <button
                  type="button"
                  data-book={b.id}
                  className={b.id === bookId ? 'browse-item is-current' : 'browse-item'}
                  onClick={() => onOpen({ bookId: b.id, chapter: 1 })}
                >
                  {b.name}
                  {markedBooks.has(b.id) && <span className="browse-mark">{MARK}</span>}
                </button>
              </li>
              {b.id === LAST_OT_BOOK && <li className="browse-divider" role="separator" />}
            </Fragment>
          ))}
        </ul>
      </div>

      <div className="browse__col">
        <h4 className="browse__head">Chapters</h4>
        <ul className="browse__list">
          {!index ? (
            <li className="muted browse__loading">{LOADING}</li>
          ) : (
            numbers(bookById(bookId).chapters).map(c => (
              <li key={c}>
                <button
                  type="button"
                  data-chapter={c}
                  className={c === chapter ? 'browse-item is-current' : 'browse-item'}
                  title="Click to read; double-click to select the whole chapter"
                  onClick={() => onOpen({ bookId, chapter: c })}
                  onDoubleClick={() => onWholeChapter({ bookId, chapter: c })}
                >
                  {c}
                  {markedChapters.has(c) && <span className="browse-mark">{MARK}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="browse__col">
        <h4 className="browse__head">Verses</h4>
        <ul className="browse__list">
          {!index ? (
            <li className="muted browse__loading">{LOADING}</li>
          ) : (
            numbers(index.verseCount(bookId, chapter)).map(v => (
              <li key={v}>
                <button
                  type="button"
                  data-verse={v}
                  className={isSelected(passages, { bookId, chapter, verse: v }) ? 'browse-item is-selected' : 'browse-item'}
                  onClick={e => clickVerse(v, e)}
                >
                  {v}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  )
}
