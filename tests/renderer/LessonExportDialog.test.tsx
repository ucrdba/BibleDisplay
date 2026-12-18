// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LessonExportDialog } from '../../src/renderer/src/control/LessonExportDialog'
import { DEFAULT_LESSON_EXPORT_PREFS, type LessonExportPrefs, type LessonExportResult } from '../../src/shared/lessonExport'
import { settle } from '../helpers/renderHook'

let root: Root | null = null
let host: HTMLElement
afterEach(() => {
  act(() => root?.unmount())
  root = null
})

function mount(o: { problemCount?: number; result?: LessonExportResult; prefs?: LessonExportPrefs } = {}) {
  const p = {
    problemCount: o.problemCount ?? 0,
    prefs: o.prefs ?? DEFAULT_LESSON_EXPORT_PREFS,
    onPrefs: vi.fn(),
    onExport: vi.fn(async () => o.result ?? ({ kind: 'saved', fileName: 'Ruth.docx', openError: null } as LessonExportResult)),
    onClose: vi.fn(),
  }
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  act(() => root!.render(<LessonExportDialog {...p} />))
  return p
}
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
const labelled = (text: string) =>
  [...host.querySelectorAll('label')].find(l => l.textContent?.trim() === text)!.querySelector('input') as HTMLInputElement

describe('LessonExportDialog', () => {
  it('shows the choices, starting at Word, with notes and open ticked', () => {
    mount()
    expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Export lesson')
    expect(labelled('Word (.docx)').checked).toBe(true)
    expect(labelled('PDF').checked).toBe(false)
    expect(labelled('Include my notes').checked).toBe(true)
    expect(labelled('Open it when saved').checked).toBe(true)
    expect(button('Export…')).toBeTruthy()
    expect(button('Cancel')).toBeTruthy()
  })

  it('reports each change of choice', async () => {
    const p = mount()
    await settle(() => labelled('PDF').click())
    expect(p.onPrefs).toHaveBeenLastCalledWith({ format: 'pdf', includeNotes: true, open: true })
    await settle(() => labelled('Include my notes').click())
    expect(p.onPrefs).toHaveBeenLastCalledWith({ format: 'pdf', includeNotes: false, open: true })
  })

  it('exports with the choices and shows Saved, then Close', async () => {
    const p = mount({ prefs: { format: 'pdf', includeNotes: false, open: false } })
    await settle(() => button('Export…')!.click())
    expect(p.onExport).toHaveBeenCalledWith({ format: 'pdf', includeNotes: false, open: false })
    expect(host.textContent).toContain('Saved: Ruth.docx')
    expect(button('Close')).toBeTruthy()
  })

  it('says when Windows could not open the file', async () => {
    mount({ result: { kind: 'saved', fileName: 'Ruth.pdf', openError: 'No program' } })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain('Saved: Ruth.pdf. Windows could not open it: No program')
  })

  it('shows the error when it could not export', async () => {
    mount({ result: { kind: 'error', message: 'The file is open in Word' } })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain('Could not export: The file is open in Word')
  })

  it('warns first about steps that cannot be shown', async () => {
    const p = mount({ problemCount: 2 })
    await settle(() => button('Export…')!.click())
    expect(p.onExport).not.toHaveBeenCalled()
    expect(host.textContent).toContain(`2 steps can't be shown (⚠). They will appear as "not found". Export anyway?`)
    await settle(() => button('Back')!.click())
    expect(button('Export…')).toBeTruthy()
    await settle(() => button('Export…')!.click())
    await settle(() => button('Export anyway')!.click())
    expect(p.onExport).toHaveBeenCalledTimes(1)
  })

  it('uses one step in the warning for a single problem', async () => {
    mount({ problemCount: 1 })
    await settle(() => button('Export…')!.click())
    expect(host.textContent).toContain(`1 step can't be shown (⚠). It will appear as "not found". Export anyway?`)
  })

  it('closes with Cancel or Esc', async () => {
    const p = mount()
    await settle(() => button('Cancel')!.click())
    expect(p.onClose).toHaveBeenCalledTimes(1)
    await settle(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })))
    expect(p.onClose).toHaveBeenCalledTimes(2)
  })
})
