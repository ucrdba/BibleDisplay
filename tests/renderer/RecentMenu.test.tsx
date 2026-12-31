// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RecentList } from '../../src/renderer/src/control/RecentList'
import { WorkButtonsContext } from '../../src/renderer/src/control/WorkChoices'
import type { RecentFileResult } from '../../src/shared/recentList'
import type { SaveResult } from '../../src/shared/types'
import { createIndex } from '../../src/shared/bibleIndex'
import { COUNTS } from '../helpers/fakeControlApi'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const bible = createIndex(COUNTS)
let root: Root | null = null
let host: HTMLDivElement

function render(items: string[], o: { menu?: boolean; selected?: number[]; saved?: SaveResult; opened?: RecentFileResult; replace?: () => Promise<void> } = {}) {
  const calls = {
    onContext: vi.fn(),
    onDelete: vi.fn(),
    onClear: vi.fn(),
    onReplace: vi.fn(o.replace ?? (async (_: string[]) => {})),
    saveTextFile: vi.fn(async (_n: string, _c: string): Promise<SaveResult> => o.saved ?? { kind: 'canceled' }),
    openRecentFile: vi.fn(async (): Promise<RecentFileResult> => o.opened ?? { kind: 'canceled' }),
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(<WorkButtonsContext.Provider value={o.menu ? 'menu' : 'buttons'}><RecentList items={items} selected={o.selected ?? []} index={bible} files={calls} onClick={() => {}} {...calls} /></WorkButtonsContext.Provider>))
  return calls
}
const file = (text: string): RecentFileResult => ({ kind: 'ok', fileName: 'Romans.txt', text })
const rightClick = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))
const space = () => host.querySelector('.list--recent')!
const menu = () => [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
const labels = () => menu().map(b => b.textContent)
const choose = (label: string) => act(async () => menu().find(b => b.textContent === label)!.click())
const press = (label: string) => act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === label)!.click())

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
})

describe('the right-click menu of Recent', () => {
  it('has Delete on a line only', async () => {
    const calls = render(['jn 3:16', 'ps 23'], { selected: [0, 1] })
    rightClick(space())
    expect(labels()).toEqual(['Save list…', 'Open list…', 'Clear list'])
    rightClick(host.querySelectorAll('[role="option"] button')[1])
    expect(calls.onContext).toHaveBeenCalledWith(1)
    expect(labels()).toEqual(['Delete 2 items', 'Save list…', 'Open list…', 'Clear list'])
    await choose('Delete 2 items')
    expect(calls.onDelete).toHaveBeenCalledOnce()
    expect(menu()).toEqual([])
  })

  it('opens under the arrow beside Clear list too, with Clear list ready to press', async () => {
    render(['jn 3:16'], { menu: true })
    const arrow = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!
    const click = () =>
      act(() => {
        arrow.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
        arrow.click()
      })
    click()
    expect(labels()).toEqual(['Save list…', 'Open list…', 'Clear list'])
    expect(document.activeElement?.textContent).toBe('Clear list')
    expect(arrow.getAttribute('aria-expanded')).toBe('true')
    click()
    expect(menu()).toEqual([])
    click()
    await choose('Clear list')
    expect(host.textContent).toContain('Clear all 1 recent entry?')
  })

  it('the arrow works when the list is empty, to open one', async () => {
    const calls = render([], { menu: true, opened: file('rom 5:8') })
    act(() => host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!.click())
    await choose('Open list…')
    expect(calls.onReplace).toHaveBeenCalledWith(['rom 5:8'])
  })

  it('has them as buttons too', async () => {
    render(['jn 3:16'], { saved: { kind: 'saved', fileName: 'Love.txt' } })
    expect([...host.querySelectorAll('.button-row button')].map(b => b.textContent)).toEqual(['Save list…', 'Open list…', 'Clear list'])
    await press('Save list…')
    expect(host.textContent).toContain('Saved: Love.txt')
  })

  it('can only open when the list is empty', () => {
    render([])
    rightClick(space())
    expect(menu().map(b => b.disabled)).toEqual([true, false, true])
  })

  it('asks before clearing', async () => {
    const calls = render(['jn 3:16'])
    rightClick(space())
    await choose('Clear list')
    expect(calls.onClear).not.toHaveBeenCalled()
    await press('Clear')
    expect(calls.onClear).toHaveBeenCalledOnce()
  })

  it('saves the whole list, and says so', async () => {
    const calls = render(['jn 3:16', 'ps 23'], { selected: [1], saved: { kind: 'saved', fileName: 'Love.txt' } })
    rightClick(space())
    await choose('Save list…')
    expect(calls.saveTextFile).toHaveBeenCalledWith('Recent verses.txt', 'jn 3:16\r\nps 23\r\n')
    expect(host.textContent).toContain('Saved: Love.txt')
  })

  it('says why it could not save', async () => {
    render(['jn 3:16'], { saved: { kind: 'error', message: 'disk full' } })
    rightClick(space())
    await choose('Save list…')
    expect(host.textContent).toContain('Could not save: disk full')
  })

  it('asks before an opened list replaces this one', async () => {
    const calls = render(['jn 3:16'], { opened: file('rom 5:8\nrom 8:28\nmilk') })
    rightClick(space())
    await choose('Open list…')
    expect(host.textContent).toContain('Replace the 1 recent entry with the 2 in Romans.txt?')
    await press('Cancel')
    expect(calls.onReplace).not.toHaveBeenCalled()
    rightClick(space())
    await choose('Open list…')
    await press('Replace')
    expect(calls.onReplace).toHaveBeenCalledWith(['rom 5:8', 'rom 8:28'])
    expect(host.textContent).toContain('Opened 2 entries from Romans.txt. 1 line was not a verse.')
  })

  it('opens at once into an empty list, and says what did not fit', async () => {
    const lines = Array.from({ length: 52 }, (_, i) => `ps ${i + 1}`)
    const calls = render([], { opened: file(lines.join('\n')) })
    rightClick(space())
    await choose('Open list…')
    expect(calls.onReplace).toHaveBeenCalledWith(lines.slice(0, 50))
    expect(host.textContent).toContain('Recent holds 50, so 2 more were left out.')
  })

  it('leaves Recent alone when the file has no verses, cannot be read, or none was picked', async () => {
    for (const [opened, says] of [
      [file('milk\neggs'), 'No verses were found in Romans.txt.'],
      [{ kind: 'error', message: 'Could not read the file: gone' }, 'Could not read the file: gone'],
      [{ kind: 'canceled' }, ''],
    ] as [RecentFileResult, string][]) {
      const calls = render(['jn 3:16'], { opened })
      rightClick(space())
      await choose('Open list…')
      expect(calls.onReplace).not.toHaveBeenCalled()
      expect(host.querySelector('[role="status"]')?.textContent ?? '').toBe(says)
      act(() => root!.unmount())
    }
  })

  it('says so when the list could not be replaced', async () => {
    render([], { opened: file('rom 5:8'), replace: () => Promise.reject(new Error('locked')) })
    rightClick(space())
    await choose('Open list…')
    expect(host.textContent).toContain('Something went wrong: locked')
  })
})
