import type { AudioPrefs, AudioSource, AudioState, ChapterAudio, DownloadState, FinderState } from './audio'
import type { ChapterRef } from './chapters'
import type { MissingVerses, TranslationInfo, TranslationRow } from './compare'
import type { CommentaryNote, CommentaryWork } from './commentary'
import type { ArticleText, DictionaryRow, DictionaryWork } from './dictionary'
import type { TopicPoint, TopicRow, TopicWork, VerseTopic } from './topics'
import type { CrossRef } from './crossRefs'
import type { ExportProgress, ExportRequest } from './exportSelection'
import type { KeptLesson, LessonFileResult, SaveLessonResult } from './lesson'
import type { MadePlan, PlanChoices, PlanPrintRequest, ReadingPlan } from './readingPlan'
import type { HandoutRequest, LessonExportRequest, LessonExportResult } from './lessonExport'
import type { MapEntry } from './maps'
import type { CardsRequest, MemoryVerse } from './memory'
import type { BringInResult, VerseNote } from './notes'
import type { RecentFileResult } from './recentList'
import type { OpenLinkResult, ResourceLink } from './resourceLinks'
import type { VideoEntry } from './videos'
import type { PanelName } from './panels'
import type { PopoutOpen, PopoutPanel } from './popouts'
import type { VerseRef } from './pickerSelection'
import type { SearchPrefs, SearchHit, VerseRow } from './search'
import type { StudyPrefs } from './studyPrefs'
import type { Styles } from './styles'
import type {
  DisplayGroup,
  DisplayInfo,
  DisplayState,
  Presentation,
  PrintResult,
  RefGroup,
  SaveResult,
  ScrollCommand,
  StrongsEntry,
  VerseCounts,
  VerseRange,
  WordMarkKind,
  VerseSpan,
} from './types'

export type Unsubscribe = () => void

export interface ControlApi {
  verseCounts(): Promise<VerseCounts>
  allVerses(): Promise<VerseRow[]>
  hasStrongs(): Promise<boolean>
  getStrongsEntry(id: string): Promise<StrongsEntry | null>
  /** In how many verses the KJV text has the word with this Strong's number. */
  getWordCount(id: string): Promise<number>
  /** Those verses in Bible order, with the words that translate it marked. */
  getWordStudy(id: string): Promise<SearchHit[]>
  /** The verse's cross-references, most votes first; null when the Bible database has none. */
  getCrossRefs(verse: VerseRef): Promise<CrossRef[] | null>
  /** The notes of one commentary on a verse; null when this copy has no commentary. */
  getCommentary(work: CommentaryWork, verse: VerseRef): Promise<CommentaryNote[] | null>
  /** The dictionaries' headings and the keys that find them; null when this copy has no dictionary. */
  getDictionaryRows(): Promise<DictionaryRow[] | null>
  /** One article; null when there is none with that heading. */
  getArticle(work: DictionaryWork, heading: string): Promise<ArticleText | null>
  /** The topical books' subjects and the keys that find them; null when this copy has no topics. */
  getTopicRows(): Promise<TopicRow[] | null>
  /** One subject's points; null when there is none with that heading. */
  getTopic(work: TopicWork, heading: string): Promise<TopicPoint[] | null>
  /** The subjects that cite a verse, the shortest passage first; null when this copy has no topics. */
  getVerseTopics(verse: VerseRef): Promise<VerseTopic[] | null>
  /** The teacher's notes on verses, in Bible order. */
  getNotes(): Promise<VerseNote[]>
  /** Writes a note at once (id null: a new one). Synchronous, so nothing typed is lost as the window closes. Null: not saved. */
  saveNote(id: number | null, span: VerseSpan, text: string): VerseNote | null
  /** False: not deleted. */
  deleteNote(id: number): boolean
  /** Undoes a delete. False: not restored. */
  restoreNote(note: VerseNote): boolean
  /** Asks where, and writes every note to a text file. */
  saveNotesFile(): Promise<SaveResult>
  /** Asks for a notes file and adds the notes that are not here yet. */
  bringInNotes(): Promise<BringInResult>
  /** Opens the folder with the automatic copies. */
  openNotesCopies(): Promise<void>
  getStrongsOnDisplay(): Promise<boolean>
  setStrongsOnDisplay(on: boolean): Promise<void>
  getSearchPrefs(): Promise<SearchPrefs>
  setSearchPrefs(prefs: SearchPrefs): Promise<void>
  getStudyPrefs(): Promise<StudyPrefs>
  setStudyPrefs(prefs: StudyPrefs): Promise<void>
  /** The online resource links. */
  getLinks(): Promise<ResourceLink[]>
  /** Saves the links; returns them as saved (cleaned). */
  setLinks(links: ResourceLink[]): Promise<ResourceLink[]>
  /** Opens a saved link in the web browser, filled in for the chapter. */
  openLink(id: string, chapter: ChapterRef): Promise<OpenLinkResult>
  /** The bundled maps; [] when there are none. */
  getMapCatalog(): Promise<MapEntry[]>
  /** The bundled instruction videos; [] when this copy has none. */
  getVideoCatalog(): Promise<VideoEntry[]>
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
  /** Saves the user's start for a verse of one recording of a chapter (ChapterAudio.fixKey); null removes it. */
  setVerseFix(fixKey: string, verse: number, seconds: number | null): Promise<void>
  /** Finds verse times for the own recordings that have none (downloading the speech tool first if needed). */
  startVerseFinder(): Promise<void>
  pauseVerseFinder(paused: boolean): Promise<void>
  stopVerseFinder(): Promise<void>
  loadGroups(groups: RefGroup[]): Promise<DisplayGroup[]>
  /** The translations that can go beside the KJV, in order. */
  getTranslations(): Promise<TranslationInfo[]>
  /** Every verse of one of them. Fails if its file cannot be read. */
  getTranslation(id: string): Promise<TranslationRow[]>
  /** The verses of the KJV that a translation does not have, and those numbered differently there. */
  getMissingVerses(): Promise<MissingVerses>
  getStyles(): Promise<Styles>
  setStyles(styles: Styles): Promise<void>
  addHighlights(ranges: VerseRange[], color: string): Promise<void>
  /** Takes the color, bold and underline off the words. */
  removeHighlights(ranges: VerseRange[]): Promise<void>
  /** Makes words bold or underlined, or, when all of them are already, takes it off. */
  toggleWordMark(ranges: VerseRange[], kind: WordMarkKind): Promise<void>
  addRecent(input: string): Promise<void>
  listRecent(): Promise<string[]>
  removeRecent(inputs: string[]): Promise<void>
  clearRecent(): Promise<void>
  /** Puts these in Recent, in this order, in place of what is there. */
  replaceRecent(inputs: string[]): Promise<void>
  /** Asks for a saved list and reads it; Recent stays as it is. */
  openRecentFile(): Promise<RecentFileResult>
  saveTextFile(suggestedName: string, content: string): Promise<SaveResult>
  printHtml(html: string): Promise<PrintResult>
  /** Saves Help, given as a page to print, as a PDF where the user chooses, and opens it. */
  saveHelpPdf(html: string): Promise<LessonExportResult>
  exportBible(request: ExportRequest): Promise<SaveResult>
  cancelExport(): Promise<void>
  getLesson(): Promise<KeptLesson | null>
  setLesson(kept: KeptLesson | null): Promise<void>
  /** Asks for a lesson file and reads it. */
  openLessonFile(): Promise<LessonFileResult>
  /** Writes to `path` when main allows it, otherwise asks with the save dialog (suggested name: the title). */
  saveLessonFile(path: string | null, title: string, text: string): Promise<SaveLessonResult>
  /** Keeps a picture for the lesson's slides; its name in the store, or null when it is not a PNG or JPEG. */
  addPicture(bytes: Uint8Array): Promise<string | null>
  /** A font or character table the PDF reader needs, from the program's folder. */
  getPdfFile(name: string): Promise<Uint8Array | null>
  /** Has PowerPoint, if it is installed, turn a copy of the file into a PDF. */
  openPresentation(bytes: Uint8Array, name: string): Promise<Presentation>
  /** Asks where to save, writes the lesson as Word or PDF, and opens it if asked. */
  exportLesson(request: LessonExportRequest): Promise<LessonExportResult>
  /** Saves a lesson's student handout, or its answer sheet. */
  exportHandout(request: HandoutRequest): Promise<LessonExportResult>
  /** A yearly reading plan for these choices. It is not kept. */
  makePlan(choices: PlanChoices): Promise<MadePlan>
  /** The plan being followed. */
  getPlan(): Promise<ReadingPlan | null>
  setPlan(plan: ReadingPlan): Promise<void>
  /** Saves a plan as a file to print. */
  exportPlan(request: PlanPrintRequest): Promise<LessonExportResult>
  /** The verses being learned by heart. */
  getMemory(): Promise<MemoryVerse[]>
  setMemory(list: MemoryVerse[]): Promise<void>
  /** Saves memory verses as cards to print and cut out. */
  exportCards(request: CardsRequest): Promise<LessonExportResult>
  listFonts(): Promise<string[]>
  getDisplayInfo(): Promise<DisplayInfo>
  setDisplayMonitor(id: number | null): Promise<void>
  getPanelCollapsed(panel: PanelName): Promise<boolean>
  setPanelCollapsed(panel: PanelName, collapsed: boolean): Promise<void>
  /** Which sections are in their own windows. */
  getPopouts(): Promise<PopoutOpen>
  setPopoutOpen(panel: PopoutPanel, open: boolean): Promise<void>
  /** Brings a section's window to the front. */
  focusPopout(panel: PopoutPanel): Promise<void>
  /** Opens the display window, which shows whatever was last given to present(). */
  startPresenting(): Promise<void>
  stopPresenting(): Promise<void>
  present(state: DisplayState): void
  scroll(cmd: ScrollCommand): void
  onDisplayInfo(cb: (info: DisplayInfo) => void): Unsubscribe
  onScrollPos(cb: (top: number) => void): Unsubscribe
  /** The display window was closed some way other than stopPresenting(). */
  onPresentingEnded(cb: () => void): Unsubscribe
  /** The user closed a section's window. */
  onPopoutClosed(cb: (panel: PopoutPanel) => void): Unsubscribe
  onExportProgress(cb: (progress: ExportProgress) => void): Unsubscribe
  onAudioState(cb: (state: AudioState) => void): Unsubscribe
  onDownloadProgress(cb: (download: DownloadState) => void): Unsubscribe
  onFinderProgress(cb: (finder: FinderState) => void): Unsubscribe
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
