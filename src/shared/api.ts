import type { AudioPrefs, AudioSource, AudioState, ChapterAudio, DownloadState } from './audio'
import type { ChapterRef } from './chapters'
import type { CrossRef } from './crossRefs'
import type { ExportProgress, ExportRequest } from './exportSelection'
import type { KeptLesson, LessonFileResult, SaveLessonResult } from './lesson'
import type { MapEntry } from './maps'
import type { PanelName } from './panels'
import type { VerseRef } from './pickerSelection'
import type { SearchPrefs, VerseRow } from './search'
import type { StudyPrefs } from './studyPrefs'
import type { Styles } from './styles'
import type {
  DisplayGroup,
  DisplayInfo,
  DisplayState,
  ImportResult,
  PrintResult,
  RefGroup,
  SaveResult,
  ScrollCommand,
  StrongsEntry,
  VerseCounts,
  VerseRange,
} from './types'

export type Unsubscribe = () => void

export interface ControlApi {
  verseCounts(): Promise<VerseCounts>
  allVerses(): Promise<VerseRow[]>
  hasStrongs(): Promise<boolean>
  getStrongsEntry(id: string): Promise<StrongsEntry | null>
  /** The verse's cross-references, most votes first; null when the Bible database has none. */
  getCrossRefs(verse: VerseRef): Promise<CrossRef[] | null>
  getStrongsOnDisplay(): Promise<boolean>
  setStrongsOnDisplay(on: boolean): Promise<void>
  getSearchPrefs(): Promise<SearchPrefs>
  setSearchPrefs(prefs: SearchPrefs): Promise<void>
  getStudyPrefs(): Promise<StudyPrefs>
  setStudyPrefs(prefs: StudyPrefs): Promise<void>
  /** The bundled maps; [] when there are none. */
  getMapCatalog(): Promise<MapEntry[]>
  /** rescan: look at both folders again first (the Audio settings window does this when it opens). */
  getAudioState(rescan?: boolean): Promise<AudioState>
  /** Saves some audio settings; returns the new state. */
  setAudioPrefs(patch: Partial<AudioPrefs>): Promise<AudioState>
  /** Asks for a folder for that voice; returns the new state (unchanged if cancelled). */
  chooseAudioFolder(kind: AudioSource): Promise<AudioState>
  startLibrivoxDownload(): Promise<void>
  cancelLibrivoxDownload(): Promise<void>
  /** What plays for a chapter; null when neither voice has it. */
  getChapterAudio(chapter: ChapterRef): Promise<ChapterAudio | null>
  loadGroups(groups: RefGroup[]): Promise<DisplayGroup[]>
  getStyles(): Promise<Styles>
  setStyles(styles: Styles): Promise<void>
  addHighlights(ranges: VerseRange[], color: string): Promise<void>
  removeHighlights(ranges: VerseRange[]): Promise<void>
  addRecent(input: string): Promise<void>
  listRecent(): Promise<string[]>
  removeRecent(inputs: string[]): Promise<void>
  clearRecent(): Promise<void>
  importList(): Promise<ImportResult>
  saveTextFile(suggestedName: string, content: string): Promise<SaveResult>
  printHtml(html: string): Promise<PrintResult>
  exportBible(request: ExportRequest): Promise<SaveResult>
  cancelExport(): Promise<void>
  listImported(): Promise<string[]>
  clearImported(): Promise<void>
  removeImported(indices: number[]): Promise<void>
  getLesson(): Promise<KeptLesson | null>
  setLesson(kept: KeptLesson | null): Promise<void>
  /** Asks for a lesson file and reads it. */
  openLessonFile(): Promise<LessonFileResult>
  /** Writes to `path` when main allows it, otherwise asks with the save dialog (suggested name: the title). */
  saveLessonFile(path: string | null, title: string, text: string): Promise<SaveLessonResult>
  readClipboardText(): Promise<string>
  writeClipboardText(text: string): Promise<void>
  listFonts(): Promise<string[]>
  getDisplayInfo(): Promise<DisplayInfo>
  setDisplayMonitor(id: number | null): Promise<void>
  getPanelCollapsed(panel: PanelName): Promise<boolean>
  setPanelCollapsed(panel: PanelName, collapsed: boolean): Promise<void>
  /** Opens the display window, which shows whatever was last given to present(). */
  startPresenting(): Promise<void>
  stopPresenting(): Promise<void>
  present(state: DisplayState): void
  scroll(cmd: ScrollCommand): void
  onDisplayInfo(cb: (info: DisplayInfo) => void): Unsubscribe
  onScrollPos(cb: (top: number) => void): Unsubscribe
  /** The display window was closed some way other than stopPresenting(). */
  onPresentingEnded(cb: () => void): Unsubscribe
  onExportProgress(cb: (progress: ExportProgress) => void): Unsubscribe
  onAudioState(cb: (state: AudioState) => void): Unsubscribe
  onDownloadProgress(cb: (download: DownloadState) => void): Unsubscribe
}

export interface DisplayApi {
  ready(): Promise<{ state: DisplayState; styles: Styles }>
  onState(cb: (state: DisplayState) => void): Unsubscribe
  onStyles(cb: (styles: Styles) => void): Unsubscribe
  onScroll(cb: (cmd: ScrollCommand) => void): Unsubscribe
  reportScroll(top: number): void
}

export interface BibleApi {
  control: ControlApi
  display: DisplayApi
}
