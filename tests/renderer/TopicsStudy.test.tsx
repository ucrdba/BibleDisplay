// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { TopicPoint, TopicRow } from '../../src/shared/topics'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}
})
afterEach(closeStudyWindow)

const ROWS: TopicRow[] = [['love', 'nave', 'Love', 0]]
const POINTS: TopicPoint[] = [{ under: false, runs: ['SECRET point ', { refs: 'Rom 5:8', text: 'Ro 5:8' }, '; ', { refs: '1Jn 4:9-10', text: '1Jo 4:9,10' }] }]
const section = () => find('section[aria-label="Topics"]')!
const link = (label: string) => all('section[aria-label="Topics"] [role="button"], section[aria-label="Topics"] button').find(b => b.textContent === label || b.getAttribute('aria-label') === label)
const open = async (more: Partial<ControlApi> = {}) => {
  const api = await openStudyWindow({ getTopicRows: async () => ROWS, getTopic: async () => POINTS, getVerseTopics: async () => [{ work: 'nave', heading: 'Love', point: 0 }], ...more })
  await click(section().querySelector<HTMLElement>('.section__head button'))
  await show('jn 3:16')
  return api
}

describe('Topics in the study window', () => {
  it('lists the verse’s subjects, and opens one', async () => {
    await open()
    expect(section().textContent).toContain('Subjects for John 3:16')
    await click(link('Love'))
    expect(section().textContent).toContain('SECRET point')
    expect(section().querySelector('.is-marked')).not.toBeNull()
  })
  it('adds a whole point in one step, and shows nothing of the topic to the class', async () => {
    const api = await open()
    await click(link('Love'))
    await click(button('Present ▶'))
    const loads = api.loadGroups.mock.calls.length
    await click(link('Add all these verses to the selection'))
    await settle()
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8', '1 John 4:9-10'])
    // One load for the selection, not one for each passage.
    expect(api.loadGroups.mock.calls.slice(loads).filter(c => (c[0] as unknown[]).length > 1)).toHaveLength(1)
    const sent = JSON.stringify(api.present.mock.calls)
    expect(sent).toContain('Romans 5:8')
    expect(sent).not.toContain('SECRET')
  })
  it('a reference opens as Settings say a cross-reference does', async () => {
    await open()
    await click(link('Love'))
    await click(link('Ro 5:8'))
    expect(passages()).toEqual(['Romans 5:8'])
    closeStudyWindow()
    await open({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, crossRef: 'add' } }) })
    await click(link('Love'))
    await click(link('Ro 5:8'))
    expect(passages()).toEqual(['John 3:16', 'Romans 5:8'])
  })
  it('works without a topics file', async () => {
    await open({ getTopicRows: async () => null, getVerseTopics: async () => null })
    expect(section().textContent).toContain("Topics aren't available in this copy.")
    expect(passages()).toEqual(['John 3:16'])
  })
})
