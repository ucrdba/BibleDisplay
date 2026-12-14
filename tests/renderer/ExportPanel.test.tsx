// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExportPanel } from '../../src/renderer/src/control/ExportPanel'
import { createIndex } from '../../src/shared/bibleIndex'
import { BOOKS } from '../../src/shared/books'
import type { ExportProgress, ExportRequest } from '../../src/shared/exportSelection'
import type { SaveResult } from '../../src/shared/types'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const index = createIndex(Object.fromEntries(BOOKS.map(b => [b.id, Array<number>(b.chapters).fill(30)])))

let host: HTMLDivElement
let root: Root
let finish: (r: SaveResult) => void
let sendProgress: (p: ExportProgress) => void
const onExport = vi.fn((_request: ExportRequest) => new Promise<SaveResult>(resolve => (finish = resolve)))
const onCancel = vi.fn()
const onClose = vi.fn()
const onProgress = (cb: (p: ExportProgress) => void) => {
  sendProgress = cb
  return () => {}
}

const show = (props: Partial<ComponentProps<typeof ExportPanel>> = {}) =>
  act(() =>
    root.render(
      <ExportPanel
        index={index}
        strongsAvailable
        onExport={onExport}
        onCancel={onCancel}
        onProgress={onProgress}
        onClose={onClose}
        {...props}
      />,
    ),
  )
const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)!
const field = (text: string) =>
  [...host.querySelectorAll('label')].find(l => l.textContent === text)?.querySelector('input') as HTMLInputElement
const click = (el: HTMLElement) => act(() => el.click())
const type = (text: string) =>
  act(() => {
    const input = host.querySelector<HTMLInputElement>('.export-passages')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pressEsc = () => {
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  act(() => void host.dispatchEvent(e))
  return e
}
const settle = (r: SaveResult) => act(async () => finish(r))
const status = () => host.querySelector('[role=status]')!.textContent

beforeEach(() => {
  vi.clearAllMocks()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('ExportPanel', () => {
  it('exports ticked books in Bible order', () => {
    show()
    expect(button('Export…').disabled).toBe(true)
    click(field('John'))
    click(field('Genesis'))
    click(button('Export…'))
    expect(onExport).toHaveBeenCalledWith({
      selection: { kind: 'books', bookIds: [1, 43] },
      format: 'pdf',
      size: 'standard',
      strongs: false,
    })
  })

  it('takes the keyboard focus when it opens, so typing cannot land in the verse box behind it', () => {
    const behind = document.body.appendChild(document.createElement('input'))
    behind.focus()
    show()
    expect(host.contains(document.activeElement)).toBe(true)
    behind.remove()
  })

  it('replaces the ticks with a set, or none', () => {
    show()
    click(field('Genesis'))
    const sets = { 'Whole Bible': 66, 'Old Testament': 39, 'New Testament': 27, Gospels: 4, None: 0 }
    for (const [label, count] of Object.entries(sets)) {
      click(button(label))
      expect(host.querySelectorAll('.export-books input:checked')).toHaveLength(count)
    }
  })

  it('exports typed passages, and only when they are all valid', () => {
    show()
    click(field('Passages'))
    expect(button('Export…').disabled).toBe(true)
    type('jn 3:16, xyz 4')
    expect(host.textContent).toContain('Unknown book "xyz"')
    expect(button('Export…').disabled).toBe(true)
    type('jn 3:16')
    click(button('Export…'))
    expect(onExport.mock.calls[0][0].selection).toEqual({
      kind: 'passages',
      passages: [{ label: 'John 3:16', bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 }],
    })
  })

  it('keeps what was entered when switching modes', () => {
    show()
    click(field('Genesis'))
    click(field('Passages'))
    type('ps 23')
    click(field('Books'))
    expect(field('Genesis').checked).toBe(true)
    click(field('Passages'))
    expect(host.querySelector<HTMLInputElement>('.export-passages')!.value).toBe('ps 23')
  })

  it("offers text size and Strong's numbers for PDFs only", () => {
    show()
    click(field('Genesis'))
    click(field('Large print'))
    click(field("Include Strong's numbers"))
    click(button('Export…'))
    expect(onExport.mock.calls[0][0]).toMatchObject({ format: 'pdf', size: 'large', strongs: true })
  })

  it("hides them for plain text, which never has Strong's numbers", () => {
    show()
    click(field('Genesis'))
    click(field("Include Strong's numbers"))
    click(field('Plain text'))
    expect(field('Large print')).toBeUndefined()
    expect(field("Include Strong's numbers")).toBeUndefined()
    click(button('Export…'))
    expect(onExport.mock.calls[0][0]).toMatchObject({ format: 'text', strongs: false })
  })

  it("hides the Strong's option when there is no Strong's data", () => {
    show({ strongsAvailable: false })
    expect(field("Include Strong's numbers")).toBeUndefined()
  })

  it('warns about very large exports', () => {
    show()
    click(button('Whole Bible'))
    expect(host.textContent).not.toContain('thousands of pages')
    click(field('Large print'))
    expect(host.textContent).toContain('Large print of this much text can run to thousands of pages.')
  })

  it('shows progress, then the result', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    act(() => sendProgress({ done: 5, total: 10 }))
    const bar = host.querySelector('progress')!
    expect([bar.value, bar.max]).toEqual([5, 10])
    expect(host.querySelector('fieldset')!.disabled).toBe(true)
    await settle({ kind: 'saved', fileName: 'KJV Genesis.pdf' })
    expect(status()).toBe('Saved: KJV Genesis.pdf')
    expect(host.querySelector('fieldset')!.disabled).toBe(false)

    click(button('Export…'))
    await settle({ kind: 'error', message: 'disk full' })
    expect(status()).toBe('Could not export: disk full')
  })

  it('says so after Cancel, but not after closing the Save dialog', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    await settle({ kind: 'canceled' })
    expect(status()).toBe('')
    click(button('Export…'))
    click(button('Cancel'))
    expect(onCancel).toHaveBeenCalledOnce()
    await settle({ kind: 'canceled' })
    expect(status()).toBe('Export canceled')
  })

  it('closes on Esc only when idle, and always keeps Esc from the rest of the app', async () => {
    show()
    click(field('Genesis'))
    click(button('Export…'))
    expect(pressEsc().defaultPrevented).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    expect(host.querySelector<HTMLButtonElement>('[aria-label="Close export"]')!.disabled).toBe(true)
    await settle({ kind: 'canceled' })
    expect(pressEsc().defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledOnce()
  })
})
