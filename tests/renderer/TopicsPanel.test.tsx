// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TopicsPanel } from '../../src/renderer/src/control/TopicsPanel'
import type { TopicsView, VerseTopicsView } from '../../src/renderer/src/control/useTopics'
import { createIndex } from '../../src/shared/bibleIndex'
import type { TopicPoint, TopicRun, VerseTopic } from '../../src/shared/topics'
import { COUNTS, fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

const index = createIndex(COUNTS)
let root: Root
let host: HTMLElement
let api: ReturnType<typeof fakeControlApi>
const onOpen = vi.fn()
const onAdd = vi.fn()
const onListOpen = vi.fn()
const calls = { openKey: vi.fn(), follow: vi.fn(), openCited: vi.fn(), back: vi.fn(), choose: vi.fn(), retry: vi.fn() }
const scrolled = vi.fn()
/** This many references, all in Psalm 1 to 150. */
const many = (n: number): TopicRun[] => Array.from({ length: n }, (_, i) => ({ refs: `Psa ${(i % 150) + 1}:1`, text: `${i}` }))
const POINTS: TopicPoint[] = [
  { under: false, runs: ['God <b>hears</b> ', { refs: 'Psa 10:17', text: 'Ps 10:17' }, '; ', { refs: 'Psa 65:2-20', text: '65:2-20' }] },
  { under: false, runs: ['TO BE OFFERED'] },
  { under: true, runs: ['See ', { see: 'faith', text: 'FAITH' }] },
]
const READY: TopicsView = { status: 'ready', head: { work: 'torrey', heading: 'Prayer' }, asked: 'torrey', points: POINTS, visit: 1, mark: null, canGoBack: false, suggest: () => [], ...calls }
const CITED: VerseTopic[] = Array.from({ length: 10 }, (_, i) => ({ work: i % 2 ? 'nave' : 'torrey', heading: `Subject ${i}`, point: i }))
const LIST: VerseTopicsView = { status: 'ready', topics: CITED, retry: vi.fn() }

function draw(topics: Partial<TopicsView> = {}, list: Partial<VerseTopicsView> = {}, more: { showAdd?: boolean; listOpen?: boolean; verse?: null } = {}) {
  act(() =>
    root.render(
      <TopicsPanel
        topics={{ ...READY, ...topics }}
        verse={more.verse === null ? null : { bookId: 43, chapter: 3, verse: 16 }}
        verseTopics={{ ...LIST, ...list }}
        listOpen={more.listOpen ?? true}
        onListOpen={onListOpen}
        index={index}
        showAdd={more.showAdd ?? true}
        onOpen={onOpen}
        onAdd={onAdd}
      />,
    ),
  )
}
beforeEach(() => {
  api = fakeControlApi()
  Element.prototype.scrollIntoView = scrolled
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})
const text = () => host.textContent ?? ''
const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)]
const named = (label: string) => all('button, [role="button"]').find(b => b.textContent!.trim() === label || b.getAttribute('aria-label') === label)
const click = (el: Element | undefined) => settle(() => el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const ADD_ALL = 'Add all these verses to the selection'

describe('a subject', () => {
  it('is text with links, and says whose it is', async () => {
    draw()
    expect(host.querySelector('h4')!.textContent).toBe('Prayer')
    expect(text()).toContain('God <b>hears</b> Ps 10:17; 65:2-20')
    expect(text()).toContain("Torrey's New Topical Textbook · public domain")
    await click(named('Ps 10:17'))
    expect(onOpen).toHaveBeenCalledWith('Psa 10:17')
    await click(named('FAITH'))
    expect(calls.follow).toHaveBeenCalledWith('faith')
    expect(named('‹ Back')).toBeUndefined()
  })
  it('says when it is from the other book', async () => {
    draw({ asked: 'nave', canGoBack: true })
    expect(text()).toContain("Not in Nave's; this is from Torrey's.")
    await click(named("Nave's"))
    expect(calls.choose).toHaveBeenCalledWith('nave')
    await click(named('‹ Back'))
    expect(calls.back).toHaveBeenCalled()
  })
  it('folds the headings of a long one, except where the marked point is', async () => {
    const heading = (n: number): TopicPoint[] => [{ under: false, runs: [`HEAD ${n}`] }, ...Array.from({ length: 20 }, (_, i) => ({ under: true, runs: [`point ${n}.${i};`] }))]
    draw({ points: [...heading(1), ...heading(2)], mark: 23 })
    expect(text()).not.toContain('point 1.0;')
    expect(text()).toContain('point 2.0;')
    expect(all('.is-marked').map(e => e.textContent)).toEqual(['point 2.1;'])
    expect(scrolled).toHaveBeenCalledTimes(1)
    await click(named('Show 20 points'))
    expect(text()).toContain('point 1.0;')
    // A short one does not fold.
    draw({ visit: 2 })
    expect(named('Show 1 point')).toBeUndefined()
    expect(text()).toContain('See FAITH')
  })
  it('says what is wrong', async () => {
    draw({ status: 'error', points: null })
    await click(named('Retry'))
    expect(calls.retry).toHaveBeenCalled()
    draw({ status: 'empty', head: null, points: null })
    expect(text()).toContain('Type a subject, or click a verse to see its subjects.')
    draw({ status: 'missing', head: null, points: null })
    expect(text()).toBe("Topics aren't available in this copy.")
  })
})

describe("a point's verses", () => {
  it('are written out when it is opened, the first five of a long passage', async () => {
    draw()
    expect(api.loadGroups).not.toHaveBeenCalled()
    await click(named('Verses written out'))
    const passages = all('.topics__passage').map(p => p.textContent)
    expect(passages[0]).toContain('Psalms 10:17 God so loved')
    expect(passages[1]).toContain('Psalms 65:2-20 2God so loved 3God')
    expect(passages[1]).toContain('6God so loved … to verse 20')
    expect(passages[1]).not.toContain('7God')
    await click(named('Add Psalms 65:2-20 to the selection'))
    expect(onAdd).toHaveBeenCalledWith(['Psa 65:2-20'])
    expect(named('Ps 10:17')!.title).toBe('God so loved')
    await click(named('Verses written out'))
    expect(all('.topics__passage')).toEqual([])
  })
  it('have no + when a click adds already', async () => {
    draw({}, {}, { showAdd: false })
    await click(named('Verses written out'))
    expect(named('Add Psalms 65:2-20 to the selection')).toBeUndefined()
    expect(named(ADD_ALL)).toBeDefined()
  })
  it('come fifty at a time', async () => {
    draw({ points: [{ under: false, runs: many(120) }] })
    await click(named('Verses written out'))
    expect(all('.topics__passage')).toHaveLength(50)
    await click(named('Show more (70)'))
    await click(named('Show more (20)'))
    expect(all('.topics__passage')).toHaveLength(120)
    expect(api.loadGroups).toHaveBeenCalledTimes(3)
  })
  it('can be asked for again', async () => {
    api.loadGroups.mockRejectedValueOnce(new Error('no'))
    draw()
    await click(named('Verses written out'))
    expect(text()).toContain("Couldn't load the verses.")
    await click(named('Retry'))
    expect(all('.topics__passage')).toHaveLength(2)
  })
})

describe('the + on a point', () => {
  const withRefs = (n: number) => draw({ points: [{ under: false, runs: many(n) }], visit: n })
  it('adds them all, asking first over 25', async () => {
    withRefs(25)
    await click(named(ADD_ALL))
    expect(onAdd.mock.calls[0][0]).toHaveLength(25)
    withRefs(26)
    await click(named(ADD_ALL))
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(text()).toContain('Add 26 passages?')
    await click(named('Cancel'))
    expect(text()).not.toContain('Add 26 passages?')
    await click(named(ADD_ALL))
    await click(named('Add'))
    expect(onAdd.mock.calls[1][0]).toHaveLength(26)
  })
  it('is not there over 100, or without references', () => {
    withRefs(100)
    expect(named(ADD_ALL)).toBeDefined()
    withRefs(101)
    expect(named(ADD_ALL)).toBeUndefined()
    draw({ points: [{ under: false, runs: ['TO BE OFFERED'] }], visit: 5 })
    expect(named(ADD_ALL)).toBeUndefined()
  })
})

describe('the subjects of the verse', () => {
  it('shows eight, then all, each with its book', async () => {
    draw()
    expect(text()).toContain('Subjects for John 3:16')
    expect(all('.topics__cited li').map(l => l.textContent)).toHaveLength(8)
    expect(all('.topics__cited li')[1].textContent).toBe("Subject 1 Nave's")
    await click(named('Show all (10)'))
    expect(all('.topics__cited li')).toHaveLength(10)
    await click(named('Subject 9'))
    expect(calls.openCited).toHaveBeenCalledWith(CITED[9])
    await click(named('▾ Subjects for John 3:16'))
    expect(onListOpen).toHaveBeenCalledWith(false)
  })
  it('can be folded, empty or missing', async () => {
    draw({}, {}, { listOpen: false })
    expect(all('.topics__cited')).toEqual([])
    draw({}, { topics: [] })
    expect(text()).toContain('No subject cites John 3:16.')
    draw({}, { status: 'error', topics: [] })
    await click(named('Retry'))
    expect(LIST.retry).toHaveBeenCalled()
    draw({}, {}, { verse: null })
    expect(text()).not.toContain('Subjects for')
  })
})
