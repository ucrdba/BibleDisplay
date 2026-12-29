// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TOPICS_BACK, useTopics, useVerseTopics } from '../../src/renderer/src/control/useTopics'
import type { VerseRef } from '../../src/shared/pickerSelection'
import type { TopicPoint, TopicRow, TopicWork, VerseTopic } from '../../src/shared/topics'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const ROWS: TopicRow[] = [
  ['prayer', 'nave', 'Prayer', 0],
  ['prayer', 'torrey', 'Prayer', 0],
  ['prayer answers to', 'torrey', 'Prayer, Answers to', 0],
  ['sin', 'nave', 'Sin', 0],
  ...Array.from({ length: 30 }, (_, i): TopicRow => [`s${i}`, 'nave', `S${i}`, 0]),
]
const said = (work: string, heading: string): TopicPoint[] => [{ under: false, runs: [`${work}: ${heading}`] }]
let hook: { unmount(): void } | null = null
afterEach(() => hook?.unmount())

async function open(chosen: TopicWork = 'nave', more = {}) {
  const chosenNow = { work: chosen }
  const api = fakeControlApi({ getTopicRows: async () => ROWS, getTopic: async (work, heading) => said(work, heading), ...more })
  const view = renderHook(() => useTopics(chosenNow.work, w => (chosenNow.work = w)))
  hook = view
  await settle()
  return { view, api, chosenNow }
}
const shown = (v: { current: ReturnType<typeof useTopics> }) => v.current.points?.[0].runs[0]

describe('useTopics', () => {
  it('opens a subject, from the other book when only it has it, and goes back', async () => {
    const { view, chosenNow } = await open()
    expect(view.current.status).toBe('empty')
    await settle(() => view.current.openKey('prayer'))
    expect(shown(view)).toBe('nave: Prayer')
    await settle(() => view.current.openKey('prayer answers to'))
    expect([shown(view), view.current.asked, chosenNow.work]).toEqual(['torrey: Prayer, Answers to', 'nave', 'nave'])
    await settle(() => view.current.back())
    expect([shown(view), view.current.canGoBack]).toEqual(['nave: Prayer', false])
    await settle(() => view.current.choose('torrey'))
    expect([shown(view), chosenNow.work]).toEqual(['torrey: Prayer', 'torrey'])
  })
  it('opens a cited subject in its own book at its point, without changing the choice', async () => {
    const { view, chosenNow } = await open()
    await settle(() => view.current.openCited({ work: 'torrey', heading: 'Prayer', point: 7 }))
    expect([shown(view), view.current.mark, chosenNow.work]).toEqual(['torrey: Prayer', 7, 'nave'])
    const visit = view.current.visit
    await settle(() => view.current.openCited({ work: 'torrey', heading: 'Prayer', point: 9 }))
    expect([view.current.mark, view.current.canGoBack, view.current.visit > visit]).toEqual([9, false, true])
    await settle(() => view.current.choose('nave'))
    expect([shown(view), view.current.mark]).toEqual(['nave: Prayer', null])
  })
  it('ignores what no book has, and keeps twenty steps', async () => {
    const { view } = await open()
    await settle(() => view.current.openKey('nothing'))
    expect(view.current.status).toBe('empty')
    for (let i = 0; i < 30; i++) await settle(() => view.current.openKey(`s${i}`))
    let steps = 0
    for (; view.current.canGoBack; steps++) await settle(() => view.current.back())
    expect(steps).toBe(TOPICS_BACK)
  })
  it('suggests from both books, a name once', async () => {
    const { view } = await open()
    expect(view.current.suggest('pray').map(s => s.heading)).toEqual(['Prayer', 'Prayer, Answers to'])
    expect(view.current.suggest('answ').map(s => s.heading)).toEqual(['Prayer, Answers to'])
  })
  it('drops an overtaken answer, and can ask again', async () => {
    const waiting: ((p: TopicPoint[]) => void)[] = []
    const getTopic = vi.fn((_w: TopicWork, _h: string) => new Promise<TopicPoint[]>(r => waiting.push(r)))
    const { view } = await open('nave', { getTopic })
    await settle(() => view.current.openKey('prayer'))
    await settle(() => view.current.openKey('sin'))
    await settle(() => waiting[1](said('nave', 'Sin')))
    await settle(() => waiting[0](said('nave', 'Prayer')))
    expect(shown(view)).toBe('nave: Sin')
    getTopic.mockRejectedValueOnce(new Error('no'))
    await settle(() => view.current.openKey('s1'))
    expect(view.current.status).toBe('error')
    getTopic.mockResolvedValueOnce(said('nave', 'S1'))
    await settle(() => view.current.retry())
    expect(shown(view)).toBe('nave: S1')
  })
  it('says when this copy has none', async () => {
    const { view } = await open('nave', { getTopicRows: async () => null })
    expect(view.current.status).toBe('missing')
  })
})

describe('useVerseTopics', () => {
  it('lists the newest verse’s subjects, whatever comes late', async () => {
    const waiting: ((t: VerseTopic[]) => void)[] = []
    fakeControlApi({ getVerseTopics: () => new Promise<VerseTopic[]>(r => waiting.push(r)) })
    let verse: VerseRef | null = null
    // Renders again whenever the hook's own state changes.
    const mount = () => renderHook(() => useVerseTopics(verse))
    let view = mount()
    expect(view.current.status).toBe('none')
    view.unmount()
    verse = { bookId: 43, chapter: 3, verse: 16 }
    view = mount()
    hook = view
    expect(view.current.status).toBe('loading')
    verse = { bookId: 43, chapter: 3, verse: 17 }
    await settle(() => waiting[0]([{ work: 'nave', heading: 'Old', point: 0 }]))
    expect(view.current).toMatchObject({ status: 'loading', topics: [] })
    await settle(() => waiting[1]([{ work: 'nave', heading: 'New', point: 0 }]))
    expect(view.current.topics.map(t => t.heading)).toEqual(['New'])
  })
})
