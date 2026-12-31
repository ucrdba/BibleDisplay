// @vitest-environment jsdom
import { act, createRef, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReadingPane } from '../../src/renderer/src/control/ReadingPane'
import { createIndex } from '../../src/shared/bibleIndex'
import { chapterGroup } from '../../src/shared/chapters'
import { parseReferences } from '../../src/shared/parser'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { COUNTS, fakeGroups } from '../helpers/fakeControlApi'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const index = createIndex(COUNTS)
const JOHN_3 = { bookId: 43, chapter: 3 }
const picked = (text: string) => {
  const passages = parseReferences(text, index).groups
  return { passages, selected: fakeGroups(passages) }
}

type PaneProps = ComponentProps<typeof ReadingPane>
let root: Root
let host: HTMLElement
let scrolledTo: (string | null)[]

const defaults = (): PaneProps => ({
  chapter: JOHN_3, group: fakeGroups([chapterGroup(JOHN_3, index)])[0], view: 'chapter', passages: [], selected: [],
  text: DEFAULT_STUDY_PREFS.text, theme: 'light', target: { verse: null, n: 0 }, error: null, notice: null, scrollerRef: createRef(),
  onView: vi.fn(), onChapter: vi.fn(), onPassage: vi.fn(), onRemove: vi.fn(), onVerseNumber: vi.fn(),
  words: [], onWords: vi.fn(), onHighlight: vi.fn(), onMark: vi.fn(), onRemoveHighlight: vi.fn(),
  strongsEnabled: true, strongsMark: null, onLookup: vi.fn(),
  onCopyVerses: vi.fn(), onSaveList: vi.fn(), onSaveText: vi.fn(), onPrint: vi.fn(), onAddRecent: vi.fn(), onClear: vi.fn(),
  canAddToLesson: false, onAddToLesson: vi.fn(),
  mapTitle: null, front: 'text', onFront: vi.fn(), onCloseMap: vi.fn(), map: null,
})

function render(patch: Partial<PaneProps> = {}): PaneProps {
  const props = { ...defaults(), ...patch }
  act(() => root.render(<ReadingPane {...props} />))
  return props
}

const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label || b.title === label)!
const click = (label: string) => act(() => button(label).click())

beforeEach(() => {
  scrolledTo = []
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolledTo.push(this.getAttribute('data-verse-key'))
  }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
})
afterEach(() => act(() => root.unmount()))

describe('ReadingPane', () => {
  it('shows the whole chapter with the selected verses marked', () => {
    render(picked('jn 3:16-17'))
    expect(host.querySelectorAll('[data-verse-key]')).toHaveLength(40)
    expect(host.querySelectorAll('.reading__verse.is-selected')).toHaveLength(2)
    expect(host.querySelector('h2')!.textContent).toBe('John 3')
  })

  it('shows only the selected verses, under headings, in the other view', () => {
    render({ ...picked('jn 3:16, ps 23:1'), view: 'selected' })
    expect([...host.querySelectorAll('[data-verse-key]')].map(e => e.getAttribute('data-verse-key'))).toEqual(['43.3.16', '19.23.1'])
    expect([...host.querySelectorAll('h3')].map(e => e.textContent)).toEqual(['John 3:16', 'Psalms 23:1'])
  })

  it('says when nothing is selected', () => {
    render({ view: 'selected' })
    expect(host.textContent).toContain('No verses selected.')
  })

  it('moves to the chapters either side and stops at the ends of the Bible', () => {
    const props = render()
    expect(button('Previous chapter').nextElementSibling).toBe(button('Next chapter'))
    click('Next chapter')
    click('Previous chapter')
    expect(vi.mocked(props.onChapter).mock.calls).toEqual([[{ bookId: 43, chapter: 4 }], [{ bookId: 43, chapter: 2 }]])
    render({ chapter: { bookId: 1, chapter: 1 } })
    expect(button('Previous chapter').disabled).toBe(true)
    render({ chapter: { bookId: 66, chapter: 22 } })
    expect(button('Next chapter').disabled).toBe(true)
  })

  it('lists the passages to jump to or remove', () => {
    const props = render(picked('jn 3:16, ps 23'))
    click('Go to Psalms 23')
    click('Remove John 3:16')
    expect(props.onPassage).toHaveBeenCalledWith(props.passages[1])
    expect(props.onRemove).toHaveBeenCalledWith(0)
  })

  it('scrolls once for each request', () => {
    const verse = { ...JOHN_3, verse: 16 }
    render({ target: { verse, n: 1 } })
    render({ target: { verse, n: 1 }, notice: 'Saved' })
    expect(scrolledTo).toEqual(['43.3.16'])
    render({ target: { verse, n: 2 } })
    expect(scrolledTo).toEqual(['43.3.16', '43.3.16'])
  })

  it('shows an error without hiding the text', () => {
    render({ error: 'Could not open John 4: disk gone' })
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('John 4')
    expect(host.querySelectorAll('[data-verse-key]')).toHaveLength(40)
  })

  it('offers the right-click menu, disabled when nothing is selected', () => {
    const open = () =>
      act(() => void host.querySelector('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    render()
    open()
    expect(button('Print…').disabled).toBe(true)
    const props = render(picked('jn 3:16'))
    click('Print…')
    expect(props.onPrint).toHaveBeenCalled()
  })

  describe('copying from the right-click menu', () => {
    const open = () =>
      act(() => void host.querySelector('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))

    it('copies the chapter with its reference and numbers when nothing is selected', () => {
      const props = render()
      open()
      expect(button('Copy').disabled).toBe(true)
      click('Copy chapter')
      expect(vi.mocked(props.onCopyVerses).mock.calls[0][0]).toMatch(/^John 3\r\n1 /)
    })

    it('copies only the selected verses when there are some', () => {
      const props = render(picked('jn 3:16'))
      open()
      click('Copy verses')
      expect(vi.mocked(props.onCopyVerses).mock.calls[0][0]).toMatch(/^John 3:16\r\n16 [^\r]*\r\n$/)
    })

    it('copies the words dragged over, as Ctrl+C does', () => {
      const exec = vi.fn(() => true)
      Object.assign(document, { execCommand: exec })
      render()
      window.getSelection()!.selectAllChildren(host.querySelector('[data-verse-key="43.3.16"]')!)
      open()
      click('Copy')
      expect(exec).toHaveBeenCalledWith('copy')
      window.getSelection()!.removeAllRanges()
    })
  })

  it('offers Add to lesson, greyed with nothing to add, also over the map, and shows the lesson strip', () => {
    render()
    expect(button('Add to lesson').disabled).toBe(true)
    const props = render({ canAddToLesson: true, lessonStrip: <div className="lesson-strip">Step 1 of 2</div> })
    click('Add to lesson')
    expect(props.onAddToLesson).toHaveBeenCalled()
    expect(host.querySelector('.lesson-strip')!.textContent).toBe('Step 1 of 2')
    render({ canAddToLesson: true, mapTitle: 'Acts 13', front: 'map', map: <div className="the-map" /> })
    expect(host.querySelector('.reading-tabs')!.textContent).toContain('Add to lesson')
  })

  it('offers the verse audio items for the verse right-clicked', () => {
    const onPlay = vi.fn()
    const verseAudioMenu = vi.fn(() => ({
      verse: 10, fixed: false, canMark: false,
      onPlay, onMark: vi.fn(), onEarlier: vi.fn(), onLater: vi.fn(), onAutomatic: vi.fn(),
    }))
    render({ verseAudioMenu })
    act(() =>
      void host.querySelector('[data-verse-key="43.3.10"] span')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    )
    expect(verseAudioMenu).toHaveBeenCalledWith({ bookId: 43, chapter: 3, verse: 10 })
    click('Play from verse 10')
    expect(onPlay).toHaveBeenCalled()
  })

  it('offers no verse audio items for a right-click outside a verse', () => {
    const verseAudioMenu = vi.fn(() => null)
    render({ verseAudioMenu })
    act(() => void host.querySelector('.reading-pane__scroll')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    expect(verseAudioMenu).not.toHaveBeenCalled()
    expect(host.textContent).not.toContain('Play from verse')
  })
})
