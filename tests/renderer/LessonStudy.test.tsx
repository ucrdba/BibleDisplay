// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson } from '../../src/shared/lesson'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState, RefGroup } from '../../src/shared/types'
import { fakeGroups } from '../helpers/fakeControlApi'
import { EXODUS } from '../helpers/fakeMaps'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show } from '../helpers/studyWindow'
import { settle } from '../helpers/renderHook'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

// The My Work section starts folded; these tests need it open.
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
    expect(tabs).toEqual(['Lesson', 'Recent', 'Plan', 'Memory'])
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

const LESSON: KeptLesson = {
  lesson: {
    title: 'Mixed',
    opening: '',
    steps: [
      { kind: 'passage', text: 'ps 23', note: 'Read slowly.' },
      { kind: 'map', name: EXODUS.title, view: { cx: 0.4, cy: 0.5, w: 0.2, h: 0.2 }, note: 'Trace the route.' },
      { kind: 'passage', text: 'ps 999', note: '' },
    ],
  },
  path: null,
  dirty: false,
}
type Api = Awaited<ReturnType<typeof openStudyWindow>>
const lastSent = (api: Api) => api.present.mock.lastCall?.[0] as DisplayState | undefined
// The verse box takes the focus when the window opens; N and P are typed there, so it is left first.
const leaveVerseBox = () => (document.activeElement as HTMLElement).blur()

async function presentLesson(follow: boolean, overrides: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getMapCatalog: vi.fn(async () => [EXODUS]),
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, follow })),
    ...overrides,
  })
  await click(button('Present ▶'))
  api.present.mockClear()
  leaveVerseBox()
  return api
}

describe('teaching from a lesson', () => {
  it('N goes to step 1, selects it and sends it even with Follow off, and shows the note strip', async () => {
    const api = await presentLesson(false)
    await press('n')
    await settle()
    expect(lastSent(api)?.groups.map(g => g.label)).toEqual(['Psalms 23'])
    expect(find('.lesson-strip')!.textContent).toContain('Step 1 of 3')
    expect(find('.lesson-strip')!.textContent).toContain('Read slowly.')
    expect(api.addRecent).not.toHaveBeenCalled()
  })

  it('a map step opens the map at its view and sends it', async () => {
    const api = await presentLesson(false)
    await press('n')
    await press('n')
    await settle()
    expect(lastSent(api)?.map).toMatchObject({ id: EXODUS.id })
    expect(find('.reading-tabs')!.textContent).toContain(EXODUS.title)
  })

  it('a passage still loading does not cover the step after it on the display', async () => {
    const wait = (ms: number) => act(async () => void (await new Promise(r => setTimeout(r, ms))))
    const api = await presentLesson(false, {
      loadGroups: vi.fn(async (groups: RefGroup[]) => {
        await new Promise(r => setTimeout(r, 50))
        return fakeGroups(groups)
      }),
    })
    await press('n')
    await press('n')
    await wait(120)
    expect(lastSent(api)?.map).toMatchObject({ id: EXODUS.id })
  })

  it('with Follow on, a passage still loading neither brings the text forward nor reaches the display after a map step', async () => {
    const wait = (ms: number) => act(async () => void (await new Promise(r => setTimeout(r, ms))))
    const api = await presentLesson(true, {
      loadGroups: vi.fn(async (groups: RefGroup[]) => {
        await new Promise(r => setTimeout(r, 50))
        return fakeGroups(groups)
      }),
    })
    // The map is in front when the passage step starts, so bringing the text forward would change something.
    await press('n')
    await press('n')
    await wait(120)
    await press('p')
    await press('n')
    await wait(120)
    const front = all('.reading-tabs [role="tab"]').find(t => t.getAttribute('aria-selected') === 'true')
    expect(front!.textContent).toContain(EXODUS.title)
    expect(lastSent(api)?.map).toMatchObject({ id: EXODUS.id })
  })

  it('clicking a step while presenting sends it', async () => {
    const api = await presentLesson(false, OPEN)
    await click(all('.lesson-step__open')[0])
    await settle()
    expect(lastSent(api)?.groups.map(g => g.label)).toEqual(['Psalms 23'])
  })

  it('while presenting, Esc clears without going into the verse box, so N still steps', async () => {
    const api = await presentLesson(false)
    await press('Escape')
    await press('n')
    await settle()
    expect(lastSent(api)?.groups.map(g => g.label)).toEqual(['Psalms 23'])
  })

  it('while presenting, Esc twice goes into the verse box; another key in between does not', async () => {
    await presentLesson(false)
    await press('Escape')
    await press('ArrowDown')
    await press('Escape')
    expect(document.activeElement?.classList.contains('ref-input__input')).toBe(false)
    await press('Escape')
    expect(document.activeElement?.classList.contains('ref-input__input')).toBe(true)
  })

  it('a step with a problem sends nothing and shows the problem', async () => {
    const api = await presentLesson(false)
    await press('n')
    await press('n')
    await settle()
    api.present.mockClear()
    await press('n')
    await settle()
    expect(api.present).not.toHaveBeenCalled()
    expect(find('.lesson-strip')!.textContent).toContain('⚠')
    expect(find('.lesson-strip')!.textContent).toContain('End of lesson')
  })

  it('not presenting, a step opens but nothing is sent', async () => {
    const api = await openStudyWindow({ getLesson: vi.fn(async () => LESSON), getMapCatalog: vi.fn(async () => [EXODUS]) })
    leaveVerseBox()
    await press('n')
    await settle()
    expect(api.present).not.toHaveBeenCalled()
    expect(find('.lesson-strip')!.textContent).toContain('Step 1 of 3')
    expect(find('.reading-pane__title')!.textContent).toContain('Psalms 23')
  })

  it('Page Down steps while presenting, and does not step when not presenting', async () => {
    const api = await presentLesson(false)
    await press('PageDown')
    await settle()
    expect(lastSent(api)?.groups.map(g => g.label)).toEqual(['Psalms 23'])
    closeStudyWindow()
    await openStudyWindow({ getLesson: vi.fn(async () => LESSON) })
    leaveVerseBox()
    await press('PageDown')
    expect(find('.lesson-strip')).toBeNull()
  })

  it('Page Down does not step with the setting off', async () => {
    const api = await openStudyWindow({
      getLesson: vi.fn(async () => LESSON),
      getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, lessonKeys: false })),
    })
    await click(button('Present ▶'))
    api.present.mockClear()
    leaveVerseBox()
    await press('PageDown')
    await settle()
    expect(find('.lesson-strip')).toBeNull()
  })

  it('Add to lesson adds the selected verses after the current step, selected but not current', async () => {
    const api = await openStudyWindow({ ...OPEN, getLesson: vi.fn(async () => LESSON) })
    expect(button('Add to lesson')!.disabled).toBe(true)
    await click(all('.lesson-step__open')[0])
    await show('jn 3:16')
    await click(button('Add to lesson'))
    expect(api.setLesson).toHaveBeenLastCalledWith(
      expect.objectContaining({
        lesson: expect.objectContaining({
          steps: [
            LESSON.lesson.steps[0],
            expect.objectContaining({ kind: 'passage', text: 'Joh 3:16' }),
            LESSON.lesson.steps[1],
            LESSON.lesson.steps[2],
          ],
        }),
      }),
    )
    expect(find('.lesson-strip')!.textContent).toContain('Step 1 of 4')
  })
})
