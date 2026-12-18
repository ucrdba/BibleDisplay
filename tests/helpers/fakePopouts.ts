import { vi } from 'vitest'

export interface OpenedWindow {
  name: string
  win: Window
  closed: boolean
}

/** Makes window.open return a same-page iframe's window, as Electron gives a same-origin child window. */
export function stubWindowOpen() {
  const opened: OpenedWindow[] = []
  const open = vi.fn((_url?: string | URL, name?: string) => {
    const frame = document.createElement('iframe')
    document.body.appendChild(frame)
    const win = frame.contentWindow!
    const entry: OpenedWindow = { name: name ?? '', win, closed: false }
    Object.defineProperty(win, 'close', {
      configurable: true,
      value: () => {
        entry.closed = true
        frame.remove()
      },
    })
    opened.push(entry)
    return win
  })
  Object.defineProperty(window, 'open', { configurable: true, value: open })
  return { open, opened, byName: (name: string) => opened.find(o => o.name === name && !o.closed) }
}
