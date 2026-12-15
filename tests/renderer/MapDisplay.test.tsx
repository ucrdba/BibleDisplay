// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MapDisplay } from '../../src/renderer/src/verse/MapDisplay'
import { toDisplayMap } from '../../src/shared/maps'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import { DEFAULT_STYLES } from '../../src/shared/styles'
import { ACTS_13, sizedResizeObserver } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapDisplay', () => {
  it('fits the viewed part to the screen, with the credit line', () => {
    act(() => root.render(<MapDisplay map={toDisplayMap(ACTS_13, WHOLE_VIEW)} styles={DEFAULT_STYLES} />))
    const img = host.querySelector<HTMLImageElement>('.map-display__img')!
    // 4000 x 3000 on 1920 x 1080: the height decides, 1080 / 3000 = 0.36.
    expect(img.style.transform).toBe('translate(240px, 0px) scale(0.36)')
    expect(img.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(host.querySelector('.map-display__credit')!.textContent).toBe(ACTS_13.credit)
  })

  it('shows the logo when the picture cannot be loaded', () => {
    act(() => root.render(<MapDisplay map={toDisplayMap(ACTS_13, WHOLE_VIEW)} styles={DEFAULT_STYLES} />))
    act(() => void host.querySelector('.map-display__img')!.dispatchEvent(new Event('error')))
    expect(host.querySelector('.display-logo')).not.toBeNull()
    expect(host.querySelector('.map-display__img')).toBeNull()
  })
})
