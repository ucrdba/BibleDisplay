// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CrossRefsPanel } from '../../src/renderer/src/control/CrossRefsPanel'
import type { CrossRefsView } from '../../src/renderer/src/control/useCrossRefs'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { VerseRef } from '../../src/shared/pickerSelection'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn()
const onAdd = vi.fn()
const retry = vi.fn()

const J316: VerseRef = { bookId: 43, chapter: 3, verse: 16 }
const ref = (chapter: number, verse: number, endVerse = verse): CrossRef => ({
  target: { bookId: 45, startChapter: chapter, startVerse: verse, endChapter: chapter, endVerse },
  text: `Text of Romans ${chapter}:${verse}`,
})
const MANY = Array.from({ length: 23 }, (_, i) => ref(5, i + 1))

function render(verse: VerseRef | null, view: Partial<CrossRefsView>, showAdd = true) {
  act(() =>
    root.render(<CrossRefsPanel key={verse ? `${verse.bookId}.${verse.chapter}.${verse.verse}` : 'none'} verse={verse} view={{ status: 'ready', refs: [], retry, ...view }} showAdd={showAdd} onOpen={onOpen} onAdd={onAdd} />),
  )
}
const rows = () => [...host.querySelectorAll('.crossrefs__item')]
const button = (label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label)
const click = (el: Element | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  for (const f of [onOpen, onAdd, retry]) f.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('CrossRefsPanel', () => {
  it('lists the first 10 with their text, then all of them, then 10 again', () => {
    render(J316, { refs: MANY })
    expect(host.querySelector('.crossrefs__title')!.textContent).toBe('Cross-references: John 3:16')
    expect(rows()).toHaveLength(10)
    expect(rows()[0].querySelector('.crossrefs__ref')!.textContent).toBe('Romans 5:1')
    expect(rows()[0].querySelector('.crossrefs__text')!.textContent).toBe('Text of Romans 5:1')
    expect(rows()[0].querySelector<HTMLElement>('.crossrefs__open')!.title).toBe('Text of Romans 5:1')
    click(button('Show all (23)'))
    expect(rows()).toHaveLength(23)
    click(button('Show fewer'))
    expect(rows()).toHaveLength(10)
  })

  it('goes back to 10 when the verse changes', () => {
    render(J316, { refs: MANY })
    click(button('Show all (23)'))
    render({ bookId: 43, chapter: 3, verse: 17 }, { refs: MANY })
    expect(rows()).toHaveLength(10)
  })

  it('opens a reference or adds it to the selection', () => {
    render(J316, { refs: [ref(5, 8), ref(8, 32, 33)] })
    click(rows()[1].querySelector('.crossrefs__open')!)
    expect(onOpen).toHaveBeenCalledWith(ref(8, 32, 33).target)
    click(button('Add Romans 8:32-33 to the selection'))
    expect(onAdd).toHaveBeenCalledWith(ref(8, 32, 33).target)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('opens with Enter, but not at the end of a drag to select its text', () => {
    render(J316, { refs: [ref(5, 8)] })
    const row = rows()[0].querySelector('.crossrefs__open')!
    const mouse = (type: string, clientX: number) => act(() => void row.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX })))
    window.getSelection()!.selectAllChildren(row)
    mouse('mousedown', 10)
    mouse('click', 60)
    expect(onOpen).not.toHaveBeenCalled()
    // Still selected, as after Copy all: a plain click opens it.
    mouse('mousedown', 10)
    mouse('click', 10)
    expect(onOpen).toHaveBeenCalledTimes(1)
    onOpen.mockClear()
    window.getSelection()!.removeAllRanges()
    act(() => void row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('hides + when a click already adds', () => {
    render(J316, { refs: [ref(5, 8)] }, false)
    expect(host.querySelector('.crossrefs__add')).toBeNull()
  })

  it('says what to do, or why there is nothing', () => {
    render(null, { status: 'none' })
    expect(host.textContent).toContain('Click a verse number to see its cross-references.')
    render({ bookId: 64, chapter: 1, verse: 14 }, { status: 'ready', refs: [] })
    expect(host.textContent).toContain('No cross-references for 3 John 1:14.')
    render(J316, { status: 'missing' })
    expect(host.textContent).toContain("Cross-references aren't available in this copy.")
    render(J316, { status: 'error' })
    expect(host.textContent).toContain("Couldn't load cross-references.")
    click(button('Retry'))
    expect(retry).toHaveBeenCalled()
  })

  it('credits OpenBible.info', () => {
    render(J316, { refs: [ref(5, 8)] })
    const credit = host.querySelector<HTMLElement>('.crossrefs__credit')!
    expect(credit.textContent).toBe('Cross references: OpenBible.info (CC BY)')
    expect(credit.title).toBe('https://www.openbible.info/labs/cross-references/')
  })
})
