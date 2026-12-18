// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, closeStudyWindow, openStudyWindow } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const edges = () => all('.col-edge[role="separator"]')
const edge = (name: string) => edges().find(e => e.getAttribute('aria-label') === `${name} column width`)!
const withColumns = (columns: StudyPrefs['columns']) => vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, columns }))
const lastSaved = (api: { setStudyPrefs: { mock: { calls: unknown[][] } } }) =>
  (api.setStudyPrefs.mock.calls.at(-1)![0] as StudyPrefs).columns

describe('resizable columns in the study window', () => {
  it('has an edge beside each open side column, at the saved widths', async () => {
    await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    expect(edges().map(e => e.getAttribute('aria-label'))).toEqual(['Find column width', 'Study column width'])
    expect(edge('Find').getAttribute('aria-valuenow')).toBe('300')
    expect(edge('Study').getAttribute('aria-valuenow')).toBe('400')
  })

  it('saves the width an arrow key gives', async () => {
    const api = await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    await settle(() => edge('Find').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    expect(lastSaved(api)).toEqual({ find: 316, study: 400 })
    expect(edge('Find').getAttribute('aria-valuenow')).toBe('316')
  })

  it('puts the standard width back on a double-click', async () => {
    const api = await openStudyWindow({ getStudyPrefs: withColumns({ find: 300, study: 400 }) })
    await settle(() => edge('Study').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(lastSaved(api)).toEqual({ find: 300, study: 320 })
  })

  it('has no edge beside a folded column', async () => {
    await openStudyWindow({ getPanelCollapsed: vi.fn(async (panel: string) => panel === 'find' || panel === 'lists') })
    expect(edges().map(e => e.getAttribute('aria-label'))).toEqual(['Study column width'])
  })
})
