import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pictureUrl, type DisplaySlide } from '../../../shared/slides'
import { fontStack, type Styles } from '../../../shared/styles'
import { observeSize } from '../control/panelWindow'
import './slide.css'

/** Smaller than this part of the screen's height is hard to read from the back. */
export const SMALL_TEXT = 1 / 30
const SMALLEST = 0.1

interface Props {
  slide: DisplaySlide
  styles: Styles
  /** The size its points came out at, as a part of the height. */
  onSize?(size: number): void
}

/** The largest size, from SMALLEST to 1, that fits; fits() is asked about each one tried. */
export function largestThatFits(fits: (scale: number) => boolean): number {
  if (fits(1)) return 1
  let low = SMALLEST
  let high = 1
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  return low
}

/** A slide as the class sees it. Words start at the display's text size and shrink until they all fit. */
export function SlideView({ slide, styles, onSize }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => setMissing(false), [slide.picture])
  const { heading, points, bullets, layout, picture, out } = slide

  useLayoutEffect(() => {
    const el = words.current
    const box = root.current
    if (!el || !box) return
    const fit = () => {
      const scale = largestThatFits(s => {
        el.style.setProperty('--fit', String(s))
        return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
      })
      el.style.setProperty('--fit', String(scale))
      if (box.clientHeight > 0) onSize?.((styles.verse.size * styles.scale * scale) / box.clientHeight)
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const ro = observeSize(box, fit)
    ro.observe(box)
    return () => ro.disconnect()
    // Not `out`: a point coming out changes no size.
  }, [heading, points.join('\n'), bullets, layout, picture, styles])

  const size = (px: number) => `calc(${px * styles.scale}px * var(--fit, 1))`
  return (
    <div className={`slide slide--${layout}`} ref={root} style={{ background: styles.background }}>
      {layout !== 'picture' && (
        <div className="slide__words" ref={words}>
          {heading && (
            <h2
              className="slide__heading"
              style={{ fontFamily: fontStack(styles.heading.font), fontSize: size(styles.heading.size), color: styles.heading.color, fontWeight: styles.heading.bold ? 700 : 400 }}
            >
              {heading}
            </h2>
          )}
          <ul
            className={bullets ? 'slide__points slide__points--bullets' : 'slide__points'}
            style={{ fontFamily: fontStack(styles.verse.font), fontSize: size(styles.verse.size), color: styles.verse.color }}
          >
            {points.map((p, i) => (
              <li key={i} className={i < out ? undefined : 'is-waiting'} aria-hidden={i < out ? undefined : true}>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      {picture && (
        <div className="slide__picture">
          {missing ? <p style={{ color: styles.verse.color }}>Picture missing</p> : <img src={pictureUrl(picture)} alt="" draggable={false} onError={() => setMissing(true)} />}
        </div>
      )}
    </div>
  )
}
