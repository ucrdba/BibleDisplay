import { useEffect, useRef } from 'react'
import type { BibleIndex } from '../../../shared/types'
import { chapterGroup, type ChapterRef } from '../../../shared/chapters'
import { textKey, type Shown } from '../../../shared/presenting'
import type { Presenting } from './usePresenting'

export interface AudioDisplayOptions {
  /** Follow audio is ticked. */
  on: boolean
  playing: boolean
  chapter: ChapterRef | null
  /** In Selected verses view: what to show instead of the chapter, and which passage is being read. */
  selected: { shown: Shown; key: string } | null
  /** The verse being read; null before the first, or without verse times. */
  verse: number | null
  /** The recording has verse times. */
  timed: boolean
  /** Changes each time the audio is started at a verse, which counts as pressing Play. */
  run: number
  index: BibleIndex | null
  presenting: Presenting
}

/**
 * Keeps the chapter being read on the display while the audio plays, with the verse being read marked.
 * In Selected verses view it shows the selected passages instead.
 * Something else sent by the user stays on the display until Play is pressed again or the next chapter or passage starts.
 */
export function useAudioDisplay(o: AudioDisplayOptions): void {
  const { chapter, verse, presenting } = o
  const active = o.on && o.playing && presenting.presenting && chapter !== null && o.index !== null
  const chapterId = chapter ? `${chapter.bookId}.${chapter.chapter}` : ''
  const part = o.selected?.key ?? chapterId
  const latest = useRef(o)
  latest.current = o

  /** The display is the audio's to change. */
  const following = useRef(false)
  /** What the display showed when it became so, or was last given. Anything else was sent by the user. */
  const ours = useRef('')
  const loads = useRef(0)

  /** Shows the chapter, unless what is on the display has the verse being read. */
  const ensure = () => {
    const { chapter: c, verse: v, timed, index, presenting: p, selected } = latest.current
    if (!c || !index) return
    if (selected) {
      const wanted = textKey(selected.shown)
      if (textKey(p.shown) === wanted) return
      ours.current = wanted
      p.showReading(selected.shown)
      return
    }
    const passage = chapterGroup(c, index)
    const has = (n: number) =>
      p.shown.map === null &&
      !p.shown.columns &&
      p.shown.groups.some(g => g.verses.some(x => x.bookId === c.bookId && x.chapter === c.chapter && x.verse === n))
    if (timed ? has(v ?? 1) : has(1) && has(passage.endVerse)) return
    const mine = ++loads.current
    void window.bible.control
      .loadGroups([passage])
      .then(groups => {
        if (mine !== loads.current || !following.current) return
        const shown: Shown = { passages: [passage], groups, strongs: null, map: null }
        ours.current = textKey(shown)
        latest.current.presenting.showReading(shown)
      })
      // If it cannot be loaded, the display stays as it was.
      .catch(() => {})
  }

  useEffect(() => {
    following.current = active
    loads.current++
    if (!active) return
    ours.current = textKey(latest.current.presenting.shown)
    ensure()
  }, [active, part, o.run])

  useEffect(() => {
    if (following.current && textKey(presenting.shown) !== ours.current) following.current = false
  }, [presenting.shown])

  useEffect(() => {
    if (following.current) ensure()
  }, [verse, o.timed])

  const reading = o.on && chapter && verse !== null ? `${chapterId}.${verse}` : null
  useEffect(() => presenting.markReading(reading), [reading])
}
