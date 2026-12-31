// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { helpDocument } from '../../src/renderer/src/control/helpDocument'
import { settle } from '../helpers/renderHook'
import { button, click, closeStudyWindow, find, openStudyWindow } from '../helpers/studyWindow'

const scrolled = vi.fn()
beforeEach(async () => {
  scrolled.mockClear()
  Element.prototype.scrollIntoView = function () {
    scrolled(this.textContent)
  }
  await openStudyWindow({})
  await click(button('? Help'))
  await settle()
})
afterEach(closeStudyWindow)

const toggle = () => find('.help-index__toggle') as HTMLButtonElement
const list = () => find('.help-index ul') as HTMLUListElement
const names = () => [...list().querySelectorAll('button')].map(b => b.textContent)
const subject = (name: string) => [...list().querySelectorAll('button')].find(b => b.textContent === name)!

describe('the Help index', () => {
  it('lists every subject once, in alphabetical order', () => {
    const headings = [...document.querySelectorAll('.help-panel h3')].map(h => h.textContent)
    expect([...names()].sort()).toEqual([...headings, 'Release notes'].sort())
    expect(names()[0]).toBe('Bible dictionary')
    // "The window" is under W.
    expect(names().indexOf('The window')).toBe(names().indexOf('Yearly reading plan') - 1)
  })

  it('folds and opens', async () => {
    expect(toggle().getAttribute('aria-expanded')).toBe('true')
    await click(toggle())
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    expect(list().hidden).toBe(true)
    await click(toggle())
    expect(list().hidden).toBe(false)
  })

  it('goes to a subject and folds', async () => {
    await click(subject('Maps'))
    expect(scrolled.mock.calls).toEqual([['Maps']])
    expect(list().hidden).toBe(true)
    expect(document.activeElement?.textContent).toBe('Maps')
  })

  it('opens the folded list of videos when it goes there', async () => {
    const videos = find('.help-panel details') as HTMLDetailsElement
    videos.open = false
    await click(subject('Videos'))
    expect(videos.open).toBe(true)
  })

  it('opens the release notes', async () => {
    await click(subject('Release notes'))
    expect(find('.release-notes')).not.toBeNull()
  })

  it('stays out of the PDF', () => {
    const pdf = helpDocument(find('.help-panel') as HTMLElement)
    expect(pdf).not.toContain('help-index')
    expect(pdf).not.toContain('<summary>')
  })
})
