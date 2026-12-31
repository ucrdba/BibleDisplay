// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HelpPanel } from '../../src/renderer/src/control/HelpPanel'
import type { LessonExportResult } from '../../src/shared/lessonExport'
import type { VideoEntry } from '../../src/shared/videos'

const saveHelpPdf = vi.fn(async (_: string): Promise<LessonExportResult> => ({ kind: 'canceled' }))
const video = { id: '01', title: 'Finding your way', topics: ['window'], seconds: 60 } as unknown as VideoEntry

let root: Root
let container: HTMLElement

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  saveHelpPdf.mockReset()
  saveHelpPdf.mockResolvedValue({ kind: 'canceled' })
  ;(window as unknown as { bible: unknown }).bible = { control: { saveHelpPdf } }
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const open = () => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root.render(<HelpPanel version="9.8.7" videos={[video]} onClose={() => {}} />))
}
const button = () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Save as PDF…')!
const save = () => act(async () => button().click())
const status = () => container.querySelector('[role="status"]')!.textContent

describe('Save as PDF in Help', () => {
  it('sends every topic, in order, each with a contents line that leads to it', async () => {
    open()
    const topics = [...container.querySelectorAll('h3')].map(h => h.textContent).filter(t => t !== 'Videos')
    await save()
    const doc = new DOMParser().parseFromString(saveHelpPdf.mock.calls[0]![0], 'text/html')
    expect(topics.length).toBeGreaterThan(25)
    expect([...doc.querySelectorAll('h2')].map(h => h.textContent)).toEqual(topics)
    const links = [...doc.querySelectorAll('.contents a')]
    expect(links.map(a => doc.querySelector(a.getAttribute('href')!)?.textContent)).toEqual(topics)
    expect(doc.querySelector('h1')!.textContent).toBe('Bible Display Help')
    expect(doc.body.textContent).toContain('version 9.8.7')
  })

  it('keeps every paragraph, list line and table row, and leaves out what only works in the app', async () => {
    open()
    const text = (root: ParentNode) => [...root.querySelectorAll('p:not(.watch-how), li, tr')].filter(e => !e.closest('.help-index')).map(e => e.textContent)
    const inHelp = text(container).filter(t => !t!.includes('Finding your way'))
    await save()
    const html = saveHelpPdf.mock.calls[0]![0]
    const doc = new DOMParser().parseFromString(html, 'text/html')
    doc.querySelector('.contents')!.remove()
    expect(text(doc)).toEqual(inHelp)
    expect(doc.querySelectorAll('button')).toHaveLength(0)
    expect(html).not.toContain('Finding your way')
    expect(html).not.toContain('Watch how')
  })

  it('says nothing after Cancel, and names the file once saved', async () => {
    open()
    await save()
    expect(status()).toBe('')
    saveHelpPdf.mockResolvedValue({ kind: 'saved', fileName: 'Help.pdf', openError: null })
    await save()
    expect(status()).toBe('Saved Help.pdf.')
  })

  it('says why it could not save, also when the app does not answer', async () => {
    open()
    saveHelpPdf.mockResolvedValue({ kind: 'error', message: 'The disk is full.' })
    await save()
    expect(status()).toBe('Could not save Help. The disk is full.')
    saveHelpPdf.mockRejectedValue(new Error('No answer.'))
    await save()
    expect(status()).toBe('Could not save Help. No answer.')
  })
})
