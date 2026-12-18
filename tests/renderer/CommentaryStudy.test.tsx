// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CommentaryNote, CommentaryWork } from '../../src/shared/commentary'
import type { VerseRef } from '../../src/shared/pickerSelection'
import { button, click, closeStudyWindow, find, openStudyWindow, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const notesFor = async (work: CommentaryWork, v: VerseRef): Promise<CommentaryNote[]> =>
  v.bookId === 43 && v.chapter === 3 && v.verse === 16
    ? [{ range: { bookId: 43, startChapter: 3, startVerse: work === 'jfb' ? 14 : 1, endChapter: 3, endVerse: work === 'jfb' ? 16 : 21 }, text: `${work} note` }]
    : []
const panel = () => find('section[aria-label="Commentary"]')!
const verseNumber = (key: string) => find(`.reading [data-number="${key}"]`)

describe('the Commentary section in the study window', () => {
  it('follows the verse number you click, and switches commentaries', async () => {
    const api = await openStudyWindow({ getCommentary: vi.fn(notesFor) })
    expect(panel().textContent).toContain('Click a verse to see its commentary.')
    await show('John 3')
    await click(verseNumber('43.3.16'))
    expect(api.getCommentary).toHaveBeenLastCalledWith('jfb', { bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('John 3:14-16')
    await click(button('Matthew Henry'))
    expect(api.getCommentary).toHaveBeenLastCalledWith('mhc', { bookId: 43, chapter: 3, verse: 16 })
    expect(panel().textContent).toContain('John 3:1-21')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ commentary: 'mhc' }))
  })

  it('gives the section the class that bounds its notes', async () => {
    await openStudyWindow({ getCommentary: vi.fn(notesFor) })
    expect(panel().classList.contains('section--commentary')).toBe(true)
  })

  it('opens a link for the chapter of the clicked verse', async () => {
    const api = await openStudyWindow({ getCommentary: vi.fn(notesFor) })
    await show('John 3')
    await click(verseNumber('43.3.16'))
    await click(button('Guzik (Enduring Word) ↗'))
    expect(api.openLink).toHaveBeenCalledWith('guzik', { bookId: 43, chapter: 3 })
  })
})
