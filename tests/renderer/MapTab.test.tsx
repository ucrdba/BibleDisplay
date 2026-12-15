// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { ACTS_13, SAMPLE_MAPS } from '../helpers/fakeMaps'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const withMaps: Partial<ControlApi> = { getMapCatalog: async () => SAMPLE_MAPS }
const mapItem = (title: string) => all('.maps__all .maps__item').find(b => b.textContent?.startsWith(title))
const tabs = () => all('.reading-tabs [role="tab"]').map(t => t.textContent)
const textHidden = () => find('.reading-pane__text')!.hidden

async function openMap(title: string) {
  await click(mapItem(title))
  await click(button('Open'))
}

describe('the map tab', () => {
  it('has no Maps section without maps', async () => {
    await openStudyWindow()
    expect(find('section[aria-label="Maps"]')).toBeNull()
  })

  it('suggests maps for the chapter being read', async () => {
    await openStudyWindow(withMaps)
    await show('acts 13')
    expect(all('.maps__chapter .maps__item').map(b => b.textContent)).toEqual(['Acts 13 Biblica', "Paul's Journeys Biblica"])
  })

  it('opens a map in a tab in front of the text, and switches back and forth', async () => {
    await openStudyWindow(withMaps)
    await show('jn 3:16')
    expect(find('.reading-tabs')).toBeNull()
    await openMap('Acts 13')
    expect(tabs()).toEqual(['John 3', 'Map: Acts 13'])
    expect(find('.map-viewer')).not.toBeNull()
    expect(textHidden()).toBe(true)
    await click(all('.reading-tabs [role="tab"]')[0])
    expect(find('.map-viewer')).toBeNull()
    expect(textHidden()).toBe(false)
    await click(all('.reading-tabs [role="tab"]')[1])
    expect(find('.map-viewer')).not.toBeNull()
  })

  it('replaces the map when another opens, and ✕ closes it', async () => {
    await openStudyWindow(withMaps)
    await openMap('Acts 13')
    await openMap("Paul's Journeys")
    expect(tabs()).toEqual(['Genesis 1', "Map: Paul's Journeys"])
    await click(button('Close map'))
    expect(find('.reading-tabs')).toBeNull()
    expect(textHidden()).toBe(false)
  })

  it('Esc brings the text forward first and keeps the selection', async () => {
    await openStudyWindow(withMaps)
    await show('jn 3:16')
    await openMap('Acts 13')
    await press('Escape')
    expect(textHidden()).toBe(false)
    expect(tabs()).toEqual(['John 3', 'Map: Acts 13'])
    expect(passages()).toEqual(['John 3:16'])
    await press('Escape')
    expect(passages()).toEqual([])
  })

  it('choosing verses brings the text forward and keeps the map tab', async () => {
    await openStudyWindow(withMaps)
    await openMap('Acts 13')
    await show('ps 23')
    expect(textHidden()).toBe(false)
    expect(tabs()).toEqual(['Psalms 23', 'Map: Acts 13'])
  })

  it('remembers the open map and the tab in front', async () => {
    const api = await openStudyWindow(withMaps)
    await openMap('Acts 13')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(
      expect.objectContaining({ map: { id: ACTS_13.id, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } }, front: 'map' }),
    )
  })

  it('reopens the remembered map, and forgets one that no longer exists', async () => {
    const view = { cx: 0.5, cy: 0.5, w: 1, h: 1 }
    await openStudyWindow({ ...withMaps, getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view }, front: 'map' }) })
    await settle()
    expect(tabs()).toEqual(['Genesis 1', 'Map: Acts 13'])
    expect(find('.map-viewer')).not.toBeNull()
    closeStudyWindow()
    const api = await openStudyWindow({ ...withMaps, getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, map: { id: 'gone', view }, front: 'map' }) })
    await settle()
    expect(find('.reading-tabs')).toBeNull()
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ map: null, front: 'text' }))
  })

  it('keeps the remembered map when the catalog cannot be read', async () => {
    const view = { cx: 0.5, cy: 0.5, w: 1, h: 1 }
    const api = await openStudyWindow({
      getMapCatalog: async () => {
        throw new Error('unreadable')
      },
      getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view }, front: 'map' }),
    })
    await settle()
    expect(find('section[aria-label="Maps"]')).toBeNull()
    expect((api.setStudyPrefs.mock.calls as unknown[][]).some(c => (c[0] as { map: unknown }).map === null)).toBe(false)
  })

  it('suggests no chapter maps in the selected-verses view', async () => {
    await openStudyWindow(withMaps)
    await show('acts 13')
    expect(find('.maps__chapter')).not.toBeNull()
    await click(button('Selected verses'))
    expect(find('.maps__chapter')).toBeNull()
  })
})
