import { describe, expect, it } from 'vitest'
import {
  columnTemplate,
  DEFAULT_COLUMN_WIDTHS,
  fitColumns,
  maxSide,
  MIN_SIDE,
  normalizeColumnWidths,
} from '../../src/shared/columns'

const OPEN = { find: false, study: false }

describe('normalizeColumnWidths', () => {
  it('keeps whole widths in range and rounds them', () => {
    expect(normalizeColumnWidths({ find: 300, study: 410.6 })).toEqual({ find: 300, study: 411 })
  })

  it('puts the standard width back for anything else', () => {
    expect(normalizeColumnWidths(null)).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeColumnWidths({ find: 100, study: 5000 })).toEqual(DEFAULT_COLUMN_WIDTHS)
    expect(normalizeColumnWidths({ find: '300', study: Number.NaN })).toEqual(DEFAULT_COLUMN_WIDTHS)
  })
})

describe('fitColumns', () => {
  it('uses the wanted widths when they fit', () => {
    expect(fitColumns(1600, { find: 290, study: 320 }, OPEN)).toEqual({ find: 290, study: 320 })
  })

  it('shows a folded column as its strip', () => {
    expect(fitColumns(1600, { find: 290, study: 320 }, { find: true, study: false })).toEqual({ find: 30, study: 320 })
    expect(fitColumns(1600, { find: 290, study: 320 }, { find: true, study: true })).toEqual({ find: 30, study: 30 })
  })

  it('shrinks the side columns, in proportion to their room above the minimum, before the reading pane', () => {
    // 886 = 2 edges (16) + reading minimum (360) + 510 for the sides, which want 610.
    expect(fitColumns(886, { find: 290, study: 320 }, OPEN)).toEqual({ find: 249, study: 261 })
  })

  it('never shrinks a side column below the minimum', () => {
    expect(fitColumns(700, { find: 290, study: 320 }, OPEN)).toEqual({ find: MIN_SIDE, study: MIN_SIDE })
    expect(fitColumns(600, { find: 500, study: 320 }, { find: false, study: true })).toEqual({ find: MIN_SIDE, study: 30 })
  })

  it('leaves the widths alone before the window has been measured', () => {
    expect(fitColumns(0, { find: 500, study: 600 }, OPEN)).toEqual({ find: 500, study: 600 })
  })
})

describe('maxSide', () => {
  it('leaves the other column, both edges and the reading minimum', () => {
    expect(maxSide(1600, 320)).toBe(904)
    expect(maxSide(500, 320)).toBe(MIN_SIDE)
  })
})

describe('columnTemplate', () => {
  it('lays out the two side columns, two edges and the reading pane', () => {
    expect(columnTemplate({ find: 300, study: 400 })).toBe('300px 8px minmax(0, 1fr) 8px 400px')
  })
})
