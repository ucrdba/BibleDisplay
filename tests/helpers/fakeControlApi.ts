import type { RecentFileResult } from '../../src/shared/recentList'
import { vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_AUDIO_PREFS, type AudioState, type ChapterAudio } from '../../src/shared/audio'
import { BOOKS } from '../../src/shared/books'
import type { MissingVerses, TranslationInfo, TranslationRow } from '../../src/shared/compare'
import type { CommentaryNote } from '../../src/shared/commentary'
import type { CrossRef } from '../../src/shared/crossRefs'
import type { ArticleText, DictionaryRow } from '../../src/shared/dictionary'
import { readingDates, type MadePlan, type PlanChoices, type PlanPrintRequest, type ReadingPlan } from '../../src/shared/readingPlan'
import type { CardsRequest, MemoryVerse } from '../../src/shared/memory'
import type { SearchHit } from '../../src/shared/search'
import type { KeptLesson, LessonFileResult, SaveLessonResult } from '../../src/shared/lesson'
import type { HandoutRequest, LessonExportResult } from '../../src/shared/lessonExport'
import type { MapEntry } from '../../src/shared/maps'
import { sortNotes, type BringInResult, type VerseNote } from '../../src/shared/notes'
import type { VideoEntry } from '../../src/shared/videos'
import { DEFAULT_LINKS, normalizeLinks, type OpenLinkResult, type ResourceLink } from '../../src/shared/resourceLinks'
import { FOLDED_AT_FIRST } from '../../src/shared/panels'
import { emptyPopouts, openFlags, type PopoutPanel } from '../../src/shared/popouts'
import { DEFAULT_SEARCH_PREFS } from '../../src/shared/search'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { DEFAULT_STYLES } from '../../src/shared/styles'
import type { TopicPoint, TopicRow, VerseTopic } from '../../src/shared/topics'
import type { DisplayGroup, RefGroup, VerseCounts, VerseData } from '../../src/shared/types'

/** Every chapter in this fake Bible has 40 verses. */
export const VERSES = 40
export const COUNTS: VerseCounts = Object.fromEntries(BOOKS.map(b => [b.id, Array.from({ length: b.chapters }, () => VERSES)]))

const TEXT = 'God so loved'

export const FAKE_AUDIO_STATE: AudioState = {
  prefs: DEFAULT_AUDIO_PREFS,
  defaultLibrivoxFolder: 'C:\\Docs\\Bible Display Audio',
  own: { count: 0, withTimes: 0, summary: 'No chapters found.', unmatched: [], duplicates: [] },
  librivox: { count: 0, ready: false, totalBytes: 2904936924 },
  download: { kind: 'idle' },
  finder: { kind: 'idle' },
  speechAvailable: false,
}

export function fakeGroups(groups: RefGroup[]): DisplayGroup[] {
  return groups.map(g => {
    const verses: VerseData[] = []
    for (let c = g.startChapter; c <= g.endChapter; c++) {
      const from = c === g.startChapter ? g.startVerse : 1
      const to = c === g.endChapter ? Math.min(g.endVerse, VERSES) : VERSES
      for (let v = from; v <= to; v++) {
        verses.push({ bookId: g.bookId, chapter: c, verse: v, text: TEXT, redLetter: [], highlights: [], strongs: [{ start: 0, end: 3, id: 'G2316' }] })
      }
    }
    return { label: g.label, verses }
  })
}

const nothing = () => {}

/** A complete ControlApi whose calls can be inspected; pass overrides to change some of it. */
export function fakeControlApi(overrides: Partial<ControlApi> = {}) {
  const popoutClosedListeners = new Set<(panel: PopoutPanel) => void>()
  let notes: VerseNote[] = []
  let lastNote = 0
  const fake = {
    verseCounts: vi.fn(async () => COUNTS),
    allVerses: vi.fn(async () => []),
    hasStrongs: vi.fn(async () => true),
    getStrongsEntry: vi.fn(async (id: string) => ({ id, lemma: 'x', xlit: 'theos', pron: '', derivation: '', definition: `about ${id}`, kjvDef: '' })),
    getCrossRefs: vi.fn(async (): Promise<CrossRef[] | null> => []),
    getCommentary: vi.fn(async (): Promise<CommentaryNote[] | null> => []),
    getDictionaryRows: vi.fn(async (): Promise<DictionaryRow[] | null> => []),
    getArticle: vi.fn(async (): Promise<ArticleText | null> => null),
    getTopicRows: vi.fn(async (): Promise<TopicRow[] | null> => []),
    getTopic: vi.fn(async (): Promise<TopicPoint[] | null> => null),
    getVerseTopics: vi.fn(async (): Promise<VerseTopic[] | null> => []),
    getNotes: vi.fn(async (): Promise<VerseNote[]> => [...notes]),
    saveNote: vi.fn((id: number | null, span: VerseNote['span'], text: string): VerseNote | null => {
      const note = { id: id ?? ++lastNote, span, text, createdAt: 'then', changedAt: 'now' }
      notes = sortNotes([...notes.filter(n => n.id !== note.id), note])
      return note
    }),
    deleteNote: vi.fn((id: number) => {
      notes = notes.filter(n => n.id !== id)
      return true
    }),
    restoreNote: vi.fn((note: VerseNote) => {
      notes = sortNotes([...notes, note])
      return true
    }),
    saveNotesFile: vi.fn(async () => ({ kind: 'canceled' as const })),
    bringInNotes: vi.fn(async (): Promise<BringInResult> => ({ kind: 'canceled' })),
    openNotesCopies: vi.fn(async () => {}),
    getWordCount: vi.fn(async () => 0),
    getWordStudy: vi.fn(async (): Promise<SearchHit[]> => []),
    getStrongsOnDisplay: vi.fn(async () => false),
    setStrongsOnDisplay: vi.fn(async () => {}),
    getSearchPrefs: vi.fn(async () => DEFAULT_SEARCH_PREFS),
    setSearchPrefs: vi.fn(async () => {}),
    getStudyPrefs: vi.fn(async () => DEFAULT_STUDY_PREFS),
    setStudyPrefs: vi.fn(async () => {}),
    getLinks: vi.fn(async (): Promise<ResourceLink[]> => DEFAULT_LINKS.map(l => ({ ...l }))),
    setLinks: vi.fn(async (links: ResourceLink[]) => normalizeLinks(links)),
    openLink: vi.fn(async (): Promise<OpenLinkResult> => ({ ok: true })),
    getMapCatalog: vi.fn(async (): Promise<MapEntry[]> => []),
    getVideoCatalog: vi.fn(async (): Promise<VideoEntry[]> => []),
    getAudioState: vi.fn(async () => FAKE_AUDIO_STATE),
    setAudioPrefs: vi.fn(async () => FAKE_AUDIO_STATE),
    chooseAudioFolder: vi.fn(async () => FAKE_AUDIO_STATE),
    startLibrivoxDownload: vi.fn(async () => {}),
    cancelLibrivoxDownload: vi.fn(async () => {}),
    getChapterAudio: vi.fn(async (): Promise<ChapterAudio | null> => null),
    setVerseFix: vi.fn(async () => {}),
    startVerseFinder: vi.fn(async () => {}),
    pauseVerseFinder: vi.fn(async () => {}),
    stopVerseFinder: vi.fn(async () => {}),
    loadGroups: vi.fn(async (groups: RefGroup[]) => fakeGroups(groups)),
    getTranslations: vi.fn(async (): Promise<TranslationInfo[]> => []),
    getTranslation: vi.fn(async (_: string): Promise<TranslationRow[]> => []),
    getMissingVerses: vi.fn(async (): Promise<MissingVerses> => ({ verses: [], moved: [] })),
    getStyles: vi.fn(async () => DEFAULT_STYLES),
    setStyles: vi.fn(async () => {}),
    addHighlights: vi.fn(async () => {}),
    removeHighlights: vi.fn(async () => {}),
    toggleWordMark: vi.fn(async () => {}),
    addRecent: vi.fn(async () => {}),
    listRecent: vi.fn(async () => ['ps 23']),
    removeRecent: vi.fn(async () => {}),
    clearRecent: vi.fn(async () => {}),
    replaceRecent: vi.fn(async (_: string[]) => {}),
    openRecentFile: vi.fn(async (): Promise<RecentFileResult> => ({ kind: 'canceled' })),
    saveTextFile: vi.fn(async () => ({ kind: 'canceled' as const })),
    printHtml: vi.fn(async () => ({ kind: 'canceled' as const })),
    saveHelpPdf: vi.fn(async (_: string): Promise<LessonExportResult> => ({ kind: 'canceled' })),
    exportBible: vi.fn(async () => ({ kind: 'canceled' as const })),
    cancelExport: vi.fn(async () => {}),
    makePlan: vi.fn(async (choices: PlanChoices): Promise<MadePlan> => fakePlan(choices)),
    getPlan: vi.fn(async (): Promise<ReadingPlan | null> => null),
    setPlan: vi.fn(async (_: ReadingPlan) => {}),
    exportPlan: vi.fn(async (_: PlanPrintRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
    getMemory: vi.fn(async (): Promise<MemoryVerse[]> => []),
    setMemory: vi.fn(async (_: MemoryVerse[]) => {}),
    exportCards: vi.fn(async (_: CardsRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
    getLesson: vi.fn(async (): Promise<KeptLesson | null> => null),
    setLesson: vi.fn(async () => {}),
    openLessonFile: vi.fn(async (): Promise<LessonFileResult> => ({ kind: 'canceled' })),
    saveLessonFile: vi.fn(async (): Promise<SaveLessonResult> => ({ kind: 'canceled' })),
    addPicture: vi.fn(async (_: Uint8Array): Promise<string | null> => `${'ab'.repeat(32)}.png`),
    openPresentation: vi.fn(async (_: Uint8Array, _name: string) => ({ kind: 'error' as const, message: 'No PowerPoint' })),
    getPdfFile: vi.fn(async (_: string): Promise<Uint8Array | null> => null),
    exportLesson: vi.fn(async () => ({ kind: 'canceled' as const })),
    exportHandout: vi.fn(async (_: HandoutRequest): Promise<LessonExportResult> => ({ kind: 'canceled' })),
    listFonts: vi.fn(async () => ['Georgia', 'Arial']),
    getDisplayInfo: vi.fn(async () => ({ width: 1920, height: 1080, secondMonitor: true, monitors: [], chosenMonitorId: null, activeMonitorId: null })),
    setDisplayMonitor: vi.fn(async () => {}),
    getPanelCollapsed: vi.fn(async (panel: Parameters<ControlApi['getPanelCollapsed']>[0]) => FOLDED_AT_FIRST.includes(panel)),
    setPanelCollapsed: vi.fn(async () => {}),
    getPopouts: vi.fn(async () => openFlags(emptyPopouts())),
    setPopoutOpen: vi.fn(async () => {}),
    focusPopout: vi.fn(async () => {}),
    onPopoutClosed: vi.fn((cb: (panel: PopoutPanel) => void) => {
      popoutClosedListeners.add(cb)
      return () => popoutClosedListeners.delete(cb)
    }),
    startPresenting: vi.fn(async () => {}),
    stopPresenting: vi.fn(async () => {}),
    present: vi.fn(),
    scroll: vi.fn(),
    onDisplayInfo: vi.fn(() => nothing),
    onScrollPos: vi.fn(() => nothing),
    onPresentingEnded: vi.fn((_cb: () => void) => nothing),
    onExportProgress: vi.fn(() => nothing),
    onAudioState: vi.fn(() => nothing),
    onDownloadProgress: vi.fn(() => nothing),
    onFinderProgress: vi.fn(() => nothing),
  } satisfies ControlApi
  /** Test-only: as if the user closed this section's window. */
  const popoutClosed = (panel: PopoutPanel) => popoutClosedListeners.forEach(cb => cb(panel))
  const api = Object.assign(fake, { popoutClosed }, overrides as object)
  ;(window as unknown as { bible: { control: ControlApi } }).bible = { control: api }
  return api
}

/** Sixty readings, one Psalm a day. */
export const fakePlan = (choices: PlanChoices): MadePlan => ({
  plan: {
    ...choices,
    days: readingDates(choices.start, choices.freeDay, 60).map((date, i) => ({ date, passages: [{ bookId: 19, from: i + 1, to: i + 1 }], read: false })),
  },
  minutes: 11,
})
