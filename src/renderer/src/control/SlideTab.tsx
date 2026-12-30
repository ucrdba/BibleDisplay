import { useEffect, useRef, useState } from 'react'
import { revealCount, toDisplaySlide, type SlideStep } from '../../../shared/slides'
import type { Styles } from '../../../shared/styles'
import type { DisplayInfo } from '../../../shared/types'
import { SlideView } from '../verse/SlideView'
import { observeSize } from './panelWindow'
import { previewScale } from './PreviewPanel'
import './slideWindow.css'

/** A slide drawn at the display's shape, as large as fits here. */
export function SlidePicture({ slide, styles, info }: { slide: SlideStep; styles: Styles; info: DisplayInfo }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const ro = observeSize(box.current!, ([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  const k = previewScale(size, info)
  return (
    <div className="slide-tab__stage" ref={box}>
      <div style={{ position: 'absolute', width: info.width, height: info.height, transform: `scale(${k})`, transformOrigin: '0 0' }}>
        <SlideView slide={toDisplaySlide(slide, revealCount(slide))} styles={styles} />
      </div>
    </div>
  )
}

/** The slide being taught, whole, in the reading pane. */
export function SlideTab({ slide, styles, info, onEdit }: { slide: SlideStep; styles: Styles; info: DisplayInfo; onEdit(): void }) {
  return (
    <div className="slide-tab">
      <div className="button-row">
        <button type="button" className="btn" onClick={onEdit}>
          Edit slide…
        </button>
      </div>
      <SlidePicture slide={slide} styles={styles} info={info} />
    </div>
  )
}
