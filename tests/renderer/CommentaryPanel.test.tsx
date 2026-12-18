// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommentaryPanel } from '../../src/renderer/src/control/CommentaryPanel'
import type { CommentaryView } from '../../src/renderer/src/control/useCommentary'
import type { CommentaryNote } from '../../src/shared/commentary'

let root: Root
let host: HTMLDivElement
const onWork = vi.fn()
const retry = vi.fn()
const JOHN_3_16 = { bookId: 43, chapter: 3, verse: 16 }
const NOTE: CommentaryNote = {
  range: { bookId: 43, startChapter: 3, startVerse: 14, endChapter: 3, endVerse: 16 },
  text: '**14-16. As Moses--**lifted *up*\n\nSecond paragraph.',
}
const view = (v: Partial<CommentaryView>): CommentaryView => ({ status: 'ready', notes: [], retry, ...v })

function render(verse: typeof JOHN_3_16 | null, v: CommentaryView, work: 'jfb' | 'mhc' = 'jfb') {
  act(() => root.render(<CommentaryPanel verse={verse} work={work} onWork={onWork} view={v} />))
}
const text = () => host.textContent ?? ''
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onWork.mockClear()
  retry.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('CommentaryPanel', () => {
  it('asks for a verse first', () => {
    render(null, view({ status: 'none' }))
    expect(text()).toContain('Click a verse to see its commentary.')
  })

  it('shows each note with its verses, paragraphs, bold and italics, and the credit', () => {
    render(JOHN_3_16, view({ notes: [NOTE] }))
    expect(host.querySelector('h4')!.textContent).toBe('Commentary · John 3:16')
    expect(host.querySelector('h5')!.textContent).toBe('John 3:14-16')
    const paragraphs = [...host.querySelectorAll('.commentary__note p')]
    expect(paragraphs.map(p => p.textContent)).toEqual(['14-16. As Moses--lifted up', 'Second paragraph.'])
    expect(paragraphs[0].querySelector('strong')!.textContent).toBe('14-16. As Moses--')
    expect(paragraphs[0].querySelector('em')!.textContent).toBe('up')
    expect(text()).toContain('Jamieson, Fausset and Brown, 1871 · public domain')
  })

  it('switches between JFB and Matthew Henry', () => {
    render(JOHN_3_16, view({ notes: [NOTE] }), 'mhc')
    expect(button('Matthew Henry').getAttribute('aria-pressed')).toBe('true')
    expect(button('JFB').getAttribute('aria-pressed')).toBe('false')
    expect(text()).toContain('Matthew Henry, Concise Commentary, 1706–1721 · public domain')
    act(() => button('JFB').click())
    expect(onWork).toHaveBeenCalledWith('jfb')
  })

  it('says when there is no note, no commentary, or an error', () => {
    render(JOHN_3_16, view({ notes: [] }))
    expect(text()).toContain('No note on this verse.')
    render(JOHN_3_16, view({ status: 'missing' }))
    expect(text()).toContain('No commentary is installed.')
    render(JOHN_3_16, view({ status: 'error' }))
    expect(text()).toContain("Couldn't load the commentary.")
    act(() => button('Retry').click())
    expect(retry).toHaveBeenCalled()
  })
})
