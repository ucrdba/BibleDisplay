// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsDialog } from '../../src/renderer/src/control/SettingsDialog'
import type { ClickPrefs } from '../../src/shared/studyPrefs'

let root: Root
let host: HTMLDivElement
const onClicks = vi.fn()
const onAutoContinue = vi.fn()
const onLessonKeys = vi.fn()
const onCaptions = vi.fn()
const onEmpty = vi.fn()
const onMarkReading = vi.fn()
const onWorkButtons = vi.fn()
const onClose = vi.fn()
const DEFAULTS: ClickPrefs = { crossRef: 'show', search: 'show', browse: 'only' }

function render(clicks = DEFAULTS, autoContinue = false, lessonKeys = true, captions = true, empty: 'logo' | 'blank' = 'logo') {
  act(() =>
    root.render(
      <SettingsDialog
        clicks={clicks}
        autoContinue={autoContinue}
        lessonKeys={lessonKeys}
        onClicks={onClicks}
        onAutoContinue={onAutoContinue}
        onLessonKeys={onLessonKeys}
        captions={captions}
        onCaptions={onCaptions}
        empty={empty}
        onEmpty={onEmpty}
        markReading
        onMarkReading={onMarkReading}
        workButtons="buttons"
        onWorkButtons={onWorkButtons}
        onClose={onClose}
        links={[]}
        onLinks={vi.fn()}
        onTryLink={vi.fn(async () => ({ ok: true as const }))}
      />,
    ),
  )
}
const radio = (group: string, label: string) =>
  [...host.querySelectorAll<HTMLLabelElement>(`fieldset[aria-label="${group}"] label`)].find(l => l.textContent?.trim() === label)!
    .querySelector('input')!
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true })))

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  for (const f of [onClicks, onAutoContinue, onLessonKeys, onCaptions, onEmpty, onMarkReading, onClose]) f.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('SettingsDialog', () => {
  it('chooses buttons or a drop-down menu for My Work', () => {
    render()
    const group = 'Lesson, Recent, Plan and Memory show'
    expect(radio(group, 'All their buttons').checked).toBe(true)
    click(radio(group, 'One button with a drop-down menu (▾)'))
    expect(onWorkButtons).toHaveBeenCalledWith('menu')
  })

  it('is a dialog titled Settings with both headings', () => {
    render()
    expect(host.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Settings')
    expect(host.querySelector('h2')!.textContent).toBe('Settings')
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['When I click…', 'Display', 'My Work buttons', 'Audio', 'Lessons', 'Videos', 'Online resources'])
  })

  it('shows the choices it is given', () => {
    render({ crossRef: 'add', search: 'show', browse: 'add' }, true)
    expect(radio('A cross-reference', 'Add it to the selection').checked).toBe(true)
    expect(radio('A search result', 'Show it instead').checked).toBe(true)
    expect(radio('A verse in Browse', 'Add it to the selection').checked).toBe(true)
    expect(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true)
  })

  it('reports each change', () => {
    render()
    click(radio('A cross-reference', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, crossRef: 'add' })
    click(radio('A search result', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, search: 'add' })
    click(radio('A verse in Browse', 'Add it to the selection'))
    expect(onClicks).toHaveBeenLastCalledWith({ ...DEFAULTS, browse: 'add' })
    render({ ...DEFAULTS, browse: 'add' })
    click(radio('A verse in Browse', 'Select only that verse'))
    expect(onClicks).toHaveBeenLastCalledWith(DEFAULTS)
    click(host.querySelector('input[type="checkbox"]')!)
    expect(onAutoContinue).toHaveBeenCalledWith(true)
  })

  it('chooses the logo or a blank screen for a display with no verses', () => {
    const group = 'When there are no verses to show'
    render()
    expect(radio(group, 'Show the logo and “Bible Display”').checked).toBe(true)
    click(radio(group, 'Show a blank screen'))
    expect(onEmpty).toHaveBeenLastCalledWith('blank')
    render(DEFAULTS, false, true, true, 'blank')
    expect(radio(group, 'Show a blank screen').checked).toBe(true)
    click(radio(group, 'Show the logo and “Bible Display”'))
    expect(onEmpty).toHaveBeenLastCalledWith('logo')
  })

  it('can stop marking the verse being read', () => {
    render()
    const box = [...host.querySelectorAll<HTMLLabelElement>('label.settings__check')].find(l => l.textContent?.includes('Track the verse being read'))!.querySelector('input')!
    expect(box.checked).toBe(true)
    click(box)
    expect(onMarkReading).toHaveBeenCalledWith(false)
  })

  it('has the lesson keys choice', () => {
    render(DEFAULTS, false, false)
    const box = host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[2]
    expect(host.textContent).toContain('Page Down / Page Up step through a lesson while presenting')
    expect(box.checked).toBe(false)
    click(box)
    expect(onLessonKeys).toHaveBeenCalledWith(true)
  })

  it('has the Online resources part', () => {
    render()
    expect([...host.querySelectorAll('h3')].map(h => h.textContent)).toContain('Online resources')
  })

  it('closes with Close or Esc', () => {
    render()
    click([...host.querySelectorAll('button')].find(b => b.textContent === 'Close')!)
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('shows captions on the Help videos, and unticking it turns them off', () => {
    render(DEFAULTS, false, true, true)
    const box = [...host.querySelectorAll<HTMLLabelElement>('label.settings__check')].find(l => l.textContent?.includes('Show captions'))!.querySelector('input')!
    expect(box.checked).toBe(true)
    click(box)
    expect(onCaptions).toHaveBeenCalledWith(false)
  })
})
