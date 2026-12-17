// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow, press } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const hit = { bookId: 19, chapter: 23, verse: 2, text: 'still waters', marks: [] }
  const state = { status: 'done', total: 1, hits: [hit], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const VIDEOS = [{ id: '13-lessons-teach', number: 13, title: 'Lessons 3: teaching from a lesson', seconds: 121, topics: ['lessons' as const] }]

describe('videos in Help', () => {
  it('plays a video over Help; shortcuts do nothing meanwhile; Esc closes the video, then Help', async () => {
    const api = await openStudyWindow({ getVideoCatalog: vi.fn(async () => VIDEOS) })
    await click(button('? Help'))
    await settle()
    const play = [...document.querySelectorAll<HTMLButtonElement>('.help-videos button')].find(b => b.textContent?.includes('Lessons 3'))
    await click(play)
    expect(find('video')?.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
    const presentCalls = vi.mocked(api.present).mock.calls.length
    await press('b')
    await press('n')
    await press('PageDown')
    expect(vi.mocked(api.present).mock.calls.length).toBe(presentCalls)
    await press('Escape')
    expect(find('video')).toBeNull()
    expect(find('.help-panel')).not.toBeNull()
    await press('Escape')
    expect(find('.help-panel')).toBeNull()
  })

  it('plays from a Watch how link', async () => {
    await openStudyWindow({ getVideoCatalog: vi.fn(async () => VIDEOS) })
    await click(button('? Help'))
    await settle()
    await click(document.querySelector<HTMLElement>('[aria-label="Watch how: Lessons 3: teaching from a lesson"]'))
    expect(find('video')?.getAttribute('src')).toBe('app-video://local/13-lessons-teach.mp4')
  })
})
