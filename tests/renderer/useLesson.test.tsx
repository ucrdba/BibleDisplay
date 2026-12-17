// @vitest-environment jsdom
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { KeptLesson, LessonStep } from '../../src/shared/lesson'
import { useLesson } from '../../src/renderer/src/control/useLesson'
import { renderHook, settle } from '../helpers/renderHook'

const p = (text: string): LessonStep => ({ kind: 'passage', text, note: '' })
const KEPT: KeptLesson = { lesson: { title: 'Ruth', opening: '', steps: [p('ruth 1:1'), p('ruth 1:16'), p('ruth 4:13')] }, path: 'C:\\R.txt', dirty: false }
const plain = { ctrl: false, shift: false }

async function setup(kept: KeptLesson | null = KEPT) {
  const save = vi.fn()
  const hook = renderHook(() => useLesson(async () => kept, save))
  await settle()
  return { hook, save }
}

describe('useLesson', () => {
  it('loads the kept lesson', async () => {
    const { hook } = await setup()
    expect(hook.current.kept).toEqual(KEPT)
    expect(hook.current.current).toBeNull()
  })

  it('adds after the current step, marks it unsaved, saves it, and selects the new step', async () => {
    const { hook, save } = await setup()
    act(() => void hook.current.click(0, plain))
    act(() => hook.current.add(p('ruth 2:1')))
    expect(hook.current.kept!.lesson.steps.map(s => (s.kind === 'passage' ? s.text : ''))).toEqual(['ruth 1:1', 'ruth 2:1', 'ruth 1:16', 'ruth 4:13'])
    expect(hook.current.kept!.dirty).toBe(true)
    expect(hook.current.selection.selected).toEqual([1])
    expect(hook.current.current).toBe(0)
    expect(save).toHaveBeenLastCalledWith(hook.current.kept)
  })

  it('starts an untitled lesson when adding with none open', async () => {
    const { hook } = await setup(null)
    act(() => hook.current.add(p('jn 3:16')))
    expect(hook.current.kept).toEqual({ lesson: { title: 'Untitled lesson', opening: '', steps: [p('jn 3:16')] }, path: null, dirty: true })
  })

  it('a plain click goes to a step; Ctrl/Shift+click only select', async () => {
    const { hook } = await setup()
    let target: number | null = null
    act(() => void (target = hook.current.click(1, plain)))
    expect(target).toBe(1)
    expect(hook.current.current).toBe(1)
    act(() => void (target = hook.current.click(2, { ctrl: true, shift: false })))
    expect(target).toBeNull()
    expect(hook.current.current).toBe(1)
    expect(hook.current.selection.selected).toEqual([1, 2])
  })

  it('steps with N and P and stops at the ends', async () => {
    const { hook } = await setup()
    const go = (dir: 1 | -1) => {
      let r: number | null = null
      act(() => void (r = hook.current.step(dir)))
      return r
    }
    expect(go(-1)).toBeNull()
    expect(go(1)).toBe(0)
    expect(go(1)).toBe(1)
    expect(go(1)).toBe(2)
    expect(go(1)).toBeNull()
    expect(hook.current.current).toBe(2)
    expect(hook.current.selection.selected).toEqual([2])
  })

  it('deleting the current step leaves none current', async () => {
    const { hook } = await setup()
    act(() => void hook.current.click(1, plain))
    act(() => hook.current.removeSelected())
    expect(hook.current.kept!.lesson.steps).toHaveLength(2)
    expect(hook.current.current).toBeNull()
    expect(hook.current.selection.selected).toEqual([])
  })

  it('moves, notes and renames mark it unsaved; markSaved clears that and keeps the path', async () => {
    const { hook } = await setup()
    act(() => hook.current.move(0, 2))
    act(() => hook.current.setNote(0, 'Ask about Boaz.'))
    act(() => hook.current.rename('  Ruth and Naomi  '))
    expect(hook.current.kept!.lesson.title).toBe('Ruth and Naomi')
    expect(hook.current.kept!.lesson.steps[0].note).toBe('Ask about Boaz.')
    expect(hook.current.kept!.dirty).toBe(true)
    act(() => hook.current.markSaved('C:\\New.txt'))
    expect(hook.current.kept!.dirty).toBe(false)
    expect(hook.current.kept!.path).toBe('C:\\New.txt')
  })

  it('an empty title keeps the old one', async () => {
    const { hook } = await setup()
    act(() => hook.current.rename('   '))
    expect(hook.current.kept!.lesson.title).toBe('Ruth')
  })

  it('replace clears the current step and the selection', async () => {
    const { hook, save } = await setup()
    act(() => void hook.current.click(1, plain))
    act(() => hook.current.replace(null))
    expect(hook.current.kept).toBeNull()
    expect(hook.current.current).toBeNull()
    expect(save).toHaveBeenLastCalledWith(null)
  })
})
