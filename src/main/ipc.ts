import { app, BrowserWindow as ElectronBrowserWindow, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { basename } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { RECENT_LIMIT, type RecentFileResult } from '../shared/recentList'
import { readRecent } from './recentFile'
import { createIndex } from '../shared/bibleIndex'
import { normalizeChapter } from '../shared/chapters'
import { isCommentaryWork } from '../shared/commentary'
import { isDictionaryWork } from '../shared/dictionary'
import { isTopicWork } from '../shared/topics'
import { toVerseRef } from '../shared/crossRefs'
import { normalizeExportRequest, suggestedFileName } from '../shared/exportSelection'
import { IPC } from '../shared/ipc'
import { isWordMarkKind } from '../shared/wordMarks'
import { isPanelName } from '../shared/panels'
import { isPopoutPanel, openFlags, type PopoutPanel } from '../shared/popouts'
import { normalizeKeptLesson } from '../shared/lesson'
import { normalizeHandoutRequest, normalizeLessonExportRequest, type LessonExportResult } from '../shared/lessonExport'
import { roundTime, withVerseFixes } from '../shared/verseStarts'
import { saveHelpPdf } from './helpPdf'
import type { MapEntry } from '../shared/maps'
import type { VideoEntry } from '../shared/videos'
import type { SearchPrefs } from '../shared/search'
import type { StudyPrefs } from '../shared/studyPrefs'
import type { Styles } from '../shared/styles'
import type {
  DisplayInfo,
  DisplayState,
  PrintResult,
  RefGroup,
  SaveResult,
  ScrollCommand,
  VerseRange,
} from '../shared/types'
import { rendererAudioPatch, type AudioService } from './audio/audioService'
import type { BibleDb } from './bibleDb'
import type { ExportJobs } from './export/exportJob'
import { listFonts } from './fonts'
import { loadGroups } from './loadGroups'
import { exportHandout } from './lessonExport/exportHandout'
import { exportLesson, type LessonExportDeps } from './lessonExport/exportLesson'
import { loadMapPicture } from './lessonExport/mapPicture'
import { openLink } from './openLink'
import { isPackage, lessonPath, LessonPaths, picturesOf, readLessonFile, safeFileName, writeLessonFile } from './lessonFiles'
import type { LessonPictures } from './lessonPictures'
import { loadSlidePicture } from './lessonExport/slidePicture'
import { readPdfFile } from './pdfFiles'
import { convertPresentation } from './presentations'
import { chapterWords, makePlan, normalizeChoices, normalizePlanPrint, type ChapterWords } from '../shared/readingPlan'
import { exportPlan } from './planExport/exportPlan'
import { normalizeCards } from '../shared/memory'
import { exportCards } from './memoryExport/exportCards'
import type { TopicsDb } from './topicsDb'
import type { Translations } from './translations'
import type { UserDb } from './userDb'

export interface MainContext {
  bible: BibleDb
  translations: Translations
  /** Null when this copy has no topics. */
  topics: TopicsDb | null
  user: UserDb
  /** The pictures of the open lesson's slides. */
  pictures: LessonPictures
  /** The folder with the PDF reader's fonts and character tables. */
  pdfDir: string
  exports: ExportJobs
  maps: MapEntry[]
  /** The folder with the map pictures. */
  mapsDir: string
  videos: VideoEntry[]
  audio: AudioService
  getControl(): BrowserWindow | null
  getDisplay(): BrowserWindow | null
  startPresenting(): void
  stopPresenting(): void
  focusPopout(panel: PopoutPanel): void
  displayInfo(): DisplayInfo
  setMonitor(id: number | null): void
}

export function registerIpc(ctx: MainContext): void {
  let state: DisplayState = { groups: [], blank: false, strongs: null, map: null }
  const toDisplay = (channel: string, payload: unknown) => ctx.getDisplay()?.webContents.send(channel, payload)

  // The window may only save to a file it was given by a dialog, or to the kept lesson's file.
  const lessonPaths = new LessonPaths()
  const keptPath = ctx.user.getLesson()?.path
  if (keptPath) lessonPaths.allow(keptPath)

  ipcMain.handle(IPC.getLesson, () => ctx.user.getLesson())
  ipcMain.handle(IPC.setLesson, (_e, raw: unknown) => ctx.user.setLesson(lessonPaths.keep(normalizeKeptLesson(raw))))
  ipcMain.handle(IPC.openLessonFile, async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Open lesson',
      filters: [{ name: 'Lessons and verse lists', extensions: ['lesson', 'txt'] }],
      properties: ['openFile'],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    if (pick.canceled || pick.filePaths.length === 0) return { kind: 'canceled' }
    const result = await readLessonFile(pick.filePaths[0], ctx.pictures)
    if (result.kind === 'ok') lessonPaths.allow(result.path)
    return result
  })
  ipcMain.handle(IPC.saveLessonFile, async (_e, path: unknown, title: unknown, text: unknown) => {
    const body = typeof text === 'string' ? text : ''
    const hasPictures = picturesOf(body).length > 0
    const known = typeof path === 'string' && lessonPaths.has(path) ? path : null
    if (known && (!hasPictures || isPackage(known))) return writeLessonFile(known, body, ctx.pictures)
    const parent = ctx.getControl()
    if (known) {
      const note: Electron.MessageBoxOptions = {
        type: 'info',
        title: 'Save lesson',
        message: 'This lesson now has pictures, so it needs a new kind of file.',
        detail: 'Choose where to save it. Your .txt file stays as it was.',
        buttons: ['OK', 'Cancel'],
        cancelId: 1,
      }
      const answer = parent ? await dialog.showMessageBox(parent, note) : await dialog.showMessageBox(note)
      if (answer.response === 1) return { kind: 'canceled' }
    }
    const ext = hasPictures ? 'lesson' : 'txt'
    const options: Electron.SaveDialogOptions = {
      title: 'Save lesson',
      defaultPath: known ? known.replace(/\.[^.\\/]*$/, `.${ext}`) : `${safeFileName(typeof title === 'string' ? title : '')}.${ext}`,
      filters: [{ name: hasPictures ? 'Lessons with pictures' : 'Lessons', extensions: [ext] }],
    }
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    const target = lessonPath(pick.filePath, hasPictures)
    if (!target) return { kind: 'error', message: 'A lesson with that name is already there. Save it under another name.' }
    const saved = await writeLessonFile(target, body, ctx.pictures)
    if (saved.kind === 'saved') lessonPaths.allow(target)
    return saved
  })
  ipcMain.handle(IPC.addPicture, (_e, bytes: unknown) => (bytes instanceof Uint8Array ? ctx.pictures.add(bytes) : null))
  ipcMain.handle(IPC.getPdfFile, (_e, name: unknown) => readPdfFile(ctx.pdfDir, name))
  ipcMain.handle(IPC.openPresentation, (_e, bytes: unknown, name: unknown) => convertPresentation(bytes, name))
  const documentDeps = (title: string): LessonExportDeps => ({
    sources: {
      index: createIndex(ctx.bible.verseCounts()),
      getVerses: span => ctx.bible.getVerses(span),
      maps: ctx.maps,
      picture: (map, view) => loadMapPicture(ctx.mapsDir, map, view),
      slidePicture: name => loadSlidePicture(ctx.pictures.path(name)),
    },
    askPath: async (suggestedName, format) => {
      const options: Electron.SaveDialogOptions = {
        title,
        defaultPath: suggestedName,
        filters: [format === 'pdf' ? { name: 'PDF files', extensions: ['pdf'] } : { name: 'Word documents', extensions: ['docx'] }],
      }
      const parent = ctx.getControl()
      const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
      return pick.canceled || !pick.filePath ? null : pick.filePath
    },
    // Only the file just written: the window never names a path to open.
    openPath: path => shell.openPath(path),
  })
  const noSteps: LessonExportResult = { kind: 'error', message: 'This lesson has no steps to export.' }
  ipcMain.handle(IPC.exportLesson, async (_e, raw: unknown): Promise<LessonExportResult> => {
    const request = normalizeLessonExportRequest(raw)
    return request ? exportLesson(request, documentDeps('Export lesson')) : noSteps
  })
  ipcMain.handle(IPC.exportHandout, async (_e, raw: unknown): Promise<LessonExportResult> => {
    const request = normalizeHandoutRequest(raw)
    return request ? exportHandout(request, documentDeps(request.sheet === 'answers' ? 'Save answer sheet' : 'Save handout')) : noSteps
  })

  // Counted once, when a plan is first asked for.
  let words: ChapterWords[] | null = null
  ipcMain.handle(IPC.makePlan, (_e, raw: unknown) => {
    const choices = normalizeChoices(raw)
    if (!choices) throw new Error('Not a plan')
    return makePlan(choices, (words ??= chapterWords(ctx.bible.allVerses())))
  })
  ipcMain.handle(IPC.getPlan, () => ctx.user.getPlan())
  ipcMain.handle(IPC.setPlan, (_e, raw: unknown) => ctx.user.setPlan(raw))
  ipcMain.handle(IPC.exportPlan, async (_e, raw: unknown): Promise<LessonExportResult> => {
    const request = normalizePlanPrint(raw)
    return request ? exportPlan(request, documentDeps('Save reading plan')) : { kind: 'error', message: 'There is no plan to print.' }
  })
  ipcMain.handle(IPC.getMemory, () => ctx.user.getMemory())
  ipcMain.handle(IPC.setMemory, (_e, raw: unknown) => ctx.user.setMemory(raw))
  ipcMain.handle(IPC.exportCards, async (_e, raw: unknown): Promise<LessonExportResult> => {
    const request = normalizeCards(raw)
    return request ? exportCards(request, ctx.bible, documentDeps('Save memory verse cards')) : { kind: 'error', message: 'There are no verses to print.' }
  })

  ipcMain.handle(IPC.verseCounts, () => ctx.bible.verseCounts())
  ipcMain.handle(IPC.allVerses, () => ctx.bible.allVerses())
  ipcMain.handle(IPC.hasStrongs, () => ctx.bible.hasStrongs)
  const isStrongsId = (id: unknown): id is string => typeof id === 'string' && /^[HG]\d+$/.test(id)
  ipcMain.handle(IPC.getStrongsEntry, (_e, id: unknown) => (isStrongsId(id) ? ctx.bible.strongsEntry(id) : null))
  ipcMain.handle(IPC.getWordCount, (_e, id: unknown) => (isStrongsId(id) ? ctx.bible.wordCount(id) : 0))
  ipcMain.handle(IPC.getWordStudy, (_e, id: unknown) => (isStrongsId(id) ? ctx.bible.wordStudy(id) : []))
  ipcMain.handle(IPC.getCrossRefs, (_e, raw: unknown) => {
    const verse = toVerseRef(raw)
    if (verse) return ctx.bible.crossRefs(verse)
    return ctx.bible.hasCrossRefs ? [] : null
  })
  ipcMain.handle(IPC.getCommentary, (_e, rawWork: unknown, rawVerse: unknown) => {
    const verse = toVerseRef(rawVerse)
    if (isCommentaryWork(rawWork) && verse) return ctx.bible.commentary(rawWork, verse)
    return ctx.bible.hasCommentary ? [] : null
  })
  ipcMain.handle(IPC.getDictionaryRows, () => ctx.bible.dictionaryRows())
  ipcMain.handle(IPC.getArticle, (_e, work: unknown, heading: unknown) =>
    isDictionaryWork(work) && typeof heading === 'string' ? ctx.bible.article(work, heading) : null,
  )
  ipcMain.handle(IPC.getTopicRows, () => ctx.topics?.rows() ?? null)
  ipcMain.handle(IPC.getTopic, (_e, work: unknown, heading: unknown) =>
    isTopicWork(work) && typeof heading === 'string' ? (ctx.topics?.topic(work, heading) ?? null) : null,
  )
  ipcMain.handle(IPC.getVerseTopics, (_e, raw: unknown) => {
    const verse = toVerseRef(raw)
    return ctx.topics ? (verse ? ctx.topics.forVerse(verse) : []) : null
  })
  ipcMain.handle(IPC.getStrongsOnDisplay, () => ctx.user.getStrongsOnDisplay())
  ipcMain.handle(IPC.setStrongsOnDisplay, (_e, on: unknown) => ctx.user.setStrongsOnDisplay(on === true))
  ipcMain.handle(IPC.getSearchPrefs, () => ctx.user.getSearchPrefs())
  ipcMain.handle(IPC.setSearchPrefs, (_e, prefs: SearchPrefs) => ctx.user.setSearchPrefs(prefs))
  ipcMain.handle(IPC.getStudyPrefs, () => ctx.user.getStudyPrefs())
  ipcMain.handle(IPC.setStudyPrefs, (_e, prefs: StudyPrefs) => ctx.user.setStudyPrefs(prefs))
  ipcMain.handle(IPC.getLinks, () => ctx.user.getLinks())
  ipcMain.handle(IPC.setLinks, (_e, links: unknown) => ctx.user.setLinks(links))
  // The address is built here from the saved link; the window never names one.
  ipcMain.handle(IPC.openLink, (_e, id: unknown, chapter: unknown) =>
    openLink(ctx.user.getLinks(), id, chapter, url => shell.openExternal(url)),
  )
  ipcMain.handle(IPC.getMapCatalog, () => ctx.maps)
  ipcMain.handle(IPC.getVideoCatalog, () => ctx.videos)
  ipcMain.handle(IPC.getAudioState, (_e, rescan: unknown) => (rescan === true ? ctx.audio.refresh() : ctx.audio.state()))
  // setPrefs normalizes, so bad values from the window are replaced with defaults. Folders come only from the dialog.
  ipcMain.handle(IPC.setAudioPrefs, (_e, patch: unknown) => ctx.audio.setPrefs(rendererAudioPatch(patch)))
  ipcMain.handle(IPC.chooseAudioFolder, (_e, kind: unknown) =>
    ctx.audio.chooseFolder(kind === 'own' ? 'own' : 'librivox', async start => {
      const options: Electron.OpenDialogOptions = {
        title: kind === 'own' ? 'Choose the folder with your recordings' : 'Choose where to keep the LibriVox reading',
        defaultPath: start,
        properties: ['openDirectory', 'createDirectory'],
      }
      const parent = ctx.getControl()
      const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
      return pick.canceled || pick.filePaths.length === 0 ? null : pick.filePaths[0]
    }),
  )
  ipcMain.handle(IPC.startLibrivoxDownload, () => ctx.audio.startDownload())
  ipcMain.handle(IPC.cancelLibrivoxDownload, () => ctx.audio.cancelDownload())
  ipcMain.handle(IPC.startVerseFinder, () => ctx.audio.startFinder())
  ipcMain.handle(IPC.pauseVerseFinder, (_e, paused: unknown) => ctx.audio.pauseFinder(paused === true))
  ipcMain.handle(IPC.stopVerseFinder, () => ctx.audio.stopFinder())
  ipcMain.handle(IPC.getChapterAudio, (_e, chapter: unknown) =>
    withVerseFixes(ctx.audio.chapterAudio(normalizeChapter(chapter)), key => ctx.user.getVerseFixes(key)),
  )
  // The window has checked the start fits between its neighbours; anything malformed is ignored.
  ipcMain.handle(IPC.setVerseFix, (_e, fixKey: unknown, verse: unknown, seconds: unknown) => {
    if (typeof fixKey !== 'string' || !/^(own|librivox)\|/.test(fixKey)) return
    if (typeof verse !== 'number' || !Number.isInteger(verse) || verse < 1) return
    if (seconds !== null && (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0)) return
    ctx.user.setVerseFix(fixKey, verse, seconds === null ? null : roundTime(seconds))
  })
  ipcMain.handle(IPC.loadGroups, (_e, groups: RefGroup[]) => loadGroups(ctx.bible, ctx.user, groups))
  ipcMain.handle(IPC.getTranslations, () => ctx.translations.list())
  ipcMain.handle(IPC.getTranslation, (_e, id: unknown) => ctx.translations.rows(id))
  ipcMain.handle(IPC.getMissingVerses, () => ctx.translations.missing(ctx.bible.allVerses()))
  ipcMain.handle(IPC.getStyles, () => ctx.user.getStyles())
  ipcMain.handle(IPC.setStyles, (_e, styles: Styles) => {
    ctx.user.setStyles(styles)
    toDisplay(IPC.evtStyles, ctx.user.getStyles())
  })
  ipcMain.handle(IPC.addHighlights, (_e, ranges: VerseRange[], color: string) => ctx.user.addHighlights(ranges, color))
  ipcMain.handle(IPC.removeHighlights, (_e, ranges: VerseRange[]) => ctx.user.removeHighlights(ranges))
  ipcMain.handle(IPC.toggleWordMark, (_e, ranges: VerseRange[], kind: unknown) => {
    if (isWordMarkKind(kind)) ctx.user.toggleWordMark(ranges, kind)
  })
  ipcMain.handle(IPC.addRecent, (_e, input: string) => ctx.user.addRecent(input))
  ipcMain.handle(IPC.listRecent, () => ctx.user.listRecent())
  ipcMain.handle(IPC.removeRecent, (_e, inputs: string[]) => ctx.user.removeRecent(inputs))
  ipcMain.handle(IPC.clearRecent, () => ctx.user.clearRecent())
  ipcMain.handle(IPC.replaceRecent, (_e, inputs: unknown) => {
    if (Array.isArray(inputs)) ctx.user.replaceRecent(inputs.filter((i): i is string => typeof i === 'string').slice(0, RECENT_LIMIT))
  })
  ipcMain.handle(IPC.openRecentFile, async (): Promise<RecentFileResult> => {
    const options: Electron.OpenDialogOptions = {
      title: 'Open list',
      filters: [{ name: 'Verse lists', extensions: ['txt'] }],
      properties: ['openFile'],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    return pick.canceled || pick.filePaths.length === 0 ? { kind: 'canceled' } : readRecent(pick.filePaths[0])
  })
  ipcMain.handle(IPC.saveTextFile, async (_e, suggestedName: string, content: string): Promise<SaveResult> => {
    const options: Electron.SaveDialogOptions = {
      title: 'Save',
      defaultPath: suggestedName,
      filters: [{ name: 'Text files', extensions: ['txt'] }],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    try {
      await writeFile(pick.filePath, content, 'utf8')
      return { kind: 'saved', fileName: basename(pick.filePath) }
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    }
  })
  ipcMain.handle(IPC.exportBible, async (_e, raw: unknown): Promise<SaveResult> => {
    const request = normalizeExportRequest(raw, createIndex(ctx.bible.verseCounts()))
    if (!request) return { kind: 'error', message: 'Nothing valid was chosen to export.' }
    const options: Electron.SaveDialogOptions = {
      title: 'Export',
      defaultPath: suggestedFileName(request),
      filters: [
        request.format === 'pdf'
          ? { name: 'PDF files', extensions: ['pdf'] }
          : { name: 'Text files', extensions: ['txt'] },
      ],
    }
    const parent = ctx.getControl()
    const pick = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options)
    if (pick.canceled || !pick.filePath) return { kind: 'canceled' }
    return ctx.exports.run(request, pick.filePath, progress =>
      ctx.getControl()?.webContents.send(IPC.evtExportProgress, progress),
    )
  })
  ipcMain.handle(IPC.cancelExport, () => ctx.exports.cancel())
  ipcMain.handle(IPC.printHtml, async (_e, html: string): Promise<PrintResult> => {
    const win = new ElectronBrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
    try {
      await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
      return await new Promise<PrintResult>(resolve => {
        win.webContents.print({ silent: false, printBackground: false }, (success, failureReason) => {
          if (success) resolve({ kind: 'printed' })
          // Electron reports a dismissed dialog as "cancelled" or "Print job canceled" depending on version.
          else if (/cancel/i.test(failureReason)) resolve({ kind: 'canceled' })
          else resolve({ kind: 'error', message: failureReason })
        })
      })
    } catch (e) {
      return { kind: 'error', message: (e as Error).message }
    } finally {
      win.destroy()
    }
  })
  ipcMain.handle(IPC.saveHelpPdf, (_e, html: unknown) => saveHelpPdf(html, app.getVersion(), documentDeps('Save Help as PDF')))
  ipcMain.handle(IPC.listFonts, () => listFonts())
  ipcMain.handle(IPC.getDisplayInfo, () => ctx.displayInfo())
  ipcMain.handle(IPC.setDisplayMonitor, (_e, id: number | null) => ctx.setMonitor(id))
  ipcMain.handle(IPC.getPanelCollapsed, (_e, panel: unknown) => (isPanelName(panel) ? ctx.user.getPanelCollapsed(panel) : false))
  ipcMain.handle(IPC.setPanelCollapsed, (_e, panel: unknown, collapsed: unknown) => {
    if (isPanelName(panel)) ctx.user.setPanelCollapsed(panel, collapsed === true)
  })
  ipcMain.handle(IPC.getPopouts, () => openFlags(ctx.user.getPopouts()))
  ipcMain.handle(IPC.setPopoutOpen, (_e, panel: unknown, open: unknown) => {
    if (isPopoutPanel(panel)) ctx.user.setPopoutOpen(panel, open === true)
  })
  ipcMain.handle(IPC.focusPopout, (_e, panel: unknown) => {
    if (isPopoutPanel(panel)) ctx.focusPopout(panel)
  })
  ipcMain.handle(IPC.startPresenting, () => ctx.startPresenting())
  ipcMain.handle(IPC.stopPresenting, () => ctx.stopPresenting())
  ipcMain.handle(IPC.displayReady, () => ({ state, styles: ctx.user.getStyles() }))

  ipcMain.on(IPC.present, (_e, next: DisplayState) => {
    state = next
    toDisplay(IPC.evtState, next)
  })
  ipcMain.on(IPC.scroll, (_e, cmd: ScrollCommand) => toDisplay(IPC.evtScroll, cmd))
  ipcMain.on(IPC.reportScroll, (_e, top: number) => ctx.getControl()?.webContents.send(IPC.evtScrollPos, top))
}
