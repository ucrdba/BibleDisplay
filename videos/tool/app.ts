import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron, type ElectronApplication, type Page } from '@playwright/test'
import { stubOpenPath } from '../../e2e/support/standIns'
import { seedDemo } from './demo'
import { chooseMonitor, FRAME, RECORDER_PAGE, type Monitor } from './layout'

// Bundled into out/, so the repo is one folder up.
export const ROOT = resolve(__dirname, '..')

export interface VideoApp {
  app: ElectronApplication
  page: Page
  /** The fresh settings folder this run uses. */
  userData: string
  /** A folder for demo files. */
  work: string
  monitor: Monitor
  close(): Promise<void>
}

const isDisplay = (url: string) => url.includes('#/display')

/** Starts the built app on a fresh settings folder, with demo data, the study window at 1920×1080 on the chosen monitor. */
export async function launchVideoApp(): Promise<VideoApp> {
  const userData = mkdtempSync(join(tmpdir(), 'bd-video-data-'))
  const work = mkdtempSync(join(tmpdir(), 'bd-video-work-'))
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`], cwd: ROOT })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: 'Genesis', exact: true }).waitFor({ timeout: 30_000 })
  await stubOpenPath(app)
  await seedDemo(page)
  await page.getByRole('button', { name: 'Genesis', exact: true }).waitFor({ timeout: 30_000 })

  const monitors = await app.evaluate(({ screen }) =>
    screen.getAllDisplays().map(d => ({ id: d.id, bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor })),
  )
  const { monitor, warning } = chooseMonitor(monitors)
  if (warning) console.warn(warning)
  const size = await app.evaluate(async ({ BrowserWindow }, { m, frame }) => {
    const win = BrowserWindow.getAllWindows().find(w => !w.webContents.getURL().includes('#/display'))!
    if (win.isMaximized()) win.unmaximize()
    win.setPosition(m.workArea.x, m.workArea.y)
    // After a move to a monitor with another scale, Electron sets a content size off by the old frame's size: correct the
    // size asked for by what came out until it holds.
    let ask = [frame.width, frame.height]
    for (let i = 0; i < 10; i++) {
      win.setContentSize(ask[0], ask[1])
      await new Promise(r => setTimeout(r, 100))
      const [w, h] = win.getContentSize()
      if (w === frame.width && h === frame.height) break
      ask = [ask[0] + frame.width - w, ask[1] + frame.height - h]
    }
    win.focus()
    return win.getContentSize()
  }, { m: monitor, frame: FRAME })
  if (size[0] !== FRAME.width || size[1] !== FRAME.height) {
    await app.close()
    throw new Error(`The study window could not be made 1920×1080 (it is ${size[0]}×${size[1]}).`)
  }
  // The display opens as an ordinary window on this monitor, never full screen over another.
  await page.evaluate(
    id => (window as unknown as { bible: { control: { setDisplayMonitor(id: number): Promise<void> } } }).bible.control.setDisplayMonitor(id),
    monitor.id,
  )
  return { app, page, userData, work, monitor, close: () => app.close() }
}

/** The display window's page, when it is open. */
export async function displayWindow(v: VideoApp): Promise<Page | null> {
  return v.app.windows().find(w => isDisplay(w.url())) ?? null
}

/** A section's own window (opened with its pop-out button), if one is open. */
export async function popoutWindow(v: VideoApp): Promise<Page | null> {
  return v.app.windows().find(w => w.url() === 'about:blank') ?? null
}

/** Puts the open display window's content at 1920×1080 on the recording monitor, behind the study window. */
export async function placeDisplay(v: VideoApp): Promise<void> {
  const size = await v.app.evaluate(async ({ BrowserWindow }, { m, frame, recorderPage }) => {
    const all = BrowserWindow.getAllWindows()
    const display = all.find(w => w.webContents.getURL().includes('#/display'))
    const study = all.find(w => {
      const url = w.webContents.getURL()
      return !url.includes('#/display') && !url.endsWith(recorderPage) && url !== 'about:blank'
    })
    if (!display) return null
    display.setPosition(m.workArea.x, m.workArea.y)
    // As for the study window above.
    let ask = [frame.width, frame.height]
    for (let i = 0; i < 10; i++) {
      display.setContentSize(ask[0], ask[1])
      await new Promise(r => setTimeout(r, 100))
      const [w, h] = display.getContentSize()
      if (w === frame.width && h === frame.height) break
      ask = [ask[0] + frame.width - w, ask[1] + frame.height - h]
    }
    study?.focus()
    return display.getContentSize()
  }, { m: v.monitor, frame: FRAME, recorderPage: RECORDER_PAGE })
  if (size && (size[0] !== FRAME.width || size[1] !== FRAME.height)) {
    throw new Error(`The display window could not be made 1920×1080 (it is ${size[0]}×${size[1]}).`)
  }
}
