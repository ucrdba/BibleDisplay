// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ColumnHandle } from '../../src/renderer/src/control/ColumnHandle'

let root: Root
let host: HTMLDivElement
const onDrag = vi.fn()
const onSet = vi.fn()
const onDragEnd = vi.fn()

function render(column: 'find' | 'study', width: number) {
  act(() =>
    root.render(<ColumnHandle column={column} label={column === 'find' ? 'Find' : 'Study'} width={width} min={220} max={600} onDrag={onDrag} onSet={onSet} onDragEnd={onDragEnd} />),
  )
}
const edge = () => host.querySelector<HTMLElement>('[role="separator"]')!
const pointer = (type: string, clientX: number) =>
  act(() => void edge().dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, button: 0 })))
const key = (k: string) => act(() => void edge().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onDrag.mockClear()
  onSet.mockClear()
  onDragEnd.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ColumnHandle', () => {
  it('is a focusable vertical separator named for its column', () => {
    render('find', 290)
    expect(edge().getAttribute('aria-label')).toBe('Find column width')
    expect(edge().getAttribute('aria-orientation')).toBe('vertical')
    expect(edge().getAttribute('aria-valuenow')).toBe('290')
    expect(edge().tabIndex).toBe(0)
  })

  it('drags Find wider to the right, and keeps the width when let go', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointermove', 160)
    expect(onDrag).toHaveBeenLastCalledWith(350)
    pointer('pointerup', 160)
    expect(onSet).toHaveBeenCalledWith(350)
  })

  it('drags the study column wider to the left', () => {
    render('study', 320)
    pointer('pointerdown', 500)
    pointer('pointermove', 450)
    expect(onDrag).toHaveBeenLastCalledWith(370)
  })

  it('stays within the limits', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointermove', 1000)
    expect(onDrag).toHaveBeenLastCalledWith(600)
    pointer('pointermove', -500)
    expect(onDrag).toHaveBeenLastCalledWith(220)
  })

  it('keeps nothing when the pointer did not move', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointerup', 100)
    expect(onSet).not.toHaveBeenCalled()
    expect(onDragEnd).toHaveBeenCalledTimes(1)
  })

  it('ends a cancelled drag that moved nowhere without keeping a width', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointercancel', 100)
    expect(onSet).not.toHaveBeenCalled()
    expect(onDragEnd).toHaveBeenCalledTimes(1)
  })

  it('ends a drag that moved after keeping the width', () => {
    render('find', 290)
    pointer('pointerdown', 100)
    pointer('pointermove', 160)
    pointer('pointerup', 160)
    expect(onSet).toHaveBeenCalledWith(350)
    expect(onDragEnd).toHaveBeenCalledTimes(1)
  })

  it('moves with the arrow keys and resets with Home or a double-click', () => {
    render('find', 290)
    key('ArrowRight')
    expect(onSet).toHaveBeenLastCalledWith(306)
    render('study', 320)
    key('ArrowLeft')
    expect(onSet).toHaveBeenLastCalledWith(336)
    key('Home')
    expect(onSet).toHaveBeenLastCalledWith(null)
    onSet.mockClear()
    act(() => void edge().dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    expect(onSet).toHaveBeenCalledWith(null)
  })

  it('keeps its arrow keys from the study window', () => {
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)
    render('find', 290)
    key('ArrowRight')
    window.removeEventListener('keydown', onWindowKey)
    expect(onWindowKey).not.toHaveBeenCalled()
  })
})
