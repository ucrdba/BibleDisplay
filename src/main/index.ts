import { app, dialog, Menu, screen, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { IPC } from '../shared/ipc'
import type { DisplayInfo } from '../shared/types'
import { BibleDb } from './bibleDb'
import { describeMonitors, displayPlacement } from './displayPick'
import { DisplayWindow } from './displayWindow'
import { ExportJobs } from './export/exportJob'
import createExportWorker from './export/exportWorker?nodeWorker'
import { registerIpc } from './ipc'
import { placeDisplay, type Rect } from './placeDisplay'
import { UserDb } from './userDb'
import { createControlWindow, createDisplayWindow } from './windows'

let control: BrowserWindow | null = null
let preferredMonitorId: number | null = null
let activeMonitorId: number | null = null
/** The monitor the study window was last seen on. */
let homeId: number | null = null
/** Where the user last left the display as an ordinary window. */
let windowBounds: Rect | null = null
let saveWindowBounds: (bounds: Rect) => void = () => {}

function bibleDbPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'bible.db')
    : join(app.getAppPath(), 'resources', 'bible.db')
}

const display = new DisplayWindow(createDisplayWindow, {
  onReady: reposition,
  onResize: sendDisplayInfo,
  onUserMoved: () => {
    const win = display.current
    if (!win || win.isFullScreen() || win.isMaximized() || win.isMinimized()) return
    windowBounds = win.getBounds()
    saveWindowBounds(windowBounds)
  },
  onClosed: () => {
    endPresentingState()
    control?.webContents.send(IPC.evtPresentingEnded)
    sendDisplayInfo()
  },
})

/** Presenting has ended: the display's monitor is no longer known. */
function endPresentingState(): void {
  activeMonitorId = null
}

/** The monitor the study window is on: the display never covers it, and it is labelled "this screen". */
function homeDisplay(): Electron.Display {
  if (!control) return screen.getPrimaryDisplay()
  return screen.getDisplayMatching(control.isMinimized() ? control.getNormalBounds() : control.getBounds())
}

/** The study window moved. On a new monitor, the list changes, and a display in a window may now fill its monitor. */
function onControlMoved(): void {
  const id = homeDisplay().id
  if (id === homeId) return
  homeId = id
  if (display.current && !display.current.isFullScreen()) reposition()
  else sendDisplayInfo()
}

function displayInfo(): DisplayInfo {
  const [width, height] = display.current?.getContentSize() ?? [1920, 1080]
  const displays = screen.getAllDisplays()
  const home = homeDisplay().id
  return {
    width,
    height,
    secondMonitor: displayPlacement(displays, home, preferredMonitorId).secondMonitor,
    monitors: describeMonitors(displays, home),
    chosenMonitorId: preferredMonitorId,
    activeMonitorId,
  }
}

function sendDisplayInfo(): void {
  control?.webContents.send(IPC.evtDisplayInfo, displayInfo())
}

function reposition(): void {
  // Not presenting: there is nothing to move, but the list of monitors may have changed.
  if (!display.current) {
    sendDisplayInfo()
    return
  }
  activeMonitorId = placeDisplay(display.current, screen.getAllDisplays(), homeDisplay(), preferredMonitorId, windowBounds)
  sendDisplayInfo()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (control) {
      if (control.isMinimized()) control.restore()
      control.focus()
    }
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)

    let bible: BibleDb
    try {
      bible = BibleDb.open(bibleDbPath())
    } catch (e) {
      dialog.showErrorBox('Bible Display', (e as Error).message)
      app.quit()
      return
    }

    let user: UserDb
    try {
      user = UserDb.open(join(app.getPath('userData'), 'user.db'))
    } catch (e) {
      const message = (e as Error).message
      dialog.showErrorBox('Bible Display', `Could not open your settings database: ${message}`)
      bible.close()
      app.quit()
      return
    }

    preferredMonitorId = user.getDisplayMonitorId()
    windowBounds = user.getDisplayWindowBounds()
    saveWindowBounds = b => user.setDisplayWindowBounds(b)

    function setMonitor(id: number | null): void {
      preferredMonitorId = id
      user.setDisplayMonitorId(id)
      reposition()
    }

    const exports = new ExportJobs(bibleDbPath(), workerData => createExportWorker({ workerData }))
    // Closing the app cancels an export and deletes its unfinished file before quitting.
    app.on('before-quit', e => {
      if (!exports.running) return
      e.preventDefault()
      void exports.cancel().then(() => app.quit())
    })

    registerIpc({
      bible,
      user,
      exports,
      getControl: () => control,
      getDisplay: () => display.current,
      startPresenting: () => display.start(),
      stopPresenting: () => {
        display.stop()
        endPresentingState()
        sendDisplayInfo()
      },
      displayInfo,
      setMonitor,
    })

    control = createControlWindow()
    homeId = homeDisplay().id
    control.on('move', onControlMoved)
    control.on('closed', () => {
      control = null
      app.quit()
    })

    screen.on('display-added', reposition)
    screen.on('display-removed', reposition)
    screen.on('display-metrics-changed', reposition)

    app.on('will-quit', () => {
      bible.close()
      user.close()
    })
  })

  app.on('window-all-closed', () => app.quit())
}
