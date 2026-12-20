import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { BibleApi, Unsubscribe } from '../shared/api'
import { IPC } from '../shared/ipc'

function subscribe<T>(channel: string, cb: (value: T) => void): Unsubscribe {
  const handler = (_e: IpcRendererEvent, value: T) => cb(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: BibleApi = {
  control: {
    verseCounts: () => ipcRenderer.invoke(IPC.verseCounts),
    allVerses: () => ipcRenderer.invoke(IPC.allVerses),
    hasStrongs: () => ipcRenderer.invoke(IPC.hasStrongs),
    getStrongsEntry: id => ipcRenderer.invoke(IPC.getStrongsEntry, id),
    getCrossRefs: verse => ipcRenderer.invoke(IPC.getCrossRefs, verse),
    getCommentary: (work, verse) => ipcRenderer.invoke(IPC.getCommentary, work, verse),
    getStrongsOnDisplay: () => ipcRenderer.invoke(IPC.getStrongsOnDisplay),
    setStrongsOnDisplay: on => ipcRenderer.invoke(IPC.setStrongsOnDisplay, on),
    getSearchPrefs: () => ipcRenderer.invoke(IPC.getSearchPrefs),
    setSearchPrefs: prefs => ipcRenderer.invoke(IPC.setSearchPrefs, prefs),
    getStudyPrefs: () => ipcRenderer.invoke(IPC.getStudyPrefs),
    setStudyPrefs: prefs => ipcRenderer.invoke(IPC.setStudyPrefs, prefs),
    getLinks: () => ipcRenderer.invoke(IPC.getLinks),
    setLinks: links => ipcRenderer.invoke(IPC.setLinks, links),
    openLink: (id, chapter) => ipcRenderer.invoke(IPC.openLink, id, chapter),
    getMapCatalog: () => ipcRenderer.invoke(IPC.getMapCatalog),
    getVideoCatalog: () => ipcRenderer.invoke(IPC.getVideoCatalog),
    getAudioState: rescan => ipcRenderer.invoke(IPC.getAudioState, rescan),
    setAudioPrefs: patch => ipcRenderer.invoke(IPC.setAudioPrefs, patch),
    chooseAudioFolder: kind => ipcRenderer.invoke(IPC.chooseAudioFolder, kind),
    startLibrivoxDownload: () => ipcRenderer.invoke(IPC.startLibrivoxDownload),
    cancelLibrivoxDownload: () => ipcRenderer.invoke(IPC.cancelLibrivoxDownload),
    getChapterAudio: chapter => ipcRenderer.invoke(IPC.getChapterAudio, chapter),
    setVerseFix: (fixKey, verse, seconds) => ipcRenderer.invoke(IPC.setVerseFix, fixKey, verse, seconds),
    loadGroups: groups => ipcRenderer.invoke(IPC.loadGroups, groups),
    getStyles: () => ipcRenderer.invoke(IPC.getStyles),
    setStyles: styles => ipcRenderer.invoke(IPC.setStyles, styles),
    addHighlights: (ranges, color) => ipcRenderer.invoke(IPC.addHighlights, ranges, color),
    removeHighlights: ranges => ipcRenderer.invoke(IPC.removeHighlights, ranges),
    addRecent: input => ipcRenderer.invoke(IPC.addRecent, input),
    listRecent: () => ipcRenderer.invoke(IPC.listRecent),
    removeRecent: inputs => ipcRenderer.invoke(IPC.removeRecent, inputs),
    clearRecent: () => ipcRenderer.invoke(IPC.clearRecent),
    saveTextFile: (suggestedName, content) => ipcRenderer.invoke(IPC.saveTextFile, suggestedName, content),
    printHtml: html => ipcRenderer.invoke(IPC.printHtml, html),
    exportBible: request => ipcRenderer.invoke(IPC.exportBible, request),
    cancelExport: () => ipcRenderer.invoke(IPC.cancelExport),
    getLesson: () => ipcRenderer.invoke(IPC.getLesson),
    setLesson: kept => ipcRenderer.invoke(IPC.setLesson, kept),
    openLessonFile: () => ipcRenderer.invoke(IPC.openLessonFile),
    saveLessonFile: (path, title, text) => ipcRenderer.invoke(IPC.saveLessonFile, path, title, text),
    exportLesson: request => ipcRenderer.invoke(IPC.exportLesson, request),
    listFonts: () => ipcRenderer.invoke(IPC.listFonts),
    getDisplayInfo: () => ipcRenderer.invoke(IPC.getDisplayInfo),
    setDisplayMonitor: id => ipcRenderer.invoke(IPC.setDisplayMonitor, id),
    getPanelCollapsed: panel => ipcRenderer.invoke(IPC.getPanelCollapsed, panel),
    setPanelCollapsed: (panel, collapsed) => ipcRenderer.invoke(IPC.setPanelCollapsed, panel, collapsed),
    getPopouts: () => ipcRenderer.invoke(IPC.getPopouts),
    setPopoutOpen: (panel, open) => ipcRenderer.invoke(IPC.setPopoutOpen, panel, open),
    focusPopout: panel => ipcRenderer.invoke(IPC.focusPopout, panel),
    startPresenting: () => ipcRenderer.invoke(IPC.startPresenting),
    stopPresenting: () => ipcRenderer.invoke(IPC.stopPresenting),
    present: state => ipcRenderer.send(IPC.present, state),
    scroll: cmd => ipcRenderer.send(IPC.scroll, cmd),
    onDisplayInfo: cb => subscribe(IPC.evtDisplayInfo, cb),
    onScrollPos: cb => subscribe(IPC.evtScrollPos, cb),
    onPresentingEnded: cb => subscribe(IPC.evtPresentingEnded, cb),
    onPopoutClosed: cb => subscribe(IPC.evtPopoutClosed, cb),
    onExportProgress: cb => subscribe(IPC.evtExportProgress, cb),
    onAudioState: cb => subscribe(IPC.evtAudioState, cb),
    onDownloadProgress: cb => subscribe(IPC.evtDownloadProgress, cb),
  },
  display: {
    ready: () => ipcRenderer.invoke(IPC.displayReady),
    onState: cb => subscribe(IPC.evtState, cb),
    onStyles: cb => subscribe(IPC.evtStyles, cb),
    onScroll: cb => subscribe(IPC.evtScroll, cb),
    reportScroll: top => ipcRenderer.send(IPC.reportScroll, top),
  },
}

contextBridge.exposeInMainWorld('bible', api)
