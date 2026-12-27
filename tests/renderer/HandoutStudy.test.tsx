// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { KeptLesson, Lesson } from '../../src/shared/lesson'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, title } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})
afterEach(closeStudyWindow)

// Every verse of the fake Bible is "God so loved".
const LESSON: Lesson = {
  title: 'Love',
  opening: '',
  steps: [
    { kind: 'passage', text: 'John 3:16-18', note: 'SECRET note' },
    { kind: 'passage', text: 'Rom 5:8', note: '' },
  ],
}
const open = async (more: Partial<ControlApi> = {}, lesson = LESSON) => {
  const api = await openStudyWindow({ getLesson: async () => ({ lesson, path: null, dirty: false }), ...more })
  if (!button('Handout…')) await click(find('section[aria-label="My Work"] .section__head button'))
  if (!button('Handout…')) await click(button('Lesson'))
  await click(button('Handout…'))
  await settle()
  return api
}
type Api = Awaited<ReturnType<typeof open>>
const kept = (api: Api) => (api.setLesson.mock.calls as unknown as [KeptLesson][]).at(-1)![0]
const word = (verse: string, at: number) => find(`.handout-word[data-verse="${verse}"][data-at="${at}"]`)!
const blanked = () => all('.handout-word.is-blank').map(w => `${w.dataset.verse} ${w.textContent}`)
const named = (label: string) => all('button, input, select').find(e => e.getAttribute('aria-label') === label)! as HTMLInputElement
const fill = (el: HTMLInputElement | HTMLSelectElement, value: string) =>
  settle(() => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
  })
const tick = (label: string) => click(all('.handout label').find(l => l.textContent!.trim() === label)!.querySelector('input'))
const page = () => find('.handout__page')!.textContent!

describe('the handout window', () => {
  it('blanks the clicked word and brings it back; the lesson keeps it and is unsaved', async () => {
    const api = await open()
    await click(word('43.3.16', 3))
    expect(blanked()).toEqual(['43.3.16 loved'])
    expect(page()).toContain('Words to use: loved')
    expect(kept(api)).toMatchObject({ dirty: true, lesson: { steps: [{ handout: { blanks: [{ verse: '43.3.16', at: 3, word: 'loved' }] } }, {}] } })
    await click(word('43.3.16', 3))
    expect(blanked()).toEqual([])
    expect(kept(api).lesson).toEqual(LESSON)
  })
  it('does the same from the keyboard', async () => {
    await open()
    word('43.3.16', 1).focus()
    await press('ArrowRight', {}, document.activeElement!)
    await press('ArrowRight', {}, document.activeElement!)
    await press(' ', {}, document.activeElement!)
    expect(blanked()).toEqual(['43.3.16 loved'])
  })
  it('suggests, clears, leaves whole and undoes', async () => {
    await open()
    await click(button('Suggest blanks'))
    const suggested = blanked()
    expect(suggested.length).toBeGreaterThan(0)
    await click(button('Suggest blanks'))
    expect([blanked(), find('.handout [role="status"]')!.textContent]).toEqual([suggested, 'There are already that many blanks.'])
    await click(named('Leave whole: John 3:16-18'))
    expect(page()).not.toContain('Words to use')
    await click(button('Undo'))
    await click(named('Clear blanks: John 3:16-18'))
    expect(blanked()).toEqual([])
    await click(button('Undo'))
    await click(button('Undo'))
    expect([blanked(), button('Undo')!.hasAttribute('disabled')]).toEqual([[], true])
  })
  it('takes questions under a passage and at the end, numbered through; empty ones go when it closes', async () => {
    const api = await open()
    await click(named('Add question: John 3:16-18'))
    await fill(named('Question 1'), 'Who')
    await fill(named('Question 1'), 'Who loved?')
    await fill(named('Answer 1'), 'God')
    await press('Enter', {}, named('Question 1'))
    expect(document.activeElement).toBe(named('Question 2'))
    await click(named('Add question: About the whole lesson'))
    await fill(named('Question 3'), 'And you?')
    await fill(named('Lines for question 3'), '4')
    await click(named('Move question 1 down'))
    expect([named('Question 1').value, named('Question 2').value]).toEqual(['', 'Who loved?'])
    await click(button('Close'))
    expect(find('.handout')).toBeNull()
    expect(kept(api).lesson.steps[0].handout!.questions).toEqual([{ text: 'Who loved?', lines: 2, answer: 'God' }])
    expect(kept(api).lesson.handout!.questions).toEqual([{ text: 'And you?', lines: 4, answer: '' }])
  })
  it('undoes typing in one box as one change', async () => {
    await open()
    await click(named('Add question: Romans 5:8'))
    for (const t of ['W', 'Wh', 'Why?']) await fill(named('Question 1'), t)
    await click(button('Undo'))
    expect(named('Question 1').value).toBe('')
  })
  it('saves either sheet with the choices, and the answer sheet only when there is something on it', async () => {
    const exportHandout = vi.fn(async () => ({ kind: 'saved' as const, fileName: 'Love - handout.pdf', openError: null }))
    await open({ exportHandout })
    expect(button('Save answer sheet…')!.hasAttribute('disabled')).toBe(true)
    await click(word('45.5.8', 1))
    await tick('Word list')
    await fill(named('Format'), 'pdf')
    await tick('Open it when saved')
    await click(button('Save handout…'))
    expect(find('.handout [role="status"]')!.textContent).toBe('Saved: Love - handout.pdf')
    await click(button('Save answer sheet…'))
    expect(exportHandout.mock.calls.map(c => (c as unknown[])[0])).toMatchObject([
      { sheet: 'students', format: 'pdf', open: false, lesson: { handout: { wordList: false } } },
      { sheet: 'answers', format: 'pdf', open: false },
    ])
  })
  it('asks first when a step cannot be shown', async () => {
    const api = await open({}, { ...LESSON, steps: [...LESSON.steps, { kind: 'passage', text: 'jn 99:1', note: '' }] })
    expect(page()).toContain('(not found)')
    await click(button('Save handout…'))
    expect(api.exportHandout).not.toHaveBeenCalled()
    await click(button('Save anyway'))
    expect(api.exportHandout).toHaveBeenCalledTimes(1)
  })
  it('says when the verses cannot be loaded, and tries again', async () => {
    let works = false
    const { fakeGroups } = await import('../helpers/fakeControlApi')
    await open({ loadGroups: async g => (works ? fakeGroups(g) : Promise.reject(new Error('no'))) })
    expect(page()).toContain("Couldn't load the verses.")
    works = true
    await click(button('Retry'))
    await settle()
    expect(word('43.3.16', 1).textContent).toBe('God')
  })
  it('shows no private note, and its keys reach neither the study window nor the display', async () => {
    const api = await open()
    expect(page()).not.toContain('SECRET')
    const before = title()
    for (const k of ['n', 'b', 'PageDown', 'F5', '?']) await press(k, {}, word('43.3.16', 1))
    await press('Escape')
    expect(find('.handout')).toBeNull()
    expect(title()).toBe(before)
    expect(api.present).not.toHaveBeenCalled()
  })
})
