import { describe, expect, it } from 'vitest'
import { keyToAction, type KeyInfo } from '../../src/renderer/src/control/keys'

const k = (key: string, inputFocused = false, ctrlKey = false) => keyToAction({ key, ctrlKey, inputFocused })

describe('keyToAction', () => {
  it('scrolls a page with PgUp/PgDn even while typing', () => {
    expect(k('PageDown', true)).toEqual({ type: 'scroll', cmd: { kind: 'pageDown' } })
    expect(k('PageUp', true)).toEqual({ type: 'scroll', cmd: { kind: 'pageUp' } })
  })

  it('uses arrows, Home, End, and B only when not typing', () => {
    expect(k('ArrowDown')).toEqual({ type: 'scroll', cmd: { kind: 'lineDown' } })
    expect(k('ArrowUp')).toEqual({ type: 'scroll', cmd: { kind: 'lineUp' } })
    expect(k('Home')).toEqual({ type: 'scroll', cmd: { kind: 'home' } })
    expect(k('End')).toEqual({ type: 'scroll', cmd: { kind: 'end' } })
    expect(k('b')).toEqual({ type: 'toggleBlank' })
    expect(k('B')).toEqual({ type: 'toggleBlank' })
    expect(k('ArrowDown', true)).toBeNull()
    expect(k('b', true)).toBeNull()
  })

  it('scales with Ctrl + and Ctrl -', () => {
    expect(k('=', true, true)).toEqual({ type: 'scale', dir: 1 })
    expect(k('+', false, true)).toEqual({ type: 'scale', dir: 1 })
    expect(k('-', true, true)).toEqual({ type: 'scale', dir: -1 })
  })

  it('clears with Esc, even while typing', () => {
    expect(k('Escape')).toEqual({ type: 'clear' })
    expect(k('Escape', true)).toEqual({ type: 'clear' })
    expect(k('Escape', false, true)).toBeNull()
  })

  it('goes to the end of the verse box with Shift+Esc, even while typing', () => {
    for (const inputFocused of [false, true]) {
      expect(keyToAction({ key: 'Escape', shiftKey: true, ctrlKey: false, inputFocused })).toEqual({ type: 'addVerses' })
    }
    // Ctrl+Shift+Esc is Windows' own.
    expect(keyToAction({ key: 'Escape', shiftKey: true, ctrlKey: true, inputFocused: false })).toBeNull()
  })

  it('opens help with F1, even while typing', () => {
    expect(k('F1')).toEqual({ type: 'help' })
    expect(k('F1', true)).toEqual({ type: 'help' })
  })

  it('ignores other keys', () => {
    expect(k('x')).toBeNull()
    expect(k('i', false, true)).toBeNull()
  })

  it('makes words bold or underlined with Ctrl+B and Ctrl+U, but not while typing', () => {
    expect(k('b', false, true)).toEqual({ type: 'mark', kind: 'bold' })
    expect(k('U', false, true)).toEqual({ type: 'mark', kind: 'underline' })
    expect(k('b', true, true)).toBeNull()
    expect(k('b')).toEqual({ type: 'toggleBlank' })
  })

  it('sends to the display with Ctrl+Enter, even while typing', () => {
    expect(keyToAction({ key: 'Enter', ctrlKey: true, inputFocused: true })).toEqual({ type: 'send' })
    expect(keyToAction({ key: 'Enter', ctrlKey: false, inputFocused: false })).toBeNull()
  })

  it('opens search with Ctrl+F, even while typing', () => {
    expect(k('f', true, true)).toEqual({ type: 'search' })
    expect(k('F', false, true)).toEqual({ type: 'search' })
    expect(k('f')).toBeNull()
  })

  it('plays and pauses audio with Ctrl+Space, but not while typing', () => {
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: false })).toEqual({ type: 'audio' })
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: true })).toBeNull()
    expect(keyToAction({ key: ' ', ctrlKey: false, inputFocused: false })).toBeNull()
  })

  it('plays and pauses audio with Ctrl+Space from a slider or checkbox, which is not typing', () => {
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: true, typing: false })).toEqual({ type: 'audio' })
    expect(keyToAction({ key: ' ', ctrlKey: true, inputFocused: true, typing: true })).toBeNull()
    expect(keyToAction({ key: 'ArrowDown', ctrlKey: false, inputFocused: true, typing: false })).toBeNull()
  })
})

describe('lesson keys', () => {
  const k = (key: string, more: Partial<KeyInfo> = {}) => keyToAction({ key, ctrlKey: false, inputFocused: false, ...more })

  it('N and P step a lesson, but not while typing', () => {
    expect(k('n')).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('N')).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('p')).toEqual({ type: 'lessonStep', dir: -1 })
    expect(k('n', { inputFocused: true })).toBeNull()
  })

  it('Page Down / Page Up step only when lesson keys are on and nothing is being typed', () => {
    expect(k('PageDown', { lessonKeys: true })).toEqual({ type: 'lessonStep', dir: 1 })
    expect(k('PageUp', { lessonKeys: true })).toEqual({ type: 'lessonStep', dir: -1 })
    expect(k('PageDown')).toEqual({ type: 'scroll', cmd: { kind: 'pageDown' } })
    expect(k('PageDown', { lessonKeys: true, inputFocused: true, typing: true })).toEqual({ type: 'scroll', cmd: { kind: 'pageDown' } })
  })
})
