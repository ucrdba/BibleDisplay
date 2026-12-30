import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DisplayMap } from '../../../shared/maps'
import type { DisplaySlide } from '../../../shared/slides'
import type { Styles } from '../../../shared/styles'
import type { DisplayColumns, DisplayGroup, DisplayInfo, DisplayStrongs, OtherText, ScrollCommand } from '../../../shared/types'
import { DisplayLayout } from '../verse/DisplayLayout'
import { setHighlight } from '../verse/highlights'
import { observeSize } from './panelWindow'
import { verseTextRange } from './selection'

interface Size {
  width: number
  height: number
}

/** Room kept beside the preview for its scrollbar (bar width + gap). */
const BAR_SPACE = 20
/** How long after the user moves the scrollbar before display reports may move it again. */
const BAR_HOLD_MS = 300

interface Props {
  groups: DisplayGroup[]
  styles: Styles
  blank: boolean
  info: DisplayInfo
  scrollTop: number
  onScroll(cmd: ScrollCommand): void
  /** The Strong's entry the display shows in its band (mirrored here). */
  strongs: DisplayStrongs | null
  /** The map on the display, mirrored here. */
  map: DisplayMap | null
  /** The slide on the display. */
  slide?: DisplaySlide
  /** The verse the audio is reading, marked on the display. */
  reading: string | null
  /** Practicing by heart with the class: the words drawn as blanks there. */
  hidden?: string[]
  /** An event from the harmony, side by side there. */
  columns?: DisplayColumns
  /** Other translations beside the verses there. */
  others?: OtherText[]
  /** The name its word mark is painted under; each picture needs its own. */
  markName?: 'strongs-preview' | 'strongs-teacher'
}

export function previewScale(panel: Size, display: Size): number {
  if (!panel.width || !panel.height || !display.width || !display.height) return 0
  return Math.min(panel.width / display.width, panel.height / display.height)
}

/** A small live picture of the display. The wheel and the scrollbar scroll the display itself. */
export function PreviewPanel({
  groups,
  styles,
  blank,
  info,
  scrollTop,
  onScroll,
  strongs,
  map,
  slide,
  reading,
  hidden,
  columns,
  others,
  markName = 'strongs-preview',
}: Props) {
  const outer = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const versesEl = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<Size>({ width: 0, height: 0 })
  const bar = useRef<HTMLDivElement>(null)
  const [content, setContent] = useState({ scroll: 0, client: 0 })
  const barLastSet = useRef(0)
  const barUserAt = useRef(0)
  const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const el = outer.current
    if (!el) return
    const ro = observeSize(el, ([entry]) => {
      setPanel({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (versesEl.current) versesEl.current.scrollTop = scrollTop
  }, [scrollTop, groups, strongs, map, columns, others])

  // Measure the verses area so the scrollbar beside the preview matches it.
  useLayoutEffect(() => {
    const el = versesEl.current
    if (!el) return
    const measure = () =>
      setContent(c =>
        c.scroll === el.scrollHeight && c.client === el.clientHeight ? c : { scroll: el.scrollHeight, client: el.clientHeight },
      )
    measure()
    const ro = observeSize(el, measure)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [groups, strongs, map, slide, columns, others, styles, blank, info])

  const k = previewScale({ width: Math.max(0, panel.width - BAR_SPACE), height: panel.height }, info)

  // Keep the scrollbar where the display is (unless the user is moving it right now).
  // Reads the latest values from a ref, since it also runs later from a timer.
  const barTarget = useRef(0)
  barTarget.current = scrollTop * k
  const syncBar = () => {
    const el = bar.current
    if (!el || Date.now() - barUserAt.current < BAR_HOLD_MS) return
    el.scrollTop = barTarget.current
    barLastSet.current = el.scrollTop
  }
  useEffect(syncBar)
  useEffect(() => () => {
    if (barTimer.current) clearTimeout(barTimer.current)
  }, [])

  const handleBarScroll = () => {
    const el = bar.current
    if (!el || k <= 0 || Math.abs(el.scrollTop - barLastSet.current) < 1) return
    barUserAt.current = Date.now()
    onScroll({ kind: 'to', px: el.scrollTop / k })
    if (barTimer.current) clearTimeout(barTimer.current)
    barTimer.current = setTimeout(syncBar, BAR_HOLD_MS)
  }
  const scrollable = content.scroll > content.client + 1

  // Tint the looked-up word, as the display does.
  useEffect(() => {
    const m = strongs?.mark
    setHighlight(
      markName,
      viewport.current && m && !blank ? verseTextRange(viewport.current, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
    )
  }, [strongs, groups, map, others, blank, styles])

  useEffect(() => () => setHighlight(markName, null), [])

  return (
    <div
      className="preview"
      ref={outer}
      onWheel={e => onScroll({ kind: 'by', px: e.deltaY / Math.max(k, 0.1) })}
    >
      <div className="preview__stage">
        <div className="preview__frame" style={{ width: info.width * k, height: info.height * k }}>
          <div
            className="preview__viewport"
            ref={viewport}
            style={{ width: info.width, height: info.height, transform: `scale(${k})` }}
          >
            <DisplayLayout groups={groups} styles={styles} blank={blank} strongs={strongs} map={map} slide={slide} reading={reading} hidden={hidden} columns={columns} others={others} versesRef={versesEl} />
          </div>
        </div>
        <div
          className="preview__scrollbar"
          ref={bar}
          title="Scroll the display"
          style={{ height: content.client * k, visibility: scrollable ? 'visible' : 'hidden' }}
          onScroll={handleBarScroll}
          onWheel={e => e.stopPropagation()}
        >
          <div className="preview__scrollbar-track" style={{ height: content.scroll * k }} />
        </div>
      </div>
    </div>
  )
}
