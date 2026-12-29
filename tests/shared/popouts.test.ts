import { describe, expect, it } from 'vitest'
import {
  emptyPopouts,
  normalizePopouts,
  openFlags,
  panelFromFrameName,
  POPOUT_PANELS,
  POPOUT_SIZES,
  popoutFrameName,
  popoutWindowTitle,
} from '../../src/shared/popouts'
import { PANEL_NAMES } from '../../src/shared/panels'

describe('pop-out panels', () => {
  it('lists every section of both side columns, all of them panel names', () => {
    expect(POPOUT_PANELS).toEqual(['browse', 'search', 'lists', 'display', 'maps', 'harmony', 'strongs', 'crossrefs', 'notes', 'commentary', 'dictionary', 'topics'])
    for (const p of POPOUT_PANELS) expect(PANEL_NAMES).toContain(p)
  })

  it('names the windows and reads the names back', () => {
    expect(popoutFrameName('commentary')).toBe('popout:commentary')
    expect(panelFromFrameName('popout:strongs')).toBe('strongs')
    for (const bad of ['', 'popout:', 'popout:find', 'popout:study', 'strongs', 'xpopout:maps', 'popout:maps ']) {
      expect(panelFromFrameName(bad)).toBeNull()
    }
    expect(popoutWindowTitle('strongs')).toBe("Strong's \u2014 Bible Display")
    expect(popoutWindowTitle('crossrefs')).toBe('Cross-references \u2014 Bible Display')
  })

  it('opens Display and Maps wider than the others', () => {
    expect(POPOUT_SIZES.commentary.width).toBeGreaterThanOrEqual(400)
    expect(POPOUT_SIZES.display.width).toBeGreaterThan(POPOUT_SIZES.commentary.width)
    expect(POPOUT_SIZES.maps.width).toBeGreaterThan(POPOUT_SIZES.commentary.width)
  })
})

describe('normalizePopouts', () => {
  it('starts with nothing popped out and no saved places', () => {
    const s = emptyPopouts()
    for (const p of POPOUT_PANELS) expect(s[p]).toEqual({ open: false, bounds: null })
    expect(openFlags(s).maps).toBe(false)
  })

  it('keeps good entries and drops the rest', () => {
    const s = normalizePopouts({
      commentary: { open: true, bounds: { x: -1200, y: 40, width: 460, height: 640 } },
      maps: { open: 'yes', bounds: { x: 1, y: 2, width: 0, height: 5 } },
      strongs: { open: true, bounds: { x: 1.5, y: 2, width: 300, height: 300 } },
      find: { open: true, bounds: null },
      lists: 'junk',
    })
    expect(s.commentary).toEqual({ open: true, bounds: { x: -1200, y: 40, width: 460, height: 640 } })
    expect(s.maps).toEqual({ open: false, bounds: null })
    expect(s.strongs).toEqual({ open: true, bounds: null })
    expect(s.lists).toEqual({ open: false, bounds: null })
    expect('find' in s).toBe(false)
    expect(openFlags(s)).toEqual({ ...openFlags(emptyPopouts()), commentary: true, strongs: true })
  })

  it('treats anything but an object as nothing popped out', () => {
    for (const raw of [null, undefined, 3, 'x', [], [{ commentary: { open: true } }]]) {
      expect(normalizePopouts(raw)).toEqual(emptyPopouts())
    }
  })
})
