import type { ScrollCommand, WordMarkKind } from '../../../shared/types'

export type KeyAction =
  | { type: 'scroll'; cmd: ScrollCommand }
  | { type: 'scale'; dir: 1 | -1 }
  | { type: 'toggleBlank' }
  | { type: 'clear' }
  | { type: 'help' }
  | { type: 'search' }
  | { type: 'send' }
  | { type: 'audio' }
  | { type: 'lessonStep'; dir: 1 | -1 }
  | { type: 'teacher' }
  | { type: 'verseBox' }
  /** To the end of the verse box, to add to what is in it. */
  | { type: 'addVerses' }
  | { type: 'mark'; kind: WordMarkKind }

export interface KeyInfo {
  key: string
  ctrlKey: boolean
  shiftKey?: boolean
  inputFocused: boolean
  /** Text is being typed (a text box, not a slider or checkbox); when left out, any focused input counts. */
  typing?: boolean
  /** Page Down / Page Up step through a lesson now (the setting is on, presenting, and the lesson has steps). */
  lessonKeys?: boolean
}

const scroll = (kind: 'lineUp' | 'lineDown' | 'pageUp' | 'pageDown' | 'home' | 'end'): KeyAction => ({
  type: 'scroll',
  cmd: { kind },
})

export function keyToAction(k: KeyInfo): KeyAction | null {
  if (k.ctrlKey) {
    if (k.key === '=' || k.key === '+') return { type: 'scale', dir: 1 }
    if (k.key === '-' || k.key === '_') return { type: 'scale', dir: -1 }
    if (k.key === 'Enter') return { type: 'send' }
    if (k.key === 'f' || k.key === 'F') return { type: 'search' }
    if ((k.key === 'b' || k.key === 'B') && !k.inputFocused) return { type: 'mark', kind: 'bold' }
    if ((k.key === 'u' || k.key === 'U') && !k.inputFocused) return { type: 'mark', kind: 'underline' }
    if (k.key === ' ' && !(k.typing ?? k.inputFocused)) return { type: 'audio' }
    return null
  }
  const typing = k.typing ?? k.inputFocused
  if (k.key === 'PageUp') return k.lessonKeys && !typing ? { type: 'lessonStep', dir: -1 } : scroll('pageUp')
  if (k.key === 'PageDown') return k.lessonKeys && !typing ? { type: 'lessonStep', dir: 1 } : scroll('pageDown')
  if (k.key === 'Escape') return { type: k.shiftKey ? 'addVerses' : 'clear' }
  if (k.key === 'F1') return { type: 'help' }
  if (k.inputFocused) return null
  switch (k.key) {
    case 'Home':
      return scroll('home')
    case 'End':
      return scroll('end')
    case 'ArrowUp':
      return scroll('lineUp')
    case 'ArrowDown':
      return scroll('lineDown')
    case 'b':
    case 'B':
      return { type: 'toggleBlank' }
    case 'n':
    case 'N':
      return { type: 'lessonStep', dir: 1 }
    case 'p':
    case 'P':
      return { type: 'lessonStep', dir: -1 }
    case 't':
    case 'T':
      return { type: 'teacher' }
    case '/':
      return { type: 'verseBox' }
    default:
      return null
  }
}
