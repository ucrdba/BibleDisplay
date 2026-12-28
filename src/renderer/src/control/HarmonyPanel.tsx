import { useEffect, useRef, useState } from 'react'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import { accountTags, entriesForChapter, entryById, searchHarmony, type HarmonyEntry } from '../../../shared/harmony'
import type { BibleIndex } from '../../../shared/types'
import './harmony.css'
import { zoomOf } from './ctrlWheel'

interface Props {
  /** The chapter open in the reading pane (null in the selected-verses view): its events are listed first. */
  chapter: ChapterRef | null
  index: BibleIndex | null
  /** The event open in the reading pane. */
  open: string | null
  presenting: boolean
  onOpen(id: string): void
  onShow(id: string): void
}

/** The Harmony section: events for the chapter being read, then the life of Christ in order, with a search. */
export function HarmonyPanel({ chapter, index, open, presenting, onOpen, onShow }: Props) {
  const [text, setText] = useState('')
  const [selected, setSelected] = useState<string | null>(open)
  // Another event opened in the pane (Next event, or from a verse) is the one chosen here, and in view.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    setSelected(open)
    const el = list.current
    const row = el?.querySelector(`[data-event="${open}"]`)
    if (!el || !row) return
    // Only the list moves, not the column it is in.
    const [box, at] = [el.getBoundingClientRect(), row.getBoundingClientRect()]
    if (at.top < box.top || at.bottom > box.bottom) el.scrollTop += (at.top - box.top - box.height / 3) / zoomOf(el)
  }, [open])
  const here = chapter ? entriesForChapter(chapter) : []
  const periods = searchHarmony(text, index)
  const chosen = entryById(selected)

  const item = (e: HarmonyEntry) => (
    <li key={e.id}>
      <button
        type="button"
        className={`maps__item harmony__item${e.part ? ' harmony__item--part' : ''}${e.id === selected ? ' is-selected' : ''}`}
        aria-pressed={e.id === selected}
        data-event={e.id}
        onClick={() => setSelected(e.id)}
        onDoubleClick={() => onOpen(e.id)}
        onKeyDown={k => {
          if (k.key !== 'Enter') return
          k.preventDefault()
          onOpen(e.id)
        }}
      >
        <span className="harmony__name">{e.title}</span> <span className="maps__source">{accountTags(e)}</span>
      </button>
    </li>
  )

  return (
    <div className="maps harmony">
      {chapter && here.length > 0 && (
        <div className="maps__chapter harmony__chapter">
          <h4 className="maps__heading">For {chapterLabel(chapter)}</h4>
          <ul className="maps__list">{here.map(item)}</ul>
        </div>
      )}
      <input
        className="maps__filter"
        type="search"
        placeholder="Search events, or type a reference"
        aria-label="Search events"
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <div className="maps__all" ref={list}>
        {periods.map(p => (
          <div key={p.title}>
            <h4 className="maps__heading">{p.title}</h4>
            <ul className="maps__list">{p.entries.map(item)}</ul>
          </div>
        ))}
        {periods.length === 0 && <p className="muted">No events match “{text.trim()}”.</p>}
      </div>
      {chosen && (
        <div className="harmony__chosen">
          <strong>{chosen.title}</strong>
          <div>{chosen.accounts.map(a => a.label).join(' · ')}</div>
          <div className="maps__actions">
            <button type="button" className="btn" onClick={() => onOpen(chosen.id)}>
              Open
            </button>
            {presenting && (
              <button type="button" className="btn" onClick={() => onShow(chosen.id)}>
                Show on display
              </button>
            )}
          </div>
        </div>
      )}
      <p className="harmony__credit">
        Order: A. T. Robertson, <i>A Harmony of the Gospels</i>, 1922 · public domain. Others put some events in a different order.
      </p>
    </div>
  )
}
