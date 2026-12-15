// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapsPanel } from '../../src/renderer/src/control/MapsPanel'
import type { ChapterRef } from '../../src/shared/chapters'
import { SAMPLE_MAPS } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn()
const onShow = vi.fn()

function render(chapter: ChapterRef | null, presenting = false) {
  act(() => root.render(<MapsPanel maps={SAMPLE_MAPS} chapter={chapter} presenting={presenting} onOpen={onOpen} onShow={onShow} />))
}
const texts = (selector: string) => [...host.querySelectorAll(selector)].map(e => e.textContent)
const item = (title: string, within = '.maps__all') =>
  [...host.querySelectorAll<HTMLElement>(`${within} .maps__item`)].find(b => b.textContent?.startsWith(title))!
const fire = (el: Element, event: Event) => act(() => void el.dispatchEvent(event))
const click = (el: Element) => fire(el, new MouseEvent('click', { bubbles: true }))
const buttonText = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === label)

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onOpen.mockClear()
  onShow.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapsPanel', () => {
  it("lists the chapter's maps first, closest first, then all maps by period", () => {
    render({ bookId: 44, chapter: 13 })
    expect(host.querySelector('.maps__chapter h4')!.textContent).toBe('For Acts 13')
    expect(texts('.maps__chapter .maps__item')).toEqual(['Acts 13 Biblica', "Paul's Journeys Biblica"])
    expect(texts('.maps__all h4')).toEqual(['Patriarchs and Exodus', 'Life of Jesus', 'Acts and the Letters'])
    expect(item('Palestine in the time of Christ').textContent).toContain('Smith 1915')
  })

  it('shows no chapter part when no map is tagged with the chapter', () => {
    render({ bookId: 1, chapter: 1 })
    expect(host.querySelector('.maps__chapter')).toBeNull()
  })

  it('shows no chapter part without a chapter', () => {
    render(null)
    expect(host.querySelector('.maps__chapter')).toBeNull()
    expect(texts('.maps__all .maps__item')).not.toHaveLength(0)
  })

  it('filters all maps by title, but not the chapter part', () => {
    render({ bookId: 44, chapter: 13 })
    const input = host.querySelector<HTMLInputElement>('.maps__filter')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'exodus')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(texts('.maps__all .maps__item')).toEqual(['The Exodus and Conquest of Canaan Biblica'])
    expect(texts('.maps__chapter .maps__item')).toHaveLength(2)
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'nineveh')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(host.querySelector('.maps__all')!.textContent).toContain('No map titles contain')
  })

  it('selects a map and shows its picture with Open; Show on display only while presenting', () => {
    render({ bookId: 1, chapter: 1 })
    expect(host.querySelector('.maps__preview')).toBeNull()
    click(item('Acts 13'))
    expect(item('Acts 13').getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector('.maps__preview img')!.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(buttonText('Show on display')).toBeUndefined()
    click(buttonText('Open')!)
    expect(onOpen).toHaveBeenCalledWith('biblica-acts-13')
    render({ bookId: 1, chapter: 1 }, true)
    click(buttonText('Show on display')!)
    expect(onShow).toHaveBeenCalledWith('biblica-acts-13')
  })

  it('opens a map with a double-click or Enter', () => {
    render({ bookId: 1, chapter: 1 })
    fire(item('Acts 13'), new MouseEvent('dblclick', { bubbles: true }))
    expect(onOpen).toHaveBeenLastCalledWith('biblica-acts-13')
    fire(item("Paul's Journeys"), new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(onOpen).toHaveBeenLastCalledWith('biblica-pauls-journeys')
  })
})
