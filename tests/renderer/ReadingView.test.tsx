// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadingView } from '../../src/renderer/src/control/ReadingView'
import { pointToVerseOffset } from '../../src/renderer/src/control/selection'
import type { Passage } from '../../src/shared/pickerSelection'
import { DEFAULT_STUDY_PREFS, type ReadingText } from '../../src/shared/studyPrefs'
import { highlightInk } from '../../src/shared/theme'
import type { DisplayGroup, VerseData } from '../../src/shared/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const verse = (chapter: number, n: number, patch: Partial<VerseData> = {}): VerseData => ({
  bookId: 43, chapter, verse: n, text: 'For God so loved the world', redLetter: [], highlights: [], ...patch,
})
const group = (...verses: VerseData[]): DisplayGroup => ({ label: 'John 3', verses })
const JOHN_3_16: Passage = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16, whole: false }

let root: Root | null = null
let host: HTMLElement
const onNumber = vi.fn()

function render(groups: DisplayGroup[], { marked = [], text = {}, headings = false }: { marked?: Passage[]; text?: Partial<ReadingText>; headings?: boolean } = {}) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      <ReadingView groups={groups} text={{ ...DEFAULT_STUDY_PREFS.text, ...text }} theme="light" marked={marked} headings={headings} onVerseNumber={onNumber} />,
    ),
  )
}

afterEach(() => {
  act(() => root?.unmount())
  onNumber.mockClear()
})

const rgbOf = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

describe('ReadingView', () => {
  it('marks only the selected verses', () => {
    render([group(verse(3, 15), verse(3, 16))], { marked: [JOHN_3_16] })
    expect([...host.querySelectorAll('.is-selected [data-verse-key]')].map(e => e.getAttribute('data-verse-key'))).toEqual(['43.3.16'])
  })

  it('draws bold and underlined words, with a color or without, and keeps red letters red', () => {
    render([group(verse(3, 16, {
      redLetter: [{ start: 0, end: 26 }], highlights: [{ id: 1, start: 4, end: 7, color: '#ffd84a' }],
      marks: [{ start: 4, end: 10, kind: 'bold' }, { start: 8, end: 10, kind: 'underline' }],
    }))])
    const parts = [...host.querySelectorAll<HTMLElement>('[data-verse-key="43.3.16"] span')].map(s => [s.textContent, s.className, s.style.background !== ''])
    expect(parts).toEqual([
      ['For ', 'reading__red', false],
      ['God', 'reading__red word-bold', true],
      [' ', 'reading__red word-bold', false],
      ['so', 'reading__red word-bold word-underline', false],
      [' loved the world', 'reading__red', false],
    ])
  })

  it('draws a highlight in the letters, in a shade that can be read, and behind them, over red letters too', () => {
    render([group(verse(3, 16, { redLetter: [{ start: 0, end: 26 }], highlights: [{ id: 1, start: 4, end: 7, color: '#ffd84a' }] }))])
    const god = [...host.querySelectorAll<HTMLElement>('[data-offset]')].find(e => e.textContent === 'God')!
    expect(god.className).toBe('reading__red')
    expect(god.style.background).toContain('rgba(255, 216, 74')
    expect(god.style.color).toBe(rgbOf(highlightInk('#ffd84a', 'light')!))
    expect(host.querySelector('[data-verse-key]')!.textContent).toBe('For God so loved the world')
    // White cannot be read on the white page: the letters stay as they are.
    render([group(verse(3, 16, { highlights: [{ id: 1, start: 4, end: 7, color: '#ffffff' }] }))])
    expect([...host.querySelectorAll<HTMLElement>('[data-offset]')].find(e => e.textContent === 'God')!.style.color).toBe('')
  })

  it('reports clicks on verse numbers with Ctrl and Shift', () => {
    render([group(verse(3, 16))])
    const number = host.querySelector<HTMLElement>('[data-number="43.3.16"]')!
    act(() => void number.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    expect(onNumber).toHaveBeenCalledWith({ bookId: 43, chapter: 3, verse: 16 }, { ctrl: true, shift: false })
  })

  it('works with the existing word lookup', () => {
    render([group(verse(3, 16, { redLetter: [{ start: 0, end: 7 }] }))])
    const second = host.querySelector('[data-offset="7"]')!.firstChild!
    expect(pointToVerseOffset(host, second, 4)).toEqual({ bookId: 43, chapter: 3, verse: 16, offset: 11 })
  })

  it('follows the text settings', () => {
    render([group(verse(3, 16))], { text: { numbers: false, layout: 'paragraph', size: 30 } })
    expect(host.querySelector('[data-number]')).toBeNull()
    expect(host.querySelector('.reading__body--paragraph')).not.toBeNull()
    expect(host.querySelector<HTMLElement>('.reading')!.style.fontSize).toBe('30px')
  })

  it('shows headings, and the chapter where a passage crosses into a new one', () => {
    render([group(verse(2, 25), verse(3, 1))], { headings: true })
    expect(host.querySelector('h3')!.textContent).toBe('John 3')
    expect([...host.querySelectorAll('[data-number]')].map(e => e.textContent)).toEqual(['25', '3:1'])
  })
})

describe('note marks', () => {
  it('marks the verse where a note starts, with or without numbers, and adds nothing to the text', () => {
    const onNote = vi.fn()
    for (const numbers of [true, false]) {
      host = document.createElement('div')
      document.body.replaceChildren(host)
      root = createRoot(host)
      act(() =>
        root!.render(
          <ReadingView groups={[group(verse(3, 16), verse(3, 17))]} text={{ ...DEFAULT_STUDY_PREFS.text, numbers }} theme="light" marked={[]}
            headings={false} onVerseNumber={onNumber} notes={new Map([['43.3.16', 2]])} onNote={onNote} />,
        ),
      )
      const marks = host.querySelectorAll<HTMLButtonElement>('.reading__note')
      expect(marks).toHaveLength(1)
      expect([marks[0].title, marks[0].textContent]).toEqual(['2 notes', ''])
      act(() => marks[0].click())
      expect(onNote).toHaveBeenLastCalledWith({ bookId: 43, chapter: 3, verse: 16 })
      act(() => root!.unmount())
    }
    root = null
    expect(onNumber).not.toHaveBeenCalled()
  })
})
