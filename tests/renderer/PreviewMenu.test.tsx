// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PreviewMenu } from '../../src/renderer/src/control/PreviewMenu'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const noop = () => {}
const selection = (canSave: boolean) => ({ canSave, onSaveList: noop, onSaveText: noop, onPrint: noop, onAddRecent: noop, onAddToLesson: noop, onClear: noop })
const props = (canSave: boolean) => ({
  x: 10,
  y: 20,
  onClose: noop,
  selection: selection(canSave),
})

describe('PreviewMenu', () => {
  it('lists Save verse list, Save verse text, Print, then Add to Recent, Add to lesson and Clear', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(true)} />)
    const at = (s: string) => out.indexOf(s)
    expect(at('Save verse list')).toBeGreaterThan(-1)
    expect(at('Save verse list')).toBeLessThan(at('Save verse text'))
    expect(at('Save verse text')).toBeLessThan(at('Print'))
    expect(at('Print')).toBeLessThan(at('context-menu__sep'))
    expect(at('context-menu__sep')).toBeLessThan(at('>Add to Recent<'))
    expect(at('>Add to Recent<')).toBeLessThan(at('>Add to lesson<'))
    expect(at('>Add to lesson<')).toBeLessThan(at('>Clear<'))
    expect(out).not.toContain('disabled')
  })

  it('disables every item when nothing is shown', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} />)
    expect(out.match(/disabled=""/g)).toHaveLength(6)
    expect(out).toMatch(/disabled=""[^>]*>Add to Recent</)
    expect(out).toMatch(/disabled=""[^>]*>Add to lesson</)
    expect(out).toMatch(/disabled=""[^>]*>Clear</)
  })

  describe('clicking Clear', () => {
    let root: Root | null = null
    afterEach(() => {
      act(() => root?.unmount())
      root = null
      document.body.replaceChildren()
    })

    it('closes the menu and clears', () => {
      const calls: string[] = []
      const onClose = vi.fn(() => calls.push('close'))
      const onClear = vi.fn(() => calls.push('clear'))
      const host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      act(() => root!.render(<PreviewMenu {...props(true)} onClose={onClose} selection={{ ...selection(true), onClear }} />))
      const clearButton = [...host.querySelectorAll('button')].find(b => b.textContent === 'Clear')!
      act(() => clearButton.click())
      expect(calls).toEqual(['close', 'clear'])
    })

    it('closes the menu and adds to Recent', () => {
      const calls: string[] = []
      const onClose = vi.fn(() => calls.push('close'))
      const onAddRecent = vi.fn(() => calls.push('recent'))
      const host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      act(() => root!.render(<PreviewMenu {...props(true)} onClose={onClose} selection={{ ...selection(true), onAddRecent }} />))
      const button = [...host.querySelectorAll('button')].find(b => b.textContent === 'Add to Recent')!
      act(() => button.click())
      expect(calls).toEqual(['close', 'recent'])
    })

    it('closes the menu and adds to the lesson', () => {
      const calls: string[] = []
      const onClose = vi.fn(() => calls.push('close'))
      const onAddToLesson = vi.fn(() => calls.push('lesson'))
      const host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      act(() => root!.render(<PreviewMenu {...props(true)} onClose={onClose} selection={{ ...selection(true), onAddToLesson }} />))
      const button = [...host.querySelectorAll('button')].find(b => b.textContent === 'Add to lesson')!
      act(() => button.click())
      expect(calls).toEqual(['close', 'lesson'])
    })
  })
})

describe('PreviewMenu verse audio', () => {
  const actions = (o: { fixed?: boolean; canMark?: boolean } = {}) => ({
    verse: 16,
    fixed: o.fixed ?? false,
    canMark: o.canMark ?? false,
    onPlay: vi.fn(),
    onMark: vi.fn(),
    onEarlier: vi.fn(),
    onLater: vi.fn(),
    onAutomatic: vi.fn(),
  })

  it('puts Play from verse first, then the corrections, above the other items, never disabled', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} verseAudio={actions({ fixed: true, canMark: true })} />)
    const at = (s: string) => out.indexOf(s)
    expect(at('>Play from verse 16<')).toBeGreaterThan(-1)
    expect(at('>Play from verse 16<')).toBeLessThan(at('>Verse 16 starts here<'))
    expect(at('>Verse 16 starts here<')).toBeLessThan(at('>Start ½ second earlier<'))
    expect(at('>Start ½ second earlier<')).toBeLessThan(at('>Start ½ second later<'))
    expect(at('>Start ½ second later<')).toBeLessThan(at('>Use the automatic time<'))
    expect(at('>Use the automatic time<')).toBeLessThan(at('Save verse list'))
    expect(out.match(/disabled/g)).toHaveLength(6)
  })

  it('offers Verse N starts here only while the audio is playing or paused, and the automatic time only after a correction', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(true)} verseAudio={actions()} />)
    expect(out).toContain('Play from verse 16')
    expect(out).not.toContain('starts here')
    expect(out).not.toContain('Use the automatic time')
  })

  it('has no verse audio items without them', () => {
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} verseAudio={null} />)).not.toContain('Play from verse')
  })
})

describe('Add note…', () => {
  it('is there for a verse, also when nothing is selected, and not otherwise', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} onAddNote={noop} />)
    expect(out).toMatch(/<button(?![^>]*disabled)[^>]*>Add note…</)
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} />)).not.toContain('Add note')
  })
})

describe('Look up', () => {
  it('names the article, and is there only when there is one', () => {
    const out = renderToStaticMarkup(<PreviewMenu {...props(false)} lookUp={{ heading: 'Nicodemus', onLookUp: noop }} />)
    expect(out).toMatch(/<button(?![^>]*disabled)[^>]*>Look up “Nicodemus”</)
    expect(renderToStaticMarkup(<PreviewMenu {...props(true)} />)).not.toContain('Look up')
  })
})
