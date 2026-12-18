// @vitest-environment jsdom
import { act, useContext } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PanelWindowContext } from '../../src/renderer/src/control/panelWindow'
import { PopoutHostContext, type PopoutHost } from '../../src/renderer/src/control/popoutHost'
import { PopoutWindow } from '../../src/renderer/src/control/PopoutWindow'
import { stubWindowOpen } from '../helpers/fakePopouts'

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.head.querySelectorAll('style').forEach(s => s.remove())
  document.body.replaceChildren()
})

function WhichWindow() {
  const win = useContext(PanelWindowContext)
  return <p className="which">{win === window ? 'study window' : 'own window'}</p>
}

async function render(host: Partial<PopoutHost>, show = true, props: { onClosed?: () => void; onFailed?: () => void } = {}) {
  const value: PopoutHost = { style: {}, onKey: () => {}, onPopoutClosed: () => () => {}, ...host }
  const el = document.createElement('div')
  document.body.appendChild(el)
  root ??= createRoot(el)
  await act(async () =>
    root!.render(
      <PopoutHostContext.Provider value={value}>
        {show && (
          <PopoutWindow panel="commentary" onClosed={props.onClosed ?? (() => {})} onFailed={props.onFailed ?? (() => {})}>
            <WhichWindow />
          </PopoutWindow>
        )}
      </PopoutHostContext.Provider>,
    ),
  )
}

describe('PopoutWindow', () => {
  it('opens a window named for the section and draws the section in it', async () => {
    const windows = stubWindowOpen()
    await render({})
    expect(windows.open).toHaveBeenCalledWith('about:blank', 'popout:commentary', expect.any(String))
    const doc = windows.byName('popout:commentary')!.win.document
    expect(doc.title).toBe('Commentary — Bible Display')
    expect(doc.querySelector('#root .which')?.textContent).toBe('own window')
  })

  it('copies the stylesheets and keeps them in step', async () => {
    const style = document.createElement('style')
    style.textContent = '.a { color: red }'
    document.head.appendChild(style)
    const windows = stubWindowOpen()
    await render({})
    const doc = windows.byName('popout:commentary')!.win.document
    expect(doc.head.querySelector('style')?.textContent).toBe('.a { color: red }')
    await act(async () => {
      style.textContent = '.a { color: blue }'
      await new Promise(r => setTimeout(r, 0))
    })
    expect([...doc.head.querySelectorAll('style')].map(s => s.textContent)).toEqual(['.a { color: blue }'])
  })

  it('gives the window the study window’s colors, live', async () => {
    const windows = stubWindowOpen()
    await render({ style: { '--bg': '#111111' } as React.CSSProperties })
    const frame = () => windows.byName('popout:commentary')!.win.document.querySelector<HTMLElement>('.popout')!
    expect(frame().style.getPropertyValue('--bg')).toBe('#111111')
    await render({ style: { '--bg': '#ffffff' } as React.CSSProperties })
    expect(frame().style.getPropertyValue('--bg')).toBe('#ffffff')
  })

  it('passes keys pressed in the window to the study window', async () => {
    const windows = stubWindowOpen()
    const onKey = vi.fn()
    await render({ onKey })
    const win = windows.byName('popout:commentary')!.win
    win.dispatchEvent(new (win as Window & typeof globalThis).KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))
    expect(onKey).toHaveBeenCalledTimes(1)
    expect(onKey.mock.calls[0][0].key).toBe('PageDown')
  })

  it('reports a window the user closed, and closes its window quietly when it goes away', async () => {
    const windows = stubWindowOpen()
    const listeners = new Set<() => void>()
    const onPopoutClosed = vi.fn((_p: string, cb: () => void) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    })
    const onClosed = vi.fn()
    await render({ onPopoutClosed }, true, { onClosed })
    expect(onPopoutClosed).toHaveBeenCalledWith('commentary', expect.any(Function))
    listeners.forEach(cb => cb())
    expect(onClosed).toHaveBeenCalledTimes(1)
    await render({ onPopoutClosed }, false, { onClosed })
    expect(windows.opened[0].closed).toBe(true)
    expect(listeners.size).toBe(0)
  })

  it('reports a window that could not be opened', async () => {
    Object.defineProperty(window, 'open', { configurable: true, value: vi.fn(() => null) })
    const onFailed = vi.fn()
    await render({}, true, { onFailed })
    expect(onFailed).toHaveBeenCalledTimes(1)
  })
})
