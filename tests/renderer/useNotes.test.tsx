// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SAVE_AFTER_MS, useNotes } from '../../src/renderer/src/control/useNotes'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { renderHook, settle } from '../helpers/renderHook'

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const P1_20 = { ...V16, startVerse: 1, endVerse: 20 }
let hook: ReturnType<typeof renderHook<ReturnType<typeof useNotes>>>
async function open(overrides = {}) {
  const api = fakeControlApi(overrides)
  hook = renderHook(useNotes)
  await settle()
  return api
}
const texts = () => hook.current.list.map(n => n.text)
const write = (text: string, span = V16) => act(() => (hook.current.start(span), hook.current.type(text)))
afterEach(() => {
  vi.useRealTimers()
  hook.unmount()
})

describe('useNotes', () => {
  it('saves half a second after typing pauses, once, and keeps the box open', async () => {
    const api = await open()
    vi.useFakeTimers()
    write('a')
    act(() => void vi.advanceTimersByTime(SAVE_AFTER_MS - 1))
    act(() => hook.current.type('ab'))
    act(() => void vi.advanceTimersByTime(SAVE_AFTER_MS - 1))
    expect(api.saveNote).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(api.saveNote.mock.calls).toEqual([[null, V16, 'ab']])
    expect(hook.current.draft).toMatchObject({ id: 1, text: 'ab', fresh: true })
    act(() => hook.current.type('abc'))
    act(() => void hook.current.finish())
    expect(api.saveNote).toHaveBeenLastCalledWith(1, V16, 'abc')
    expect(hook.current.draft).toBeNull()
    expect(texts()).toEqual(['abc'])
  })
  it('saves as the window closes', async () => {
    const api = await open()
    write('typed just now')
    act(() => void window.dispatchEvent(new Event('beforeunload')))
    expect(api.saveNote).toHaveBeenCalledWith(null, V16, 'typed just now')
  })
  it('drops an empty new note, and does not save an unchanged one again', async () => {
    const api = await open()
    write('  ')
    act(() => void hook.current.finish())
    expect(hook.current.draft).toBeNull()
    expect(api.saveNote).not.toHaveBeenCalled()
    write('a')
    act(() => void hook.current.finish())
    act(() => hook.current.edit(hook.current.list[0]))
    act(() => void hook.current.finish())
    expect(api.saveNote).toHaveBeenCalledTimes(1)
  })
  it('counts an emptied note as deleted, and Undo brings back all it said', async () => {
    const api = await open()
    write('all of it')
    act(() => void hook.current.finish())
    act(() => hook.current.edit(hook.current.list[0]))
    act(() => (hook.current.type('al'), void hook.current.save()))
    act(() => (hook.current.type(''), void hook.current.finish()))
    expect(texts()).toEqual([])
    act(() => hook.current.undo())
    expect(texts()).toEqual(['all of it'])
    expect(api.restoreNote).toHaveBeenCalledTimes(1)
    expect(hook.current.deleted).toBeNull()
  })
  it('keeps the text when saving fails, and starts nothing over it', async () => {
    let works = false
    const api = await open()
    const real = api.saveNote.getMockImplementation()!
    api.saveNote.mockImplementation((...a) => (works ? real(...a) : null))
    write('precious')
    act(() => void hook.current.finish())
    act(() => hook.current.start(P1_20))
    expect(hook.current.draft).toMatchObject({ text: 'precious', span: V16, failed: true })
    works = true
    act(() => void hook.current.finish())
    expect(texts()).toEqual(['precious'])
    expect(hook.current.draft).toBeNull()
  })
  it('deletes a note being written, with Undo', async () => {
    await open()
    write('half a thought')
    act(() => hook.current.remove(null))
    expect([hook.current.draft, texts()]).toEqual([null, []])
    act(() => hook.current.undo())
    expect(texts()).toEqual(['half a thought'])
  })
  it('narrows a new note to one verse, also after it was saved', async () => {
    await open()
    write('x', P1_20)
    act(() => void hook.current.save())
    act(() => (hook.current.narrow(V16), void hook.current.finish()))
    expect(hook.current.list).toHaveLength(1)
    expect(hook.current.list[0].span).toEqual(V16)
  })
  it('saves what is being typed before writing or reading a file, and reloads', async () => {
    const api = await open({ bringInNotes: async () => ({ kind: 'ok', added: 2, already: 1, unreadable: [] }) })
    write('gone')
    act(() => hook.current.remove(null))
    write('a')
    await settle(() => hook.current.saveFile())
    expect(api.saveNote.mock.invocationCallOrder[0]).toBeLessThan(api.saveNotesFile.mock.invocationCallOrder[0])
    await settle(() => hook.current.bringIn())
    expect(hook.current.notice).toBe('Added 2 notes. 1 was already here.')
    // The deleted note may be back from the file; Undo would make it two.
    expect(hook.current.deleted).toBeNull()
    expect(api.getNotes).toHaveBeenCalledTimes(2)
  })
  it('says when the notes could not be read', async () => {
    let works = false
    await open({ getNotes: async () => (works ? [] : Promise.reject(new Error('no'))) })
    expect(hook.current.status).toBe('error')
    works = true
    await settle(() => hook.current.load())
    expect(hook.current.status).toBe('ready')
  })
})
