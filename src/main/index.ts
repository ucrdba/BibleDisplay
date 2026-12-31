import { app, dialog, Menu, net, powerSaveBlocker, protocol, screen, type BrowserWindow } from 'electron'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createIndex } from '../shared/bibleIndex'
import { IPC } from '../shared/ipc'
import type { DisplayInfo } from '../shared/types'
import { AudioLibrary, loadLibrivoxData } from './audio/audioLibrary'
import { audioFilePath, serveAudio } from './audio/audioProtocol'
import { AudioService } from './audio/audioService'
import { downloadFiles } from './audio/librivoxDownload'
import { runChild } from './audio/runChild'
import { installedPack, installPack, loadSpeechPackInfo, SPEECH_PACK_VERSION } from './audio/speechPack'
import { VerseFinder } from './audio/verseFinder'
import { fallbackVerseFile } from './audio/verseTimesStore'
import { parseChapterKey } from '../shared/audio'
import { BibleDb } from './bibleDb'
import { describeMonitors, displayPlacement } from './displayPick'
import { DisplayWindow } from './displayWindow'
import { ExportJobs } from './export/exportJob'
import createExportWorker from './export/exportWorker?nodeWorker'
import { HomeMonitor } from './homeMonitor'
import { registerIpc } from './ipc'
import { LessonPictures, pictureFromUrl } from './lessonPictures'
import { picturesIn } from '../shared/slides'
import { loadMapCatalog, mapIdFromUrl, mapPicturePath } from './mapCatalog'
import { isOn, placeDisplay, sameRect, type Rect } from './placeDisplay'
import { serveFile } from './serveFile'
import { localDay, writeDailyCopy } from './notesCopies'
import { registerNotesIpc } from './notesIpc'
import { UserDb } from './userDb'
import { loadVideoCatalog, videoFilePath } from './videoFiles'
import { Popouts } from './popouts'
import { attachTextMenu } from './textMenu'
import { TopicsDb } from './topicsDb'
import { Translations } from './translations'
import { createControlWindow, createDisplayWindow, iconPath, lockNavigation } from './windows'

// Chromium stops drawing a window that others cover completely. The class may be watching it all the same: Zoom shares a
// covered window, and would go on showing them the verses from before it was covered.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

let control: BrowserWindow | null = null
let preferredMonitorId: number | null = null
let activeMonitorId: number | null = null
/** Where the user last left the display as an ordinary window. */
let windowBounds: Rect | null = null
let saveWindowBounds: (bounds: Rect) => void = () => {}

function bibleDbPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'bible.db')
    : join(app.getAppPath(), 'resources', 'bible.db')
}

function topicsDbPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'topics.db') : join(app.getAppPath(), 'resources', 'topics.db')
}

function translationsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'translations') : join(app.getAppPath(), 'resources', 'translations')
}

function mapsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'maps') : join(app.getAppPath(), 'resources', 'maps')
}

function videosDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'videos') : join(app.getAppPath(), 'videos', 'out')
}

/** The PDF reader's fonts and character tables. */
function pdfDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'pdf') : join(app.getAppPath(), 'node_modules', 'pdfjs-dist')
}

function audioDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'audio') : join(app.getAppPath(), 'resources', 'audio')
}

// Map pictures are served as bible-map://<id>/, audio as bible-audio://<source>/<file> and videos as app-video://local/<id>.mp4.
// The schemes must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([
  { scheme: 'bible-map', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'lesson-picture', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'bible-audio', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: 'app-video', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
])

const display = new DisplayWindow(createDisplayWindow, {
  onReady: reposition,
  onResize: sendDisplayInfo,
  onUserMoved: rememberWindow,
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

// On a new monitor "this screen" changes, and the display may have to make room or may fill its monitor.
const home = new HomeMonitor(() => homeDisplay().id, reposition)

/** Remembers the display's place while it is an ordinary window on the study window's monitor. */
function rememberWindow(): void {
  const win = display.current
  if (!control || !win || !win.isVisible() || win.isFullScreen() || win.isMaximized() || win.isMinimized()) return
  const bounds = win.getBounds()
  if (!isOn(bounds, homeDisplay())) return
  // Otherwise the window would grow by a pixel each time it is opened on a scaled monitor.
  if (windowBounds && sameRect(bounds, windowBounds, 1)) return
  windowBounds = bounds
  try {
    saveWindowBounds(bounds)
  } catch (e) {
    // Only a convenience: it must never keep the display from moving or closing.
    console.error('The display window\'s place could not be saved:', e)
  }
}

function displayInfo(): DisplayInfo {
  const [width, height] = display.current?.getContentSize() ?? [1920, 1080]
  const displays = screen.getAllDisplays()
  const homeId = homeDisplay().id
  return {
    width,
    height,
    secondMonitor: displayPlacement(displays, homeId, preferredMonitorId).secondMonitor,
    monitors: describeMonitors(displays, homeId),
    chosenMonitorId: preferredMonitorId,
    activeMonitorId,
  }
}

function sendDisplayInfo(): void {
  control?.webContents.send(IPC.evtDisplayInfo, displayInfo())
}

function reposition(): void {
  home.seen()
  // Not presenting: there is nothing to move, but the list of monitors may have changed.
  if (!display.current) {
    sendDisplayInfo()
    return
  }
  rememberWindow()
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

    const popouts = new Popouts({
      store: user,
      displays: () => screen.getAllDisplays(),
      avoidMonitorId: () => (display.current ? activeMonitorId : null),
      icon: iconPath(),
      lock: win => {
        lockNavigation(win)
        attachTextMenu(win)
      },
    })

    preferredMonitorId = user.getDisplayMonitorId()
    windowBounds = user.getDisplayWindowBounds()
    saveWindowBounds = b => user.setDisplayWindowBounds(b)

    const maps = loadMapCatalog(mapsDir())
    protocol.handle('bible-map', request => {
      const file = mapPicturePath(mapsDir(), maps, mapIdFromUrl(request.url))
      return file ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 })
    })

    const pictures = new LessonPictures(join(app.getPath('userData'), 'Lesson pictures'))
    try {
      pictures.clean(picturesIn(user.getLesson()?.lesson.steps ?? []))
    } catch (e) {
      console.error('Unused lesson pictures could not be removed:', e)
    }
    protocol.handle('lesson-picture', request => {
      const file = pictures.path(pictureFromUrl(request.url))
      return file ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 })
    })

    const librivox = loadLibrivoxData(audioDir())
    const userData = app.getPath('userData')
    const speechRoot = join(userData, 'speech')
    const speechInfo = loadSpeechPackInfo(audioDir())
    let awakeId: number | null = null
    const verseTexts = (key: string): string[] => {
      const c = parseChapterKey(key)
      if (!c) return []
      return bible.getVerses({ bookId: c.bookId, startChapter: c.chapter, startVerse: 1, endChapter: c.chapter, endVerse: 999 }).map(v => v.text)
    }
    // The startup callback is not async, so this only looks for the pack's marker; installedPack() checks it properly later.
    const speechInstalled = existsSync(join(speechRoot, String(SPEECH_PACK_VERSION), 'pack.json'))
    const audio = new AudioService({
      store: user,
      library: new AudioLibrary(librivox, bible.verseCounts(), folder => fallbackVerseFile(userData, folder)),
      list: librivox.list,
      defaultLibrivoxFolder: join(app.getPath('documents'), 'Bible Display Audio'),
      // Chromium's network stack, so downloads go through the Windows proxy settings and certificate store.
      download: o => downloadFiles({ ...o, fetchImpl: (url, init) => net.fetch(url, init) }),
      onState: s => control?.webContents.send(IPC.evtAudioState, s),
      onProgress: d => control?.webContents.send(IPC.evtDownloadProgress, d),
      onFinder: f => control?.webContents.send(IPC.evtFinderProgress, f),
      speech: {
        available: speechInfo !== null || speechInstalled,
        installed: () => installedPack(speechRoot),
        install: (onProgress, signal) =>
          speechInfo
            ? installPack({ root: speechRoot, info: speechInfo, onProgress, signal, download: o => downloadFiles({ ...o, fetchImpl: (url, init) => net.fetch(url, init) }) })
            : Promise.resolve({ kind: 'error' as const, message: 'The speech tool is not available in this copy of Bible Display.' }),
        finder: o =>
          new VerseFinder({
            ...o,
            fallbackFile: fallbackVerseFile(userData, o.folder),
            workDir: mkdtempSync(join(tmpdir(), 'bible-display-words-')),
            verseTexts,
            run: runChild,
          }),
        keepAwake: on => {
          if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-app-suspension')
          if (!on && awakeId !== null) {
            powerSaveBlocker.stop(awakeId)
            awakeId = null
          }
        },
      },
    })
    void audio
      .init()
      .then(() => control?.webContents.send(IPC.evtAudioState, audio.state()))
      .catch(e => console.error('The audio folders could not be read:', e))
    protocol.handle('bible-audio', request => {
      const file = audioFilePath(request.url, audio.folders())
      return file ? serveAudio(file, request.headers.get('Range')) : new Response('Not found', { status: 404 })
    })
    const videos = loadVideoCatalog(videosDir())
    const videoIds = new Set(videos.map(v => v.id))
    protocol.handle('app-video', request => {
      const file = videoFilePath(request.url, videosDir(), videoIds)
      return file
        ? serveFile(file.path, request.headers.get('Range'), file.type, { 'Access-Control-Allow-Origin': '*' })
        : new Response('Not found', { status: 404 })
    })

    function setMonitor(id: number | null): void {
      preferredMonitorId = id
      user.setDisplayMonitorId(id)
      reposition()
    }

    const exports = new ExportJobs(bibleDbPath(), workerData => createExportWorker({ workerData }))
    // Closing the app cancels an export (deleting its unfinished file), a download and finding verse times before quitting.
    app.on('before-quit', e => {
      if (!exports.running && !audio.running) return
      e.preventDefault()
      void Promise.all([exports.cancel(), audio.cancelDownload(), audio.stopFinder()])
        .catch(err => console.error('Stopping work before quitting failed:', err))
        .finally(() => app.quit())
    })

    registerIpc({
      bible,
      translations: new Translations(translationsDir()),
      topics: TopicsDb.open(topicsDbPath()),
      user,
      pictures,
      pdfDir: pdfDir(),
      exports,
      maps,
      mapsDir: mapsDir(),
      videos,
      audio,
      getControl: () => control,
      focusPopout: panel => popouts.focus(panel),
      getDisplay: () => display.current,
      startPresenting: () => display.start(),
      stopPresenting: () => {
        rememberWindow()
        display.stop()
        endPresentingState()
        sendDisplayInfo()
      },
      displayInfo,
      setMonitor,
    })
    const copiesDir = join(app.getPath('userData'), 'Notes copies')
    registerNotesIpc({ notes: user.notes, index: createIndex(bible.verseCounts()), copiesDir, getControl: () => control })
    try {
      writeDailyCopy(copiesDir, user.notes.list(), localDay(new Date()))
    } catch (e) {
      console.error("Could not make today's copy of the notes:", e)
    }

    control = createControlWindow()
    attachTextMenu(control)
    popouts.attach(control)
    home.seen()
    control.on('move', () => home.moved())
    // Closing it closes the display too, when it is too late to tell which monitor this one was on.
    control.on('close', rememberWindow)
    control.on('closed', () => {
      home.stop()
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
