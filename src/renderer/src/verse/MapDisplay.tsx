import { useEffect, useRef, useState } from 'react'
import { mapUrl, type DisplayMap } from '../../../shared/maps'
import { cameraTransform, viewToCamera, type Size } from '../../../shared/mapView'
import { fontStack, type Styles } from '../../../shared/styles'
import { observeSize } from '../control/panelWindow'
import { DisplayLogo } from './DisplayLogo'

/**
 * A map as the display (and its small picture) draws it: the part the user is looking at, fitted to this
 * screen, with its credit line. Keyed by map id where it is used, so a new map starts fresh.
 */
export function MapDisplay({ map, styles }: { map: DisplayMap; styles: Styles }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = observeSize(el, ([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [failed])

  if (failed) return <DisplayLogo styles={styles} />
  const cam = size.width > 0 && size.height > 0 ? viewToCamera(map.view, map, size) : null
  return (
    <div className="map-display" ref={box} style={{ background: styles.background }}>
      {cam && (
        <img
          className="map-display__img"
          src={mapUrl(map.id)}
          alt=""
          width={map.width}
          height={map.height}
          draggable={false}
          style={{ transform: cameraTransform(cam, size) }}
          onError={() => setFailed(true)}
        />
      )}
      <div className="map-display__credit" style={{ color: styles.verse.color, fontFamily: fontStack(styles.verse.font) }}>
        {map.credit}
      </div>
    </div>
  )
}
