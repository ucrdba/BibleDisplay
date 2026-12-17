// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeptLesson } from '../../src/shared/lesson'
import { all, button, click, closeStudyWindow, find, openStudyWindow } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

// The Lists section starts folded; these tests need it open.
const OPEN = { getPanelCollapsed: vi.fn(async () => false) }

const KEPT: KeptLesson = {
  lesson: { title: 'Psalms', opening: '', steps: [{ kind: 'passage', text: 'ps 23', note: 'Read slowly.' }, { kind: 'passage', text: 'ps 999', note: '' }] },
  path: null,
  dirty: false,
}

describe('the Lesson tab', () => {
  it('replaces Imported and shows the kept lesson with problems marked', async () => {
    await openStudyWindow({ ...OPEN, getLesson: vi.fn(async () => KEPT) })
    const tabs = all('.list-tab').map(t => t.textContent)
    expect(tabs).toEqual(['Lesson', 'Recent'])
    expect(find('.lesson')!.textContent).toContain('Psalms')
    expect(find('.lesson')!.textContent).toContain('Psalms 23')
    expect(all('.lesson .warn')).toHaveLength(1)
  })

  it('saves each change to the kept lesson', async () => {
    const api = await openStudyWindow({ ...OPEN, getLesson: vi.fn(async () => KEPT) })
    await click(all('.lesson-step__open')[1], { ctrlKey: true })
    await settle(() => find('.lesson__steps')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })))
    expect(api.setLesson).toHaveBeenLastCalledWith(expect.objectContaining({ dirty: true, lesson: expect.objectContaining({ steps: [KEPT.lesson.steps[0]] }) }))
  })

  it('opens a lesson file', async () => {
    const api = await openStudyWindow({
      ...OPEN,
      openLessonFile: vi.fn(async () => ({ kind: 'ok' as const, path: 'C:\\Jonah.txt', text: 'jonah 1:1' })),
    })
    await click(button('Open…'))
    expect(api.openLessonFile).toHaveBeenCalled()
    expect(find('.lesson')!.textContent).toContain('Jonah')
  })
})
