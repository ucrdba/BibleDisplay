// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapViewer } from '../../src/renderer/src/control/MapViewer'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import type { MapView } from '../../src/shared/maps'
import { ACTS_13, sizedResizeObserver } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement
const onView = vi.fn<(view: MapView) => void>()

// ACTS_13 is 4000 x 3000 and the viewer 800 x 600, so the whole map is drawn at scale 0.2.
function render(view: MapView = WHOLE_VIEW) {
  act(() => root.render(<MapViewer map={ACTS_13} view={view} onView={onView} />))
}
const viewer = () => host.querySelector<HTMLElement>('.map-viewer')!
const img = () => host.querySelector<HTMLImageElement>('.map-viewer__img')
const fire = (el: Element, event: Event) => act(() => void el.dispatchEvent(event))
const button = (title: string) => host.querySelector<HTMLButtonElement>(`button[title="${title}"]`)!

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(800, 600) })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onView.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapViewer', () => {
  it('draws the whole map, fitted and centred, with its credit line', () => {
    render()
    expect(img()!.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(img()!.style.transform).toBe('translate(0px, 0px) scale(0.2)')
    expect(viewer().textContent).toContain('Map: Biblica, Inc., open.bible, CC BY-SA 4.0')
  })

  it('zooms toward the pointer with the wheel', () => {
    render()
    viewer().getBoundingClientRect = () => new DOMRect(0, 0, 800, 600)
    fire(viewer(), new WheelEvent('wheel', { bubbles: true, deltaY: -100, clientX: 400, clientY: 300 }))
    const v = onView.mock.lastCall![0]
    expect(v.cx).toBeCloseTo(0.5)
    expect(v.w).toBeCloseTo(1 / 1.2)
  })

  it('ignores a wheel event without vertical movement', () => {
    render()
    fire(viewer(), new WheelEvent('wheel', { bubbles: true, deltaX: 40, deltaY: 0, clientX: 400, clientY: 300 }))
    expect(onView).not.toHaveBeenCalled()
  })

  it('moves the map when dragged', () => {
    render()
    fire(viewer(), new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }))
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 150, clientY: 100 }))
    fire(viewer(), new MouseEvent('pointerup', { bubbles: true, clientX: 150, clientY: 100 }))
    // 50 screen pixels at scale 0.2 are 250 map pixels: the centre moves from 2000 to 1750.
    expect(onView.mock.lastCall![0].cx).toBeCloseTo(1750 / 4000)
    onView.mockClear()
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 100 }))
    expect(onView).not.toHaveBeenCalled()
  })

  it('zooms with + and −, and ⤢ shows the whole map', () => {
    render()
    fire(button('Zoom in'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0].w).toBeCloseTo(1 / 1.5)
    render(onView.mock.lastCall![0])
    fire(button('Zoom out'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0].w).toBeCloseTo(1)
    fire(button('Whole map'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0]).toEqual(WHOLE_VIEW)
  })

  it('does not start a drag from its buttons', () => {
    render()
    fire(button('Zoom in'), new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }))
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 90, clientY: 0 }))
    expect(onView).not.toHaveBeenCalled()
  })

  it('says so when the picture cannot be loaded', () => {
    render()
    fire(img()!, new Event('error'))
    expect(img()).toBeNull()
    expect(viewer().textContent).toContain('This map could not be loaded.')
  })
})
