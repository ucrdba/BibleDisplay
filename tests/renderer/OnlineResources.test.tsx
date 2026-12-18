// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OnlineResources } from '../../src/renderer/src/control/OnlineResources'
import { DEFAULT_LINKS, type OpenLinkResult, type ResourceLink } from '../../src/shared/resourceLinks'

let root: Root
let host: HTMLDivElement
const onLinks = vi.fn()
const onTry = vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true }))

function render(links: ResourceLink[] = DEFAULT_LINKS.map(l => ({ ...l }))) {
  act(() => root.render(<OnlineResources links={links} onLinks={onLinks} onTry={onTry} />))
}
const button = (label: string) => [...host.querySelectorAll('button')].find(b => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)
const click = (el: Element | undefined) => act(() => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
const form = () => host.querySelector('form')!
const input = (label: string) => [...form().querySelectorAll('label')].find(l => l.textContent?.trim().startsWith(label))!.querySelector('input')!
function type(el: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const lastLinks = () => onLinks.mock.calls.at(-1)![0] as ResourceLink[]

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onLinks.mockClear()
  onTry.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('OnlineResources', () => {
  it('lists the links with Try it, Edit and Remove', () => {
    render()
    expect([...host.querySelectorAll('.links__name')].map(n => n.textContent)).toEqual(['Guzik (Enduring Word)', 'Chuck Smith (Blue Letter Bible)'])
    click(button('Remove Guzik (Enduring Word)'))
    expect(lastLinks().map(l => l.id)).toEqual(['chuck-smith'])
  })

  it('tries a saved link and says when it could not open', async () => {
    onTry.mockResolvedValueOnce({ ok: false, error: 'No browser' })
    render()
    await act(async () => void button('Try it')!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(onTry).toHaveBeenCalledWith('guzik')
    expect(host.querySelector('[role="alert"]')!.textContent).toBe('Could not open the link: No browser')
  })

  it('adds a link that follows the passage, showing what it opens', () => {
    render()
    click(button('Add link'))
    type(input('Name'), 'Bible Hub')
    type(input('Web address'), 'https://biblehub.com/{book}/{chapter}.htm')
    click(input('Follows the passage'))
    expect(form().textContent).toContain('John 3 opens: https://biblehub.com/john/3.htm')
    click(button('Save'))
    expect(lastLinks().at(-1)).toMatchObject({ name: 'Bible Hub', url: 'https://biblehub.com/{book}/{chapter}.htm', follows: true })
    expect(lastLinks()).toHaveLength(3)
  })

  it('warns about unknown codes and refuses an address that is not http(s)', () => {
    render()
    click(button('Add link'))
    type(input('Name'), 'Mine')
    click(input('Follows the passage'))
    type(input('Web address'), 'biblehub.com/{verse}')
    expect(form().textContent).toContain('Not a code this app knows: {verse}')
    click(button('Save'))
    expect(form().querySelector('[role="alert"]')!.textContent).toBe('The address must start with http:// or https://')
    expect(onLinks).not.toHaveBeenCalled()
  })

  it('edits a link in place', () => {
    render()
    click(host.querySelectorAll('.links__item')[1].querySelector('button:nth-of-type(2)')!)
    type(input('Name'), 'Chuck Smith')
    click(button('Save'))
    expect(lastLinks().map(l => l.name)).toEqual(['Guzik (Enduring Word)', 'Chuck Smith'])
  })

  it('shows the codes help when the link follows the passage', () => {
    render()
    click(button('Add link'))
    click(input('Follows the passage'))
    expect(form().textContent).toContain('Codes: {book} john · {Book} John · {osis} John · {chapter} 3 · {chapter:3} 003 · {enduringword} john-3 · {c2000} Jhn/Jhn_003')
  })

  it('stops adding at 20 links', () => {
    render(Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, name: `Link ${i}`, url: 'https://x.org', follows: false })))
    expect(button('Add link')!.disabled).toBe(true)
    expect(host.textContent).toContain('You can keep up to 20 links.')
  })
})
