// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { goToVerse, verseInView } from '../../src/renderer/src/control/followVerse'

/** A pane 400 high showing from 100 to 500, holding verses at the given places on the screen. */
function pane(verses: Record<string, [top: number, bottom: number]>, height = 400) {
  const el = document.createElement('div')
  Object.defineProperty(el, 'clientHeight', { value: height })
  el.getBoundingClientRect = () => ({ top: 100, bottom: 100 + height }) as DOMRect
  el.scrollTop = 1000
  for (const [key, [top, bottom]] of Object.entries(verses)) {
    const v = document.createElement('span')
    v.className = 'reading__verse'
    v.innerHTML = `<span data-verse-key="${key}"></span>`
    v.getBoundingClientRect = () => ({ top, bottom, height: bottom - top }) as DOMRect
    el.append(v)
  }
  el.scrollTo = scrollTo as never
  return el
}
const scrollTo = vi.fn()
beforeEach(() => scrollTo.mockClear())

describe('verseInView', () => {
  it('is true when any of the verse shows, and while the pane is hidden behind a map', () => {
    const el = pane({ a: [450, 600], b: [500, 560], c: [20, 100] })
    expect([verseInView(el, 'a'), verseInView(el, 'b'), verseInView(el, 'c'), verseInView(el, 'none')]).toEqual([true, false, false, false])
    expect(verseInView(pane({ b: [0, 0] }, 0), 'b')).toBe(true)
  })
})

describe('goToVerse', () => {
  it('leaves a verse that shows whole where it is', () => {
    goToVerse(pane({ a: [120, 480] }), 'a')
    expect(scrollTo).not.toHaveBeenCalled()
  })
  it('puts one that does not a fifth of the way down', () => {
    goToVerse(pane({ a: [480, 560] }), 'a')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000 + 380 - 80, behavior: 'smooth' })
    goToVerse(pane({ a: [-300, -200] }), 'a')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000 - 400 - 80, behavior: 'smooth' })
  })
  it('can keep room below for what comes next', () => {
    goToVerse(pane({ a: [300, 420] }), 'a', 0.25)
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000 + 200 - 80, behavior: 'smooth' })
    scrollTo.mockClear()
    goToVerse(pane({ a: [300, 390] }), 'a', 0.25)
    expect(scrollTo).not.toHaveBeenCalled()
  })
  it('keeps clear of a heading that stays at the top', () => {
    const el = pane({})
    el.innerHTML = '<section class="verse-group"><h2 class="verse-heading"></h2><span class="verse"><span data-verse-key="a"></span></span></section>'
    el.querySelector('h2')!.getBoundingClientRect = () => ({ height: 100 }) as DOMRect
    el.querySelector('.verse')!.getBoundingClientRect = () => ({ top: 120, bottom: 180, height: 60 }) as DOMRect
    expect(verseInView(el, 'a')).toBe(false)
    goToVerse(el, 'a')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1000 + 20 - 100, behavior: 'smooth' })
  })
  it('puts one taller than the pane at the top', () => {
    goToVerse(pane({ a: [480, 1200] }), 'a')
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1380, behavior: 'smooth' })
  })
})
