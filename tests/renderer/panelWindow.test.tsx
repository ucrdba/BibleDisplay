// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeSize, PanelWindowContext } from '../../src/renderer/src/control/panelWindow'
import { fakeControlApi } from '../helpers/fakeControlApi'
import { RecentList } from '../../src/renderer/src/control/RecentList'

afterEach(() => document.body.replaceChildren())

function otherWindow(): Window {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  return frame.contentWindow!
}

describe('a section drawn in another window', () => {
  it('closes its menu on a click in that window', async () => {
    const win = otherWindow()
    const host = win.document.createElement('div')
    win.document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <PanelWindowContext.Provider value={win}>
          <RecentList items={['John 3:16']} selected={[]} onClick={() => {}} onContext={() => {}} onDelete={() => {}} onClear={() => {}} index={null} files={fakeControlApi()} onReplace={async () => {}} />
        </PanelWindowContext.Provider>,
      ),
    )
    const item = host.querySelector('li[role="option"] button')!
    await act(async () => item.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 5, clientY: 5 })))
    expect(host.querySelector('[role="menu"]')).not.toBeNull()
    await act(async () => win.document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    expect(host.querySelector('[role="menu"]')).toBeNull()
    act(() => root.unmount())
  })

  it('measures with the ResizeObserver of the element’s own window', () => {
    const win = otherWindow()
    const made: unknown[] = []
    Object.assign(win, { ResizeObserver: class { constructor(cb: unknown) { made.push(cb) } observe() {} disconnect() {} } })
    const cb = vi.fn()
    observeSize(win.document.body, cb)
    expect(made).toEqual([cb])
  })
})
