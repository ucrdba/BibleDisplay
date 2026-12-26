// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VerseNote } from '../../src/shared/notes'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const V16 = { bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }
const saved = (text: string): VerseNote => ({ id: 7, span: V16, text, createdAt: '', changedAt: '' })
const section = () => find('section[aria-label="Notes"]')!
const box = () => section().querySelector('textarea')
const number = (v: number) => find(`.reading [data-number="43.3.${v}"]`)
const typeNote = (value: string) =>
  settle(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box(), value)
    box()!.dispatchEvent(new Event('input', { bubbles: true }))
  })
const addNoteOn = async (v: number) => {
  await settle(() => find(`[data-verse-key="43.3.${v}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
  await click(all('[role="menuitem"]').find(b => b.textContent === 'Add note…'))
}

describe('notes in the study window', () => {
  it('right-click opens the folded section with the box ready, on the selected passage', async () => {
    const api = await openStudyWindow()
    await show('jn 3:14-18')
    expect(section().querySelector('.section__body')).toBeNull()
    await addNoteOn(16)
    expect(document.activeElement).toBe(box())
    expect(section().textContent).toContain('John 3:14-18')
    await typeNote('mine')
    await press('Escape', {}, box()!)
    expect(api.saveNote).toHaveBeenLastCalledWith(null, { ...V16, startVerse: 14, endVerse: 18 }, 'mine')
    // Esc finished the note and did nothing else.
    expect(passages()).toEqual(['John 3:14-18'])
    expect(all('.reading__note')).toHaveLength(1)
  })
  it('uses the verse alone when it is not in the selection', async () => {
    await openStudyWindow()
    await show('jn 3:14')
    await addNoteOn(20)
    expect(section().textContent).toContain('John 3:20')
  })
  it('saves at once when another verse is clicked, or the section folds', async () => {
    const api = await openStudyWindow()
    await show('jn 3:16')
    await addNoteOn(16)
    await typeNote('one')
    await click(number(20))
    expect(api.saveNote).toHaveBeenLastCalledWith(null, V16, 'one')
    expect(box()).toBeNull()
    await addNoteOn(20)
    await typeNote('two')
    await click(section().querySelector<HTMLElement>('.section__head button'))
    expect(api.saveNote).toHaveBeenLastCalledWith(null, { ...V16, startVerse: 20, endVerse: 20 }, 'two')
  })
  it('✎ shows the note and leaves the selection alone', async () => {
    await openStudyWindow({ getNotes: async () => [saved('see Romans 5:8')] })
    await show('jn 3:14')
    await click(find('.reading__note'))
    expect(section().textContent).toContain('see Romans 5:8')
    expect(passages()).toEqual(['John 3:14'])
  })
  it.each([['show', ['Romans 5:8']], ['add', ['John 3:14', 'Romans 5:8']]] as const)('a reference follows the setting: %s', async (crossRef, expected) => {
    await openStudyWindow({
      getNotes: async () => [saved('see Romans 5:8')],
      getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, clicks: { ...DEFAULT_STUDY_PREFS.clicks, crossRef } }),
    })
    await show('jn 3:14')
    await click(find('.reading__note'))
    await click(find('.notes__ref'))
    expect(passages()).toEqual(expected)
    expect(section().textContent).toContain('Notes · John 3:16')
  })
  it('never gives the display a note', async () => {
    const api = await openStudyWindow({ getNotes: async () => [saved('SECRET')] })
    await show('jn 3:16')
    await click(button('Present ▶'))
    await settle()
    expect(api.present).toHaveBeenCalled()
    expect(JSON.stringify(api.present.mock.calls)).not.toContain('SECRET')
  })
})
