import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { mapUrl, type MapEntry, type MapView } from '../../../shared/maps'
import {
  cameraToView,
  cameraTransform,
  panBy,
  viewToCamera,
  WHOLE_VIEW,
  zoomAt,
  type Camera,
  type Point,
  type Size,
} from '../../../shared/mapView'

interface Props {
  map: MapEntry
  view: MapView
  onView(view: MapView): void
}

const WHEEL_STEP = 1.2
const BUTTON_STEP = 1.5

/** The open map in the reading pane: the wheel zooms toward the pointer and dragging moves it. */
export function MapViewer({ map, view, onView }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
  const drag = useRef<Point | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const cam = size.width > 0 && size.height > 0 ? viewToCamera(view, map, size) : null
  const apply = (next: Camera) => onView(cameraToView(next, map, size))
  const zoom = (factor: number, at: Point = { x: size.width / 2, y: size.height / 2 }) => {
    if (cam) apply(zoomAt(cam, factor, at, map, size))
  }

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (e.deltaY === 0) return
    const r = e.currentTarget.getBoundingClientRect()
    zoom(e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, { x: e.clientX - r.left, y: e.clientY - r.top })
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = drag.current
    if (!from || !cam) return
    drag.current = { x: e.clientX, y: e.clientY }
    apply(panBy(cam, e.clientX - from.x, e.clientY - from.y, map, size))
  }

  const endDrag = () => {
    drag.current = null
  }

  return (
    <div
      className="map-viewer"
      ref={box}
      aria-label={`Map: ${map.title}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {failed ? (
        <p className="map-viewer__error">This map could not be loaded.</p>
      ) : (
        cam && (
          <img
            className="map-viewer__img"
            src={mapUrl(map.id)}
            alt={map.title}
            width={map.width}
            height={map.height}
            draggable={false}
            style={{ transform: cameraTransform(cam, size) }}
            onError={() => setFailed(true)}
          />
        )
      )}
      <div className="map-viewer__zoom">
        <button type="button" className="icon-btn" title="Zoom in" onClick={() => zoom(BUTTON_STEP)}>
          +
        </button>
        <button type="button" className="icon-btn" title="Zoom out" onClick={() => zoom(1 / BUTTON_STEP)}>
          −
        </button>
        <button type="button" className="icon-btn" title="Whole map" onClick={() => onView(WHOLE_VIEW)}>
          ⤢
        </button>
      </div>
      <div className="map-viewer__credit">{map.credit}</div>
    </div>
  )
}
