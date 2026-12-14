/** The parts of a BrowserWindow used here. */
export interface WindowLike {
  once(event: 'ready-to-show', cb: () => void): unknown
  on(event: 'resize' | 'resized' | 'moved' | 'close' | 'closed', cb: () => void): unknown
  close(): void
}

interface Events {
  /** The window is ready to be placed on its monitor and shown. */
  onReady(): void
  onResize(): void
  /** The user finished moving or resizing the window, or is closing it. */
  onUserMoved(): void
  /** The window was closed some way other than stop(), e.g. with Alt+F4. */
  onClosed(): void
}

/** Opens and closes the display window. At most one is current at a time. */
export class DisplayWindow<W extends WindowLike> {
  private win: W | null = null

  constructor(
    private readonly create: () => W,
    private readonly events: Events,
  ) {}

  get current(): W | null {
    return this.win
  }

  start(): void {
    if (this.win) return
    const win = this.create()
    this.win = win
    // A window that stop() has let go of may still send events while it closes; they no longer matter.
    const whileCurrent = (cb: () => void) => () => {
      if (this.win === win) cb()
    }
    win.once('ready-to-show', whileCurrent(this.events.onReady))
    win.on('resize', whileCurrent(this.events.onResize))
    win.on('resized', whileCurrent(this.events.onUserMoved))
    win.on('moved', whileCurrent(this.events.onUserMoved))
    win.on('close', whileCurrent(this.events.onUserMoved))
    win.on('closed', whileCurrent(() => {
      this.win = null
      this.events.onClosed()
    }))
  }

  stop(): void {
    const win = this.win
    this.win = null
    win?.close()
  }
}
