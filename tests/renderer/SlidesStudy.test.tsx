// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { KeptLesson } from '../../src/shared/lesson'
import { emptySlide, type SlideStep } from '../../src/shared/slides'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import type { DisplayState } from '../../src/shared/types'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, type } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'idle', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
vi.mock('../../src/renderer/src/control/slidePictures', async original => ({ ...(await original<object>()), preparePicture: async (b: Uint8Array) => b }))
afterEach(closeStudyWindow)

const slide = (over: Partial<SlideStep>): SlideStep => ({ ...emptySlide(), ...over })
const LESSON: KeptLesson = {
  lesson: { title: 'Mercy', opening: '', steps: [slide({ heading: 'Why?', points: ['One', 'Two'], reveal: true, note: 'Wait.' }), { kind: 'passage', text: 'ps 23', note: '' }] },
  path: null,
  dirty: false,
}
const present = async (follow = false) => {
  const api = await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getPanelCollapsed: vi.fn(async () => false),
    getStudyPrefs: vi.fn(async () => ({ ...DEFAULT_STUDY_PREFS, follow })),
  })
  await click(button('Present ▶'))
  ;(document.activeElement as HTMLElement).blur()
  return api
}
const sent = (api: Awaited<ReturnType<typeof present>>) => (api.present.mock.lastCall?.[0] as DisplayState | undefined)?.slide

describe.each([false, true])('teaching with slides (Follow %s)', follow => {
  it('N brings out the points and then goes on; P goes back the same way', async () => {
    const api = await present(follow)
    const outs: (number | undefined)[] = []
    for (const key of ['n', 'n', 'n', 'n', 'p', 'p']) {
      await press(key)
      outs.push(sent(api)?.out)
    }
    expect(outs).toEqual([0, 1, 2, undefined, 2, 1])
  })
})

it('opens the slide in a tab, and the text comes back when verses are chosen', async () => {
  await present()
  await press('n')
  const tab = () => all('[role=tab]').find(t => t.textContent?.startsWith('Slide:'))
  expect(tab()?.getAttribute('aria-selected')).toBe('true')
  await press('Escape')
  expect(tab()?.getAttribute('aria-selected')).toBe('false')
})

it('Teacher view lists the whole slide, with what is to come dimmed', async () => {
  await present()
  await press('n')
  await press('n')
  await press('t')
  expect(all('.teacher__points li').map(li => [li.textContent, li.className])).toEqual([['One', ''], ['Two', 'is-waiting']])
  expect(find('.teacher__next')!.textContent).toContain('Next pointTwo')
})

it('a new slide goes into the lesson, and its keys do nothing else', async () => {
  const api = await present()
  await click(button('New slide…'))
  expect((button('Add') as HTMLButtonElement).disabled).toBe(true)
  await type('.slide-window input', 'Pray')
  // Not in a text box, where letters are only typed.
  ;(document.activeElement as HTMLElement).blur()
  const before = api.present.mock.calls.length
  await press('b')
  expect(api.present.mock.calls.length).toBe(before)
  await click(button('Add'))
  expect(find('.slide-window')).toBeNull()
  expect(find('.lesson__steps')!.textContent).toContain('Pray')
})

it('slides still coming in do not land in another lesson', async () => {
  let arrive = (_: string) => {}
  await openStudyWindow({
    getLesson: vi.fn(async () => LESSON),
    getPanelCollapsed: vi.fn(async () => false),
    addPicture: vi.fn(() => new Promise<string>(r => (arrive = r))),
  })
  const input = find('[aria-label="Slide files"]') as HTMLInputElement
  const file = Object.assign(new File(['x'], 'a.png'), { arrayBuffer: async () => new Uint8Array([1]).buffer })
  Object.defineProperty(input, 'files', { value: [file] })
  await settle(() => void input.dispatchEvent(new Event('change', { bubbles: true })))
  expect(find('.lesson')!.textContent).toContain('Adding picture 1 of 1…')
  expect((button('New slide…') as HTMLButtonElement).disabled).toBe(true)
  await click(all('.lesson button').find(b => b.textContent === 'New')!)
  await settle(() => arrive(`${'ab'.repeat(32)}.png`))
  expect(all('.lesson-step')).toHaveLength(0)
})
