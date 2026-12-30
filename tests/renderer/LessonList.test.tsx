// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LessonList, type LessonListProps } from '../../src/renderer/src/control/LessonList'
import { LessonNoteStrip } from '../../src/renderer/src/control/LessonNoteStrip'
import type { KeptLesson } from '../../src/shared/lesson'
import { settle } from '../helpers/renderHook'

const KEPT: KeptLesson = {
  lesson: {
    title: 'The Exodus',
    opening: 'Bring the handout.',
    steps: [
      { kind: 'passage', text: 'ex 14:21-31', note: 'Ask who remembers.' },
      { kind: 'map', name: 'The Exodus and Conquest of Canaan', view: null, note: '' },
      { kind: 'passage', text: 'ex 99:1', note: '' },
    ],
  },
  path: null,
  dirty: true,
}

function props(over: Partial<LessonListProps> = {}): LessonListProps {
  return {
    kept: KEPT,
    labels: ['Exodus 14:21-31', 'The Exodus and Conquest of Canaan', 'ex 99:1'],
    problems: [null, null, 'Exodus has only 40 chapters'],
    current: 1,
    selected: [1],
    error: null,
    asking: null,
    onClick: vi.fn(),
    onContext: vi.fn(),
    onDelete: vi.fn(),
    onMove: vi.fn(),
    onNote: vi.fn(),
    onRename: vi.fn(),
    onNew: vi.fn(),
    onOpen: vi.fn(),
    onSave: vi.fn(),
    onSaveAs: vi.fn(),
    onExport: vi.fn(),
    onHandout: vi.fn(),
    onNewSlide: vi.fn(),
    onEditSlide: vi.fn(),
    onSlideFiles: vi.fn(),
    slideProgress: null,
    onCancelSlides: vi.fn(),
    onAnswer: vi.fn(),
    ...over,
  }
}

let root: Root | null = null
let host: HTMLElement
async function mount(p: LessonListProps) {
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  await settle(() => root!.render(<LessonList {...p} />))
}
afterEach(() => {
  act(() => root?.unmount())
  root = null
})
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
const typeIn = (box: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  settle(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value')!.set!.call(box, value)
    box.dispatchEvent(new Event('input', { bubbles: true }))
  })
const key = (box: HTMLElement, name: string, init: KeyboardEventInit = {}) =>
  settle(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })))

describe('LessonList', () => {
  it('shows the title with the unsaved mark, the opening note, the steps, notes, problems and the current step', () => {
    const out = renderToStaticMarkup(<LessonList {...props()} />)
    expect(out).toContain('The Exodus')
    expect(out).toContain('•')
    expect(out).toContain('Bring the handout.')
    expect(out).toContain('Exodus 14:21-31')
    expect(out).toContain('🗺')
    expect(out).toContain('Ask who remembers.')
    expect(out).toContain('title="Exodus has only 40 chapters"')
    expect(out).toMatch(/class="lesson-step[^"]*is-current/)
    for (const b of ['New', 'Open…', 'Save', 'Save As…', 'Export…']) expect(out).toContain(`>${b}</button>`)
    expect(out).not.toContain('Copy AI prompt')
    expect(out).not.toContain('Paste lesson')
  })

  it('says what to do with no lesson', () => {
    const out = renderToStaticMarkup(<LessonList {...props({ kept: null, labels: [], problems: [], current: null, selected: [] })} />)
    expect(out).toContain('No lesson open. Click <strong>New</strong> or <strong>Open…</strong>, or use')
  })

  it('asks before replacing unsaved changes', async () => {
    const p = props({ asking: 'The Exodus' })
    await mount(p)
    expect(host.textContent).toContain('Save changes to "The Exodus"?')
    await settle(() => button("Don't save")!.click())
    expect(p.onAnswer).toHaveBeenCalledWith('discard')
  })

  it('passes clicks with their keys', async () => {
    const p = props()
    await mount(p)
    const steps = host.querySelectorAll<HTMLButtonElement>('.lesson-step__open')
    await settle(() => steps[2].dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })))
    expect(p.onClick).toHaveBeenCalledWith(2, { ctrl: true, shift: false })
  })

  it('edits a note in place: Enter keeps', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    const box = host.querySelector<HTMLTextAreaElement>('.lesson-step textarea')!
    await typeIn(box, 'New note')
    await key(box, 'Enter')
    expect(p.onNote).toHaveBeenCalledWith(0, 'New note')
  })

  it('keeps the line breaks of a note with several lines; Shift+Enter makes a new line', async () => {
    const kept = { ...KEPT, lesson: { ...KEPT.lesson, steps: [{ ...KEPT.lesson.steps[0], note: 'Line one\nLine two' }, ...KEPT.lesson.steps.slice(1)] } }
    const p = props({ kept })
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    const box = host.querySelector<HTMLTextAreaElement>('.lesson-step textarea')!
    expect(box.value).toBe('Line one\nLine two')
    await key(box, 'Enter', { shiftKey: true })
    expect(p.onNote).not.toHaveBeenCalled()
    expect(host.querySelector('.lesson-step textarea')).not.toBeNull()
    // The browser puts the new line in; jsdom does not, so it is typed here.
    await typeIn(box, 'Line one\nLine two\nLine three')
    await key(box, 'Enter')
    expect(p.onNote).toHaveBeenCalledWith(0, 'Line one\nLine two\nLine three')
  })

  it('the opening note is edited in a box with several lines too', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson__opening')!.click())
    const box = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Lesson note"]')!
    await typeIn(box, 'Bring the handout.\nAnd pens.')
    await key(box, 'Enter')
    expect(p.onNote).toHaveBeenCalledWith(null, 'Bring the handout.\nAnd pens.')
  })

  it('Esc cancels a note edit', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    const box = host.querySelector<HTMLTextAreaElement>('.lesson-step textarea')!
    await typeIn(box, 'Changed')
    await key(box, 'Escape')
    expect(host.querySelector('.lesson-step textarea')).toBeNull()
    expect(p.onNote).not.toHaveBeenCalled()
  })

  it('finishing with the text unchanged changes nothing', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    await key(host.querySelector<HTMLTextAreaElement>('.lesson-step textarea')!, 'Enter')
    expect(p.onNote).not.toHaveBeenCalled()
    await settle(() => host.querySelector('.lesson__title')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    const title = host.querySelector<HTMLInputElement>('.lesson__head input')!
    await settle(() => title.blur())
    expect(p.onRename).not.toHaveBeenCalled()
  })

  it('a step being edited cannot be dragged, so its text can be selected', async () => {
    await mount(props())
    await settle(() => host.querySelector<HTMLElement>('.lesson-step__note')!.click())
    const items = host.querySelectorAll('.lesson-step')
    expect(items[0].getAttribute('draggable')).toBe('false')
    expect(items[1].getAttribute('draggable')).toBe('true')
  })

  it('renames on double-click', async () => {
    const p = props()
    await mount(p)
    await settle(() => host.querySelector('.lesson__title')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    const box = host.querySelector<HTMLInputElement>('.lesson__head input')!
    await settle(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, 'Exodus 14')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle(() => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(p.onRename).toHaveBeenCalledWith('Exodus 14')
  })

  it('Esc closes the right-click menu and goes no further', async () => {
    const p = props()
    await mount(p)
    const step = host.querySelectorAll<HTMLElement>('.lesson-step__open')[0]
    await settle(() => step.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
    const item = host.querySelector<HTMLElement>('.context-menu [role="menuitem"]')!
    const reached = vi.fn()
    window.addEventListener('keydown', reached)
    try {
      await key(item, 'Escape')
    } finally {
      window.removeEventListener('keydown', reached)
    }
    expect(host.querySelector('.context-menu')).toBeNull()
    expect(reached).not.toHaveBeenCalled()
  })

  it('has Handout… after Export…, greyed out when the lesson has no steps', async () => {
    const p = props()
    await mount(p)
    await settle(() => button('Handout…')!.click())
    expect(p.onHandout).toHaveBeenCalled()
    await mount(props({ kept: { ...KEPT, lesson: { ...KEPT.lesson, steps: [] } } }))
    expect(button('Handout…')!.disabled).toBe(true)
  })

  it('has Export… after Save As…, greyed out with no lesson or no steps', async () => {
    const p = props()
    await mount(p)
    await settle(() => button('Export…')!.click())
    expect(p.onExport).toHaveBeenCalled()
    await mount(props({ kept: { ...KEPT, lesson: { ...KEPT.lesson, steps: [] } } }))
    expect(button('Export…')!.disabled).toBe(true)
    await mount(props({ kept: null }))
    expect(button('Export…')!.disabled).toBe(true)
  })

  it('moves a dragged step', async () => {
    const p = props()
    await mount(p)
    const items = host.querySelectorAll('.lesson-step')
    await settle(() => items[0].dispatchEvent(new Event('dragstart', { bubbles: true })))
    await settle(() => items[2].dispatchEvent(new Event('drop', { bubbles: true })))
    expect(p.onMove).toHaveBeenCalledWith(0, 2)
  })
})

describe('LessonNoteStrip', () => {
  it('shows the step number and note, End of lesson at the last step, and a problem instead of the note', () => {
    expect(renderToStaticMarkup(<LessonNoteStrip number={3} count={8} note="Ask why." problem={null} />)).toContain('Step 3 of 8')
    expect(renderToStaticMarkup(<LessonNoteStrip number={3} count={8} note="Ask why." problem={null} />)).toContain('Ask why.')
    expect(renderToStaticMarkup(<LessonNoteStrip number={8} count={8} note="" problem={null} />)).toContain('End of lesson')
    const bad = renderToStaticMarkup(<LessonNoteStrip number={2} count={8} note="Note" problem="Map not found" />)
    expect(bad).toContain('⚠')
    expect(bad).not.toContain('Note<')
  })
})
