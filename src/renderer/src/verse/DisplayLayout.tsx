import { useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import type { DisplayMap } from '../../../shared/maps'
import type { DisplaySlide } from '../../../shared/slides'
import { fontStack, type Styles } from '../../../shared/styles'
import type { DisplayColumns, DisplayGroup, DisplayStrongs, OtherText } from '../../../shared/types'
import { observeSize } from '../control/panelWindow'
import { StrongsEntryView } from '../control/StrongsEntryView'
import { ColumnsView } from './ColumnsView'
import { CompareRows } from './CompareRows'
import { DisplayLogo } from './DisplayLogo'
import { MapDisplay } from './MapDisplay'
import { SlideView } from './SlideView'
import { VerseView } from './VerseView'

interface Props {
  groups: DisplayGroup[]
  styles: Styles
  blank: boolean
  strongs: DisplayStrongs | null
  /** A map to show instead of the verses, or null. */
  map: DisplayMap | null
  /** A slide to show instead of the verses. */
  slide?: DisplaySlide
  /** The verse the audio is reading, or null. */
  reading?: string | null
  /** Practicing by heart: the words drawn as blanks. */
  hidden?: string[]
  /** An event from the harmony: the groups side by side. */
  columns?: DisplayColumns
  /** Other translations beside the verses. */
  others?: OtherText[]
  /** The scrolling verses element (scroll commands, scroll reports, the tint). */
  versesRef?: Ref<HTMLDivElement>
}

/** The Strong's band's look, taken from the display styles (no settings of its own). */
export function bandStyle(styles: Styles): CSSProperties {
  return {
    fontFamily: fontStack(styles.verse.font),
    fontSize: Math.round(styles.verse.size * styles.scale * 0.6),
    color: styles.verse.color,
    background: `color-mix(in srgb, ${styles.background} 90%, white)`,
    borderTop: `2px solid ${styles.heading.color}`,
    ['--strongs-label-color' as string]: styles.heading.color,
    ['--strongs-label-font' as string]: fontStack(styles.heading.font),
  }
}

function Band({ strongs, styles }: { strongs: DisplayStrongs; styles: Styles }) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setOverflow(el.scrollHeight > el.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = observeSize(el, measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [strongs, styles])
  return (
    <div ref={ref} className={`strongs-band${overflow ? ' strongs-band--overflow' : ''}`} style={bandStyle(styles)}>
      <StrongsEntryView entry={strongs.entry} linkable={false} showId />
    </div>
  )
}

/** What the projector shows (and the preview mirrors): the verses, and optionally a Strong's band under them; the logo (or only the background, if the user chose that) when there are none, or while blank; a map instead of the verses when one is sent. */
export function DisplayLayout({ groups, styles, blank, strongs, map, slide, reading = null, hidden, columns, others, versesRef }: Props) {
  const showBand = strongs !== null && !blank && !map && !columns && groups.length > 0
  const empty = blank || (!map && !slide && groups.length === 0)
  return (
    <div className="display-layout">
      <div className="display-layout__verses" ref={versesRef}>
        {empty ? (
          styles.empty === 'blank' ? (
            <div className="display-empty" style={{ background: styles.background }} />
          ) : (
            <DisplayLogo styles={styles} />
          )
        ) : map ? (
          <MapDisplay key={map.id} map={map} styles={styles} />
        ) : slide ? (
          <SlideView slide={slide} styles={styles} />
        ) : columns ? (
          <ColumnsView groups={groups} columns={columns} styles={styles} />
        ) : others && !hidden ? (
          <CompareRows groups={groups} others={others} styles={styles} reading={reading} />
        ) : (
          <VerseView groups={groups} styles={styles} blank={false} reading={reading} hidden={hidden} />
        )}
      </div>
      {showBand && strongs && <Band strongs={strongs} styles={styles} />}
    </div>
  )
}
