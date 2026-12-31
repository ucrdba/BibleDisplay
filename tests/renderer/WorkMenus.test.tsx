// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson } from '../../src/shared/lesson'
import type { ReadingPlan } from '../../src/shared/readingPlan'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

const LESSON: KeptLesson = { lesson: { title: 'Love', opening: '', steps: [{ kind: 'passage', text: 'John 3:16', note: '' }] }, path: null, dirty: false }
const PLAN: ReadingPlan = { order: 'straight', start: '2027-01-01', freeDay: null, days: [{ date: '2027-01-01', passages: [{ bookId: 1, from: 1, to: 3 }], read: false }] }

/** The study window with drop-down menus, on a tab of My Work. */
async function open(tab: string, more: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({ getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, workButtons: 'menu' }), ...more })
  if (!button(tab)) await click(find('section[aria-label="My Work"] .section__head button'))
  await click(button(tab))
  await settle()
  return api
}
const work = 'section[aria-label="My Work"]'
const arrow = () => click(find(`${work} [aria-haspopup="menu"]`))
const items = () => all(`${work} [role="menuitem"]`) as HTMLButtonElement[]
const labels = () => items().map(b => b.textContent)
const usable = () => items().filter(b => !b.disabled).map(b => b.textContent)
const choose = async (label: string) => {
  await arrow()
  await click(items().find(b => b.textContent === label))
}

describe('Lesson with a menu', () => {
  it('has New as its button and everything in the menu, New ready to press', async () => {
    const api = await open('Lesson', { getLesson: async () => LESSON })
    expect(all('.lesson .button-row .btn').map(b => b.textContent)).toEqual(['New', '▾'])
    await arrow()
    expect(labels()).toEqual(['New', 'Open…', 'Save', 'Save As…', 'Export…', 'Handout…', 'New slide…', 'Add slides from a file…'])
    expect(document.activeElement).toBe(items()[0])
    await arrow()
    expect(items()).toEqual([])
    await choose('Open…')
    expect(api.openLessonFile).toHaveBeenCalledOnce()
    await choose('Save')
    expect(api.saveLessonFile).toHaveBeenCalledOnce()
    const picked = vi.spyOn(find<HTMLInputElement>('[aria-label="Slide files"]')!, 'click').mockImplementation(() => {})
    await choose('Add slides from a file…')
    expect(picked).toHaveBeenCalledOnce()
    await choose('Handout…')
    expect(find('.handout')).not.toBeNull()
  })

  it('greys out what needs a lesson, and says where Open… is', async () => {
    await open('Lesson')
    expect(find('.lesson')!.textContent).toContain('Click New or ▾ and Open…')
    await arrow()
    expect(usable()).toEqual(['New', 'Open…', 'New slide…', 'Add slides from a file…'])
  })
})

it('Plan has New plan… as its button, and it still asks first', async () => {
  await open('Plan', { getPlan: async () => PLAN })
  await arrow()
  expect(labels()).toEqual(['Print plan…', 'Edit plan…', 'New plan…'])
  expect(document.activeElement?.textContent).toBe('New plan…')
  await click(items()[0])
  expect(find('.plan-print')).not.toBeNull()
  await choose('New plan…')
  expect(find('.confirm-row')!.textContent).toContain('Start a new plan?')
})

it('Memory has Practice as its button, and Add ready when there is nothing to practice', async () => {
  const api = await open('Memory')
  await show('jn 3:16')
  await arrow()
  expect(labels()).toEqual(['Practice due verses', 'Add these verses', 'Print cards…'])
  expect(usable()).toEqual(['Add these verses'])
  expect(document.activeElement?.textContent).toBe('Add these verses')
  await click(items()[1])
  expect(api.setMemory).toHaveBeenCalledOnce()
  await arrow()
  expect(document.activeElement?.textContent).toBe('Practice due verses')
})

it('changes at once in Settings, and is kept', async () => {
  const api = await openStudyWindow({ getLesson: async () => LESSON })
  if (!button('Lesson')) await click(find(`${work} .section__head button`))
  expect(button('Save As…')).toBeTruthy()
  await click(button('Settings'))
  await click(find('input[name="settings-work"][value="menu"]'))
  expect(button('Save As…')).toBeFalsy()
  expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ workButtons: 'menu' }))
})
