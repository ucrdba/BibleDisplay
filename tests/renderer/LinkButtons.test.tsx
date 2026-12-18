// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinkButtons } from '../../src/renderer/src/control/LinkButtons'
import type { OpenLinkResult, ResourceLink } from '../../src/shared/resourceLinks'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true }))
const LINKS: ResourceLink[] = [
  { id: 'guzik', name: 'Guzik', url: 'https://enduringword.com/bible-commentary/{enduringword}/', follows: true },
  { id: 'church', name: 'Sermons', url: 'https://example.org/', follows: false },
]
const buttons = () => [...host.querySelectorAll('button')]

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onOpen.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('LinkButtons', () => {
  it('has a button per link that opens it', async () => {
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 3 }} onOpen={onOpen} />))
    expect(buttons().map(b => b.textContent)).toEqual(['Guzik ↗', 'Sermons ↗'])
    expect(buttons()[0].title).toBe('Guzik: John 3')
    await act(async () => buttons()[0].click())
    expect(onOpen).toHaveBeenCalledWith('guzik')
  })

  it('disables following links when there is no chapter', () => {
    act(() => root.render(<LinkButtons links={LINKS} chapter={null} onOpen={onOpen} />))
    expect(buttons().map(b => b.disabled)).toEqual([true, false])
  })

  it('says when a link could not be opened', async () => {
    onOpen.mockResolvedValueOnce({ ok: false, error: 'No browser' })
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 3 }} onOpen={onOpen} />))
    await act(async () => buttons()[1].click())
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not open the link.')
  })

  it('says so when opening a link fails outright, and forgets it for another chapter', async () => {
    onOpen.mockRejectedValueOnce(new Error('boom'))
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 3 }} onOpen={onOpen} />))
    await act(async () => buttons()[1].click())
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not open the link.')
    act(() => root.render(<LinkButtons links={LINKS} chapter={{ bookId: 43, chapter: 4 }} onOpen={onOpen} />))
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows nothing without links', () => {
    act(() => root.render(<LinkButtons links={[]} chapter={null} onOpen={onOpen} />))
    expect(host.innerHTML).toBe('')
  })
})
