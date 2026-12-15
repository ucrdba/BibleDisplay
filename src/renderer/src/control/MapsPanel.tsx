import { useState } from 'react'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import { filterMaps, groupByPeriod, MAP_SOURCE_LABEL, mapsForChapter, mapUrl, type MapEntry } from '../../../shared/maps'

interface Props {
  maps: MapEntry[]
  /** The chapter open in the reading pane (null in the selected-verses view): its maps are listed first. */
  chapter: ChapterRef | null
  presenting: boolean
  onOpen(id: string): void
  onShow(id: string): void
}

/** The Maps section: maps for the chapter being read, then all maps by period, with a filter and a preview. */
export function MapsPanel({ maps, chapter, presenting, onOpen, onShow }: Props) {
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const forChapter = chapter ? mapsForChapter(maps, chapter) : []
  const groups = groupByPeriod(filterMaps(maps, filter))
  const chosen = maps.find(m => m.id === selected) ?? null

  const item = (m: MapEntry) => (
    <li key={m.id}>
      <button
        type="button"
        className={`maps__item${m.id === selected ? ' is-selected' : ''}`}
        aria-pressed={m.id === selected}
        onClick={() => setSelected(m.id)}
        onDoubleClick={() => onOpen(m.id)}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          onOpen(m.id)
        }}
      >
        {m.title} <span className="maps__source">{MAP_SOURCE_LABEL[m.source]}</span>
      </button>
    </li>
  )

  return (
    <div className="maps">
      {chapter && forChapter.length > 0 && (
        <div className="maps__chapter">
          <h4 className="maps__heading">For {chapterLabel(chapter)}</h4>
          <ul className="maps__list">{forChapter.map(item)}</ul>
        </div>
      )}
      <input
        className="maps__filter"
        type="search"
        placeholder="Filter maps"
        aria-label="Filter maps"
        value={filter}
        onChange={e => setFilter(e.target.value)}
      />
      <div className="maps__all">
        {groups.map(g => (
          <div key={g.period}>
            <h4 className="maps__heading">{g.period}</h4>
            <ul className="maps__list">{g.maps.map(item)}</ul>
          </div>
        ))}
        {groups.length === 0 && <p className="muted">No map titles contain “{filter.trim()}”.</p>}
      </div>
      {chosen && (
        <div className="maps__preview">
          <img src={mapUrl(chosen.id)} alt={chosen.title} draggable={false} />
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
    </div>
  )
}
