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
import { UserDb } from './userDb'
import { createControlWindow, createDisplayWindow, placeDisplayWindow } from './windows'

let control: BrowserWindow | null = null
let preferredMonitorId: number | null = null
let activeMonitorId: number | null = null

function bibleDbPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'bible.db')
    : join(app.getAppPath(), 'resources', 'bible.db')
}

const display = new DisplayWindow(createDisplayWindow, {
  onReady: reposition,
  onResize: sendDisplayInfo,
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

function displayInfo(): DisplayInfo {
  const [width, height] = display.current?.getContentSize() ?? [1920, 1080]
  const displays = screen.getAllDisplays()
  const primaryId = screen.getPrimaryDisplay().id
  return {
    width,
    height,
    secondMonitor: displayPlacement(displays, primaryId, preferredMonitorId).secondMonitor,
    monitors: describeMonitors(displays, primaryId),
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
  activeMonitorId = placeDisplayWindow(display.current, preferredMonitorId).monitorId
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
    display.start()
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
