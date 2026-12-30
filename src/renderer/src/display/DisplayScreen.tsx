import { useEffect, useRef, useState } from 'react'
import { DEFAULT_STYLES, type Styles } from '../../../shared/styles'
import type { DisplayState } from '../../../shared/types'
import { goToVerse, verseInView } from '../control/followVerse'
import { KeepPlace } from '../control/KeepPlace'
import { verseTextRange } from '../control/selection'
import { DisplayLayout } from '../verse/DisplayLayout'
import { setHighlight } from '../verse/highlights'
import './display.css'
import { lineHeightPx, scrollTarget } from './scroll'

/** How much of the screen to keep for the verses after the one being read. */
const AHEAD = 0.25

export function DisplayScreen() {
  const [state, setState] = useState<DisplayState>({ groups: [], blank: false, strongs: null, map: null })
  // Hidden until ready() answers with the verses and the styles, so the logo does not flash before the verses or a blank screen.
  const [loaded, setLoaded] = useState(false)
  const [styles, setStyles] = useState<Styles>(DEFAULT_STYLES)
  const scroller = useRef<HTMLDivElement>(null)
  const stylesRef = useRef(styles)
  stylesRef.current = styles

  useEffect(() => {
    const api = window.bible.display
    let gotState = false
    let gotStyles = false
    const offs = [
      api.onState(s => {
        gotState = true
        setState(s)
      }),
      api.onStyles(st => {
        gotStyles = true
        setStyles(st)
      }),
      api.onScroll(cmd => {
        const el = scroller.current
        if (!el) return
        const top = scrollTarget(cmd, {
          top: el.scrollTop,
          clientHeight: el.clientHeight,
          scrollHeight: el.scrollHeight,
          lineHeight: lineHeightPx(stylesRef.current),
        })
        el.scrollTo({ top, behavior: cmd.kind === 'by' || cmd.kind === 'to' ? 'auto' : 'smooth' })
      }),
    ]
    void api.ready().then(r => {
      if (!gotState) setState(r.state)
      setLoaded(true)
      if (!gotStyles) setStyles(r.styles)
    })
    return () => offs.forEach(off => off())
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => window.bible.display.reportScroll(el.scrollTop))
    }
    el.addEventListener('scroll', onScroll)
    return () => {
      el.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  // New selection of verses → start at the top. (Re-sends with the same labels, e.g. after a highlight, keep the position.)
  const contentKey = [state.columns?.title ?? '', state.slide ? 'slide' : '', ...state.groups.map(g => g.label)].join('|')
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [contentKey])

  // Keeps the verse being read in view, unless it was scrolled away from by hand. New verses, a new text size and the end
  // of a blank all go back to it.
  const lastRead = useRef<{ key: string; content: string; styles: Styles } | null>(null)
  useEffect(() => {
    const el = scroller.current
    const key = state.reading
    const last = lastRead.current
    if (!el || !key || !loaded || state.blank || state.map || state.columns) {
      lastRead.current = null
      return
    }
    lastRead.current = { key, content: contentKey, styles }
    const fresh = !last || last.content !== contentKey || last.styles !== styles
    if (fresh || verseInView(el, last.key) || verseInView(el, key)) goToVerse(el, key, AHEAD)
  }, [state.reading, state.blank, state.map, state.columns, contentKey, styles, loaded])

  // Tint the looked-up word while its Strong's entry is shown.
  useEffect(() => {
    const el = scroller.current
    const m = state.strongs?.mark
    setHighlight(
      'strongs-current',
      el && m && !state.blank ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
    )
  }, [state, styles])

  return (
    <div className="display" style={{ background: styles.background }}>
      <div className="display__content" style={loaded ? undefined : { visibility: 'hidden' }}>
        <KeepPlace scroller={scroller} by={(state.others ?? []).map(o => o.id).join('|')}>
          <DisplayLayout groups={state.groups} styles={styles} blank={state.blank} strongs={state.strongs} map={state.map} slide={state.slide} reading={state.reading} hidden={state.hidden} columns={state.columns} others={state.others} versesRef={scroller} />
        </KeepPlace>
      </div>
    </div>
  )
}
