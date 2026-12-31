import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

const PRELOAD = join(__dirname, '../preload/index.js')

/**
 * Path to the app icon, used for the BrowserWindow icon on Linux/Windows. Packaged builds
 * ship it as an extraResource alongside bible.db; in dev it is read straight from the
 * repo's resources folder.
 */
export function iconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(app.getAppPath(), 'resources', 'icon.png')
}

function load(win: BrowserWindow, route: 'control' | 'display'): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void win.loadURL(`${devUrl}#/${route}`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: `/${route}` })
}

/**
 * Prevents the window from ever navigating away from the app's own page (e.g. a file or
 * link dropped onto the window) and prevents window.open()/target=_blank from opening new
 * windows. `will-navigate` is not emitted for same-document reloads (including electron-vite's
 * dev-mode HMR, which reloads via location.reload()), only for navigation to a new document,
 * so this does not interfere with `npm run dev` hot reload.
 */
export function lockNavigation(win: BrowserWindow): void {
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
}

export function createControlWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 860,
    title: 'Bible Display — Control',
    autoHideMenuBar: true,
    icon: iconPath(),
    webPreferences: { preload: PRELOAD },
  })
  lockNavigation(win)
  load(win, 'control')
  return win
}

export function createDisplayWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1024,
    height: 640,
    // Told apart from the study window in a list of windows, such as Zoom's when sharing one.
    title: 'Bible Display - Class screen',
    autoHideMenuBar: true,
    backgroundColor: '#111111',
    show: false,
    icon: iconPath(),
    webPreferences: { preload: PRELOAD },
  })
  // The page has the app's name for its title.
  win.on('page-title-updated', e => e.preventDefault())
  lockNavigation(win)
  load(win, 'display')
  return win
}
