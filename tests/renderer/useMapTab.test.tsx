// @vitest-environment jsdom
import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMapTab } from '../../src/renderer/src/control/useMapTab'
import type { MapEntry } from '../../src/shared/maps'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { ACTS_13, PAUL, SAMPLE_MAPS } from '../helpers/fakeMaps'
import { renderHook } from '../helpers/renderHook'

const ZOOMED = { cx: 0.4, cy: 0.6, w: 0.3, h: 0.3 }

function setup(catalog: MapEntry[] | null, initial: StudyPrefs = DEFAULT_STUDY_PREFS) {
  const update = vi.fn()
  return renderHook(() => {
    const [prefs, setPrefs] = useState(initial)
    const tab = useMapTab(catalog, prefs, patch => {
      update(patch)
      setPrefs(p => ({ ...p, ...patch }))
    })
    return { tab, prefs, update }
  })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useMapTab', () => {
  it('starts with no map and the text in front', () => {
    const h = setup(SAMPLE_MAPS)
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text', view: WHOLE_VIEW })
  })

  it('opens a map whole, in front, and remembers it', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    expect(h.current.tab).toMatchObject({ entry: ACTS_13, front: 'map', view: WHOLE_VIEW })
    expect(h.current.prefs).toMatchObject({ map: { id: ACTS_13.id, view: WHOLE_VIEW }, front: 'map' })
  })

  it('opens a map at a given view', () => {
    const r = setup(SAMPLE_MAPS)
    act(() => r.current.tab.open(ACTS_13.id, ZOOMED))
    expect(r.current.tab.view).toEqual(ZOOMED)
    expect(r.current.update).toHaveBeenLastCalledWith({ map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
  })

  it('shows a new view at once and saves it once the view stays still', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    h.current.update.mockClear()
    act(() => h.current.tab.setView({ ...ZOOMED, cx: 0.1 }))
    act(() => h.current.tab.setView(ZOOMED))
    expect(h.current.tab.view).toEqual(ZOOMED)
    expect(h.current.update).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(500))
    expect(h.current.update).toHaveBeenCalledTimes(1)
    expect(h.current.prefs.map).toEqual({ id: ACTS_13.id, view: ZOOMED })
  })

  it('keeps the view when the same map is opened again, and starts whole for another', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    act(() => h.current.tab.setView(ZOOMED))
    act(() => h.current.tab.setFront('text'))
    act(() => h.current.tab.open(ACTS_13.id))
    expect(h.current.tab).toMatchObject({ front: 'map', view: ZOOMED })
    act(() => h.current.tab.open(PAUL.id))
    expect(h.current.tab).toMatchObject({ entry: PAUL, view: WHOLE_VIEW })
  })

  it('closes the map, and a pending save does not bring it back', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    act(() => h.current.tab.setView(ZOOMED))
    act(() => h.current.tab.close())
    act(() => vi.advanceTimersByTime(1000))
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text' })
    expect(h.current.prefs.map).toBeNull()
  })

  it('takes the remembered map and view', () => {
    const h = setup(SAMPLE_MAPS, { ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
    expect(h.current.tab).toMatchObject({ entry: ACTS_13, front: 'map', view: ZOOMED })
  })

  it('forgets a remembered map that is no longer in the catalog', () => {
    const h = setup(SAMPLE_MAPS, { ...DEFAULT_STUDY_PREFS, map: { id: 'gone', view: ZOOMED }, front: 'map' })
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text' })
    expect(h.current.prefs).toMatchObject({ map: null, front: 'text' })
  })

  it('waits for the catalog before forgetting anything', () => {
    const h = setup(null, { ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
    expect(h.current.update).not.toHaveBeenCalled()
    expect(h.current.tab.front).toBe('text')
  })

  it('does not save the tab in front again when it has not changed', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.setFront('text'))
    expect(h.current.update).not.toHaveBeenCalled()
  })
})
