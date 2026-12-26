// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotesPanel, type NotesView } from '../../src/renderer/src/control/NotesPanel'
import { useNotes, type Notes } from '../../src/renderer/src/control/useNotes'
import { createIndex } from '../../src/shared/bibleIndex'
import { COUNTS, fakeControlApi } from '../helpers/fakeControlApi'
import { settle } from '../helpers/renderHook'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_20 = { ...V16, startVerse: 1, endVerse: 20 }
const at16 = { bookId: 43, chapter: 3, verse: 16 }
let root: Root
let host: HTMLElement
let notes: Notes
const onOpen = vi.fn()
const onView = vi.fn()

async function open(o: { verse?: typeof at16 | null; view?: NotesView; api?: object } = {}) {
  const api = fakeControlApi(o.api)
  function Host() {
    notes = useNotes()
    const verse = o.verse === undefined ? at16 : o.verse
    return <NotesPanel verse={verse} view={o.view ?? 'verse'} onView={onView} notes={notes} index={createIndex(COUNTS)} onAdd={() => notes.start(P1_20)} onOpen={onOpen} />
  }
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await settle(() => root.render(<Host />))
  return api
}
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})
const text = () => host.textContent ?? ''
const box = () => host.querySelector('textarea')
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent === label)
const click = (el: Element | null | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const typeIn = (el: HTMLTextAreaElement | HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
const add = (t: string, span = V16) => act(() => (notes.start(span), notes.type(t), void notes.finish()))
const key = (k: string) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
  const seen = vi.fn()
  window.addEventListener('keydown', seen)
  act(() => void box()!.dispatchEvent(e))
  window.removeEventListener('keydown', seen)
  return seen.mock.calls.length > 0
}

describe('NotesPanel', () => {
  it('asks for a verse, then says there are none', async () => {
    await open({ verse: null })
    expect(text()).toContain('Click a verse to see its notes.')
    act(() => root.unmount())
    await open()
    expect(text()).toContain('No notes on John 3:16.')
  })
  it('writes a note on the passage, or only the verse', async () => {
    await open()
    click(button('Add note'))
    expect(document.activeElement).toBe(box())
    expect(host.querySelector('.notes__draft')!.textContent).toContain('John 3:1-20')
    typeIn(box()!, 'hello')
    click(button('Only John 3:16'))
    expect(button('Only John 3:16')).toBeUndefined()
    expect(key('Escape')).toBe(false)
    expect(box()).toBeNull()
    expect(host.querySelector('.notes__passage')!.textContent).toBe('John 3:16')
    expect(host.querySelector('.notes__text')!.textContent).toBe('hello')
  })
  it('keeps the page keys to itself and lets a click elsewhere finish', async () => {
    await open()
    click(button('Add note'))
    typeIn(box()!, 'x')
    expect([key('PageDown'), key('PageUp')]).toEqual([false, false])
    act(() => box()!.blur())
    expect(box()).toBeNull()
    expect(notes.list).toHaveLength(1)
  })
  it('changes a note when its text is clicked, and opens a reference without changing it', async () => {
    await open()
    add('see Romans 5:8 <b>now</b>')
    expect(host.querySelector('b')).toBeNull()
    click(host.querySelector('.notes__ref'))
    expect(onOpen).toHaveBeenCalledWith([expect.objectContaining({ bookId: 45, startChapter: 5, startVerse: 8 })])
    expect(box()).toBeNull()
    click(host.querySelector('.notes__text'))
    expect(box()!.value).toBe('see Romans 5:8 <b>now</b>')
  })
  it('deletes with Undo', async () => {
    await open()
    add('mine')
    click(button('Delete'))
    expect(text()).toContain('Note deleted')
    click(button('Undo'))
    expect(host.querySelector('.notes__text')!.textContent).toBe('mine')
  })
  it('says when a note could not be saved, and tries again', async () => {
    const api = await open()
    const real = api.saveNote.getMockImplementation()!
    api.saveNote.mockImplementation(() => null)
    add('precious')
    expect(text()).toContain('Could not save this note')
    expect(box()!.value).toBe('precious')
    api.saveNote.mockImplementation(real)
    click(button('Try again'))
    expect(text()).not.toContain('Could not save this note')
  })
  it('lists and searches all notes, and keeps the one being changed', async () => {
    await open({ view: 'all', verse: null })
    add('grace', { ...V16, bookId: 45 })
    add('love')
    expect(text()).toContain('2 notes')
    typeIn(host.querySelector('input')!, 'GRACE')
    expect(text()).toContain('1 of 2 notes')
    click(host.querySelector('.notes__text'))
    typeIn(box()!, 'changed')
    expect(box()).not.toBeNull()
    for (const label of ['Save all notes…', 'Bring in notes…', 'Automatic copies']) expect(button(label)).toBeDefined()
  })
})
