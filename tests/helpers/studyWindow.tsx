import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ControlScreen } from '../../src/renderer/src/control/ControlScreen'
import type { ControlApi } from '../../src/shared/api'
import { fakeControlApi } from './fakeControlApi'
import { settle } from './renderHook'

let root: Root | null = null
let host: HTMLElement

/** Opens the whole study window on a fake api. Tests using it must mock useSearch, which needs a real worker. */
export async function openStudyWindow(overrides: Partial<ControlApi> = {}) {
  const api = fakeControlApi(overrides)
  Object.assign(globalThis, {
    __APP_VERSION__: 'test',
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  })
  Element.prototype.scrollTo = () => {}
  host = document.createElement('div')
  document.body.replaceChildren(host)
  root = createRoot(host)
  await settle(() => root!.render(<ControlScreen />))
  await settle()
  return api
}

export function closeStudyWindow() {
  act(() => root?.unmount())
  root = null
}

export const find = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)
export const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)]

/** A button by its text or title. */
export const button = (label: string) =>
  (all('button') as HTMLButtonElement[]).find(b => b.textContent?.trim() === label || b.title === label)

export async function click(target: HTMLElement | null | undefined, mods: MouseEventInit = {}) {
  if (!target) throw new Error('Nothing to click')
  await settle(() => target.dispatchEvent(new MouseEvent('click', { bubbles: true, ...mods })))
}

/** The text node holding the start of a verse in the reading pane. */
function verseText(key: string): Node {
  const walker = document.createTreeWalker(find(`.reading [data-verse-key="${key}"] [data-offset]`)!, NodeFilter.SHOW_TEXT)
  return walker.nextNode()!
}

const mouseUp = (node: Node) =>
  settle(() => node.parentElement!.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 5, clientY: 5 })))

/** Clicks the first word of a verse. jsdom has no layout, so every word is placed under the pointer. */
export async function clickWord(key: string) {
  window.getSelection()!.removeAllRanges()
  const node = verseText(key)
  Object.assign(document, { caretPositionFromPoint: () => ({ offsetNode: node, offset: 1 }) })
  Range.prototype.getClientRects = () => [new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList
  await mouseUp(node)
}

/** Drags across the first word of a verse. */
export async function dragWord(key: string) {
  const node = verseText(key)
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 10, 10)
  window.getSelection()!.setBaseAndExtent(node, 0, node, 3)
  await mouseUp(node)
}

export async function type(selector: string, value: string) {
  const el = find<HTMLInputElement>(selector)!
  await settle(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export async function press(key: string, init: KeyboardEventInit = {}, target: Element = document.body) {
  await settle(() => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })))
}

export const VERSE_BOX = '.ref-input__input'

/** Types a reference in the verse box and shows it. */
export async function show(reference: string) {
  await type(VERSE_BOX, reference)
  await click(button('Show'))
}

export const title = () => find('.reading-pane__title')!.textContent
export const marked = () => all('.reading__verse.is-selected [data-verse-key]').map(e => e.dataset.verseKey)
export const passages = () => all('.passages .link-btn').map(e => e.textContent)
