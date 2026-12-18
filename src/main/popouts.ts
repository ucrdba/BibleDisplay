import type { BrowserWindow, HandlerDetails } from 'electron'
import { IPC } from '../shared/ipc'
import {
  panelFromFrameName,
  POPOUT_SIZES,
  popoutWindowTitle,
  type PopoutBounds,
  type PopoutPanel,
  type PopoutState,
} from '../shared/popouts'
import type { PlaceableDisplay } from './placeDisplay'
import { popoutBounds } from './popoutPlace'

/** The only new window the study window may open: an empty one named for a section. */
export function popoutRequest(details: Pick<HandlerDetails, 'url' | 'frameName'>): PopoutPanel | null {
  return details.url === 'about:blank' ? panelFromFrameName(details.frameName) : null
}

export interface PopoutDeps {
  store: { getPopouts(): PopoutState; setPopoutBounds(panel: PopoutPanel, bounds: PopoutBounds): void }
  displays(): PlaceableDisplay[]
  /** The monitor the display window is using while presenting, if any. */
  avoidMonitorId(): number | null
  icon: string
  /** Keeps a window from navigating or opening windows of its own. */
  lock(win: BrowserWindow): void
}

const SAVE_DELAY = 500

/** The sections' own windows: children of the study window, placed and remembered here. */
export class Popouts {
  private readonly wins = new Map<PopoutPanel, BrowserWindow>()
  /** While the study window closes or reloads, its pop-outs close without telling it. */
  private quiet = false

  constructor(private readonly deps: PopoutDeps) {}

  attach(control: BrowserWindow): void {
    control.webContents.setWindowOpenHandler(details => {
      const panel = popoutRequest(details)
      if (!panel) return { action: 'deny' }
      const bounds = popoutBounds({
        saved: this.deps.store.getPopouts()[panel].bounds,
        displays: this.deps.displays(),
        control: control.getBounds(),
        avoidId: this.deps.avoidMonitorId(),
        size: POPOUT_SIZES[panel],
      })
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          ...bounds,
          parent: control,
          title: popoutWindowTitle(panel),
          icon: this.deps.icon,
          autoHideMenuBar: true,
          minWidth: 260,
          minHeight: 180,
        },
      }
    })
    control.webContents.on('did-create-window', (win, details) => {
      const panel = popoutRequest(details)
      if (!panel) {
        win.close()
        return
      }
      this.track(control, panel, win)
    })
    // Only once the study window's page is really replaced (a reload): a navigation the lock
    // cancels never gets this far, so it leaves the pop-outs alone.
    control.webContents.on('did-navigate', () => this.closeAllQuietly())
    control.on('close', () => {
      this.quiet = true
    })
  }

  focus(panel: PopoutPanel): void {
    const win = this.wins.get(panel)
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }

  private track(control: BrowserWindow, panel: PopoutPanel, win: BrowserWindow): void {
    this.deps.lock(win)
    this.wins.set(panel, win)
    let timer: ReturnType<typeof setTimeout> | null = null
    const save = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        if (win.isDestroyed() || win.isMinimized() || win.isMaximized()) return
        try {
          this.deps.store.setPopoutBounds(panel, win.getBounds())
        } catch (e) {
          console.error("A pop-out window's place could not be saved:", e)
        }
      }, SAVE_DELAY)
    }
    win.on('move', save)
    win.on('resize', save)
    win.on('closed', () => {
      if (timer) clearTimeout(timer)
      // A window closeAllQuietly let go of is no longer tracked, however late its 'closed' arrives.
      const mine = this.wins.get(panel) === win
      if (mine) this.wins.delete(panel)
      if (mine && !this.quiet && !control.isDestroyed()) control.webContents.send(IPC.evtPopoutClosed, panel)
    })
  }

  private closeAllQuietly(): void {
    const open = [...this.wins.values()]
    this.wins.clear()
    for (const win of open) if (!win.isDestroyed()) win.close()
  }
}
