import type { ReadingFront } from '../../../shared/studyPrefs'
import { IMPORT_LIMIT } from '../../../shared/importList'
import { emptySlide, slideLabel, toDisplaySlide, type SlideStep } from '../../../shared/slides'
import { SlideTab } from './SlideTab'
import { SlideWindow } from './SlideWindow'
import { useSlidesFromFile } from './useSlidesFromFile'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ControlApi } from '../../../shared/api'
import { chapterKey, DEFAULT_AUDIO_PREFS, nextSpeed, type AudioState } from '../../../shared/audio'
import { bookById } from '../../../shared/books'
import { columnTemplate, DEFAULT_COLUMN_WIDTHS, fitColumns, MAX_SIDE, maxSide, MIN_SIDE, type ColumnWidths } from '../../../shared/columns'
import { chaptersOf, sameChapter, type ChapterRef } from '../../../shared/chapters'
import { toVerseList, toVerseText } from '../../../shared/exportVerses'
import { EMPTY_SELECTION, clickSelection, contextSelection, joinSelected, type ListSelection } from '../../../shared/listSelection'
import { DEFAULT_LESSON_EXPORT_PREFS } from '../../../shared/lessonExport'
import { findMap, stepLabel, stepProblem, withCatalogTitles } from '../../../shared/lessonCheck'
import { accountPassages, entryById, entryForVerse, toColumns } from '../../../shared/harmony'
import { toDisplayMap, type MapEntry } from '../../../shared/maps'
import { WHOLE_VIEW } from '../../../shared/mapView'
import { POPOUT_PANELS, POPOUT_TITLES, type PopoutPanel } from '../../../shared/popouts'
import { NOTHING_SHOWN, type Shown } from '../../../shared/presenting'
import { keysAt } from '../../../shared/dictionary'
import { parseReferences } from '../../../shared/parser'
import { checkVerseFix, NUDGE, playFromTime, REACTION, roundTime, verseAt } from '../../../shared/verseStarts'
import { covers, noteCounts, passageFor } from '../../../shared/notes'
import { toReferenceText, type ClickMods, type Passage, type VerseRef } from '../../../shared/pickerSelection'
import { playlist, type Piece } from '../../../shared/playlist'
import { buildPrintHtml } from '../../../shared/printHtml'
import { SAMPLE_CHAPTER } from '../../../shared/resourceLinks'
import { DEFAULT_SEARCH_PREFS, hitReference, parseSearchPrefix, type SearchPrefs, type SearchQuery } from '../../../shared/search'
import { lookupTarget, strongsAt, type VersePoint } from '../../../shared/strongs'
import { isSizedSection, stepSectionSize, USUAL_SIZE } from '../../../shared/sectionSize'
import { DEFAULT_STUDY_PREFS, stepNoteSize, stepReadingSize } from '../../../shared/studyPrefs'
import { stepScale, type Styles } from '../../../shared/styles'
import { themeVars } from '../../../shared/theme'
import type { DisplayInfo, RefError, RefGroup, ScrollCommand, VerseRange, VerseSpan, WordMarkKind } from '../../../shared/types'
import type { VideoEntry } from '../../../shared/videos'
import { scrollTarget } from '../display/scroll'
import { AudioBar } from './AudioBar'
import { AudioSettings } from './AudioSettings'
import { BrowsePanel } from './BrowsePanel'
import { ColumnHandle } from './ColumnHandle'
import { CommentaryPanel } from './CommentaryPanel'
import { DictionaryPanel } from './DictionaryPanel'
import { ColumnSections } from './ColumnSections'
import { FIND_SECTIONS, STUDY_SECTIONS, type FindSection, type StudySection } from '../../../shared/studyOrder'
import { NotesPanel, type NotesView } from './NotesPanel'
import { useNotes } from './useNotes'
import { CrossRefsPanel } from './CrossRefsPanel'
import './control.css'
import { ExportPanel } from './ExportPanel'
import { HelpPanel } from './HelpPanel'
import { SettingsDialog } from './SettingsDialog'
import { useLinks } from './useLinks'
import { keyToAction } from './keys'
import { passageGroup, type PlanPassage, type ReadingPlan } from '../../../shared/readingPlan'
import { HandoutWindow } from './HandoutWindow'
import { PlanPanel } from './PlanPanel'
import { PlanPrintDialog, type PlanPrintPrefs } from './PlanPrintDialog'
import { usePlan } from './usePlan'
import type { MemoryVerse } from '../../../shared/memory'
import { CardsPrintDialog, type CardsFilePrefs } from './CardsPrintDialog'
import { MemoryPanel } from './MemoryPanel'
import { PracticeWindow } from './PracticeWindow'
import { useMemory } from './useMemory'
import { LessonExportDialog } from './LessonExportDialog'
import { LessonList } from './LessonList'
import { LinkButtons } from './LinkButtons'
import { LessonNoteStrip } from './LessonNoteStrip'
import { ListTabs, type ListTab } from './ListTabs'
import { MonitorList } from './MonitorSelect'
import { PopoutHostContext, type PopoutHost } from './popoutHost'
import { PopoutWindow } from './PopoutWindow'
import { PresentBar } from './PresentBar'
import { PreviewPanel } from './PreviewPanel'
import { ReadingPane } from './ReadingPane'
import { RecentList } from './RecentList'
import { WorkButtonsContext } from './WorkChoices'
import { ReferenceInput } from './ReferenceInput'
import { SearchPanel } from './SearchPanel'
import type { SectionPopout } from './Section'
import { SectionBody, type SectionSize } from './SectionBody'
import { SidePanel } from './SidePanel'
import { HarmonyPanel } from './HarmonyPanel'
import { HarmonyView } from './HarmonyView'
import { MapsPanel } from './MapsPanel'
import { MapViewer } from './MapViewer'
import { StrongsPanel } from './StrongsPanel'
import {
  displayStrongs,
  followLink,
  goBack,
  INITIAL_STRONGS,
  showLookup,
  type StrongsState,
  type StrongsView,
} from './strongsState'
import { TeacherView } from './TeacherView'
import { TextStyleDialog } from './TextStyleDialog'
import { useBibleIndex } from './useBibleIndex'
import { goToVerse } from './followVerse'
import { useAudioDisplay } from './useAudioDisplay'
import { useVolume } from './useVolume'
import { useChapterAudio } from './useChapterAudio'
import { usePlaylist } from './usePlaylist'
import { useCommentary } from './useCommentary'
import { TopicsPanel } from './TopicsPanel'
import { useDictionary } from './useDictionary'
import { useTopics, useVerseTopics } from './useTopics'
import { useCrossRefs } from './useCrossRefs'
import { useLesson } from './useLesson'
import { useLessonFiles } from './useLessonFiles'
import { usePresenting } from './usePresenting'
import { useReading } from './useReading'
import { useSearch } from './useSearch'
import { useSelection } from './useSelection'
import type { VerseTools } from './ClassVerses'
import { useTimedChapters } from './useTimedChapters'
import { verseAudioItems, type VerseAudioActions } from './verseAudioMenu'
import { CompareMenu } from './CompareMenu'
import { MissingVersesDialog } from './MissingVersesDialog'
import { useTranslations } from './useTranslations'
import { useHarmonyTab } from './useHarmonyTab'
import { useMapTab } from './useMapTab'
import { usePopouts } from './usePopouts'
import { usePanels, useStudyPrefs } from './useStudyPrefs'

const api = () => window.bible.control
/** Matches line-height in reading.css. */
const READING_LINE_HEIGHT = 1.6
const NO_WORDS: VerseRange[] = []
const subscribeExportProgress: ControlApi['onExportProgress'] = cb => api().onExportProgress(cb)
const SECTION_CLASS: Partial<Record<PopoutPanel, string>> = { display: 'section--display', harmony: 'section--harmony', commentary: 'section--commentary', dictionary: 'section--commentary section--dictionary', topics: 'section--commentary section--dictionary section--topics' }
const inFind = (p: PopoutPanel) => (FIND_SECTIONS as readonly PopoutPanel[]).includes(p)
const TEXT_INPUTS = ['', 'text', 'search', 'number', 'email', 'url', 'tel', 'password']
/** Text is typed here: a text box, not a slider, checkbox or button. */
const isTextEntry = (el: Element | null) =>
  !!el &&
  ((el.tagName === 'INPUT' && TEXT_INPUTS.includes((el.getAttribute('type') ?? '').toLowerCase())) ||
    el.tagName === 'TEXTAREA' ||
    (el as HTMLElement).isContentEditable === true)
/** The document a key event was pressed in: an element's, a document itself, or a window's. */
const keyDocument = (target: EventTarget | null): Document | null => {
  if (!target) return null
  if ('nodeType' in target) return (target as Node).nodeType === 9 ? (target as Document) : (target as Node).ownerDocument
  return (target as Window).document ?? null
}

export function ControlScreen() {
  const index = useBibleIndex()
  const [input, setInput] = useState('')
  const [errors, setErrors] = useState<RefError[]>([])
  const selection = useSelection(index)
  const reading = useReading(index)
  const { prefs: savedPrefs, update: updatePrefs } = useStudyPrefs()
  const prefs = savedPrefs ?? DEFAULT_STUDY_PREFS
  const { folded, fold } = usePanels()
  const popouts = usePopouts()
  const popoutsRef = useRef(popouts)
  popoutsRef.current = popouts
  // The columns area's width, measured, so the side columns can give way in a narrow window.
  const [columnsWidth, setColumnsWidth] = useState(0)
  const columnsObserver = useRef<ResizeObserver | null>(null)
  const columnsRef = useCallback((el: HTMLDivElement | null) => {
    columnsObserver.current?.disconnect()
    columnsObserver.current = null
    if (!el) return
    columnsObserver.current = new ResizeObserver(([entry]) => setColumnsWidth(entry.contentRect.width))
    columnsObserver.current.observe(el)
  }, [])
  // While an edge is dragged its width is shown here and saved when it is let go.
  const [draggedWidths, setDraggedWidths] = useState<ColumnWidths | null>(null)
  const widths = draggedWidths ?? prefs.columns
  const shown = fitColumns(columnsWidth, widths, { find: folded.find, study: folded.study })
  const sideMax = (other: number) => (columnsWidth > 0 ? maxSide(columnsWidth, other) : MAX_SIDE)
  const setColumn = (column: keyof ColumnWidths, width: number | null) => {
    setDraggedWidths(null)
    updatePrefs({ columns: { ...prefs.columns, [column]: width ?? DEFAULT_COLUMN_WIDTHS[column] } })
  }
  const [maps, setMaps] = useState<MapEntry[] | null>(null)
  // The slide being taught has a tab of its own while it is the lesson's current step. Whatever else comes forward puts it behind.
  const [slideFront, setSlideFront] = useState(false)
  const updateFront = (patch: Parameters<typeof updatePrefs>[0]) => {
    if (typeof patch === 'object' && patch.front) setSlideFront(false)
    updatePrefs(patch)
  }
  const lesson = useLesson(
    () => api().getLesson(),
    kept => void api().setLesson(kept),
  )
  const currentStep = lesson.current !== null ? lesson.kept?.lesson.steps[lesson.current] : undefined
  const slideNow = currentStep?.kind === 'slide' ? currentStep : null
  const slideShown = useMemo(() => slideNow && toDisplaySlide(slideNow, lesson.out), [slideNow, lesson.out])
  const onSlide = slideFront && slideShown !== null
  const mapTab = useMapTab(maps, savedPrefs, updateFront)
  const mapFront = !onSlide && mapTab.front === 'map' && mapTab.entry !== null
  const harmony = useHarmonyTab(savedPrefs, updateFront)
  const harmonyFront = !onSlide && mapTab.front === 'harmony' && harmony.entry !== null
  const harmonyRef = useRef<HTMLDivElement>(null)
  // Choosing or reading verses shows the text.
  const toFront = (front: ReadingFront) => {
    setSlideFront(false)
    mapTab.setFront(front)
  }
  const toText = () => toFront('text')
  const paneRef = useRef<HTMLDivElement>(null)
  const [recent, setRecent] = useState<string[]>([])
  const [recentSel, setRecentSel] = useState<ListSelection>(EMPTY_SELECTION)
  const [styles, setStyles] = useState<Styles | null>(null)
  const [fonts, setFonts] = useState<string[]>([])
  const [info, setInfo] = useState<DisplayInfo>({
    width: 1920,
    height: 1080,
    secondMonitor: true,
    monitors: [],
    chosenMonitorId: null,
    activeMonitorId: null,
  })
  const [helpOpen, setHelpOpen] = useState(false)
  const [videos, setVideos] = useState<VideoEntry[]>([])
  useEffect(() => {
    api()
      .getVideoCatalog()
      .then(setVideos)
      .catch(e => console.error('The video list could not be read:', e))
  }, [])
  const [exportOpen, setExportOpen] = useState(false)
  const [lessonExportOpen, setLessonExportOpen] = useState(false)
  const [lessonExportPrefs, setLessonExportPrefs] = useState(DEFAULT_LESSON_EXPORT_PREFS)
  const [handoutOpen, setHandoutOpen] = useState(false)
  const plan = usePlan()
  const [printPlan, setPrintPlan] = useState<ReadingPlan | null>(null)
  const [planPrint, setPlanPrint] = useState<PlanPrintPrefs>({ numbers: false, format: 'pdf', open: true })
  const memory = useMemory()
  /** The verses being practiced, while that window is open. */
  const [practicing, setPracticing] = useState<MemoryVerse[] | null>(null)
  const [cardsOpen, setCardsOpen] = useState(false)
  const [cardFiles, setCardFiles] = useState<CardsFilePrefs>({ format: 'pdf', open: true })
  const [handoutFiles, setHandoutFiles] = useState({ format: DEFAULT_LESSON_EXPORT_PREFS.format, open: DEFAULT_LESSON_EXPORT_PREFS.open })
  const [styleOpen, setStyleOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const { links, save: saveLinks } = useLinks()
  const [audioState, setAudioState] = useState<AudioState | null>(null)
  const [audioOpen, setAudioOpen] = useState(false)
  const [strongsAvailable, setStrongsAvailable] = useState(false)
  const [strongs, setStrongs] = useState<StrongsState>(INITIAL_STRONGS)
  const [strongsMark, setStrongsMark] = useState<VerseRange | null>(null)
  const [strongsOnDisplay, setStrongsOnDisplay] = useState(false)
  // The verse whose cross-references are listed: the last verse clicked, or the first verse shown.
  const [crossRefVerse, setCrossRefVerse] = useState<VerseRef | null>(null)
  const crossRefs = useCrossRefs(crossRefVerse)
  const commentary = useCommentary(prefs.commentary, crossRefVerse)
  const notes = useNotes()
  const dictionary = useDictionary(prefs.dictionary, work => updatePrefs({ dictionary: work }))
  const topics = useTopics(prefs.topics, work => updatePrefs({ topics: work }))
  const verseTopics = useVerseTopics(crossRefVerse)
  const [notesView, setNotesView] = useState<NotesView>('verse')
  const noteMarks = useMemo(() => noteCounts(notes.list), [notes.list])
  // A section that is asked for may be far down its column: bring it into view.
  const [asked, setAsked] = useState<{ panel: PopoutPanel } | null>(null)
  useEffect(() => {
    if (asked) document.querySelector(`section[aria-label="${POPOUT_TITLES[asked.panel]}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [asked])
  // Moving to a verse outside the note being written finishes it.
  useEffect(() => {
    if (notes.draft && crossRefVerse && !covers(notes.draft.span, crossRefVerse)) notes.finish()
  }, [crossRefVerse])
  const shownStrongs = useMemo(
    () => displayStrongs(strongs, strongsOnDisplay, strongsMark),
    [strongs, strongsOnDisplay, strongsMark],
  )
  // What Send, Present and Follow use: the map when its tab is in front, otherwise the selected verses.
  const shownMap = useMemo(
    () => (mapFront && mapTab.entry ? toDisplayMap(mapTab.entry, mapTab.view) : null),
    [mapFront, mapTab.entry, mapTab.view],
  )
  const chosenNow = useMemo<Shown>(
    () =>
      onSlide && slideShown
        ? { ...NOTHING_SHOWN, slide: slideShown }
        : shownMap
        ? { ...NOTHING_SHOWN, map: shownMap }
        : harmonyFront && harmony.shown
        ? { ...NOTHING_SHOWN, ...harmony.shown }
        : { passages: selection.passages, groups: selection.groups, strongs: shownStrongs, map: null },
    [onSlide, slideShown, shownMap, harmonyFront, harmony.shown, selection.passages, selection.groups, shownStrongs],
  )
  // While an event's verses load, what was in front before stays, so nothing in between reaches the class.
  const lastFront = useRef<Shown>(NOTHING_SHOWN)
  const inFront = harmonyFront && !harmony.shown ? lastFront.current : chosenNow
  lastFront.current = inFront
  const translations = useTranslations(prefs.compare)
  const [missingOpen, setMissingOpen] = useState(false)
  const closeMissing = useCallback(() => setMissingOpen(false), [])
  const presenting = usePresenting(inFront, { follow: prefs.follow, setFollow: follow => updatePrefs({ follow }) }, translations.forClass)
  // Show on display: opens the map and sends it in one step.
  const showMapNow = (id: string) => {
    const entry = maps?.find(m => m.id === id)
    if (!entry) return
    const view = mapTab.entry?.id === id ? mapTab.view : WHOLE_VIEW
    mapTab.open(id)
    presenting.showNow({ ...NOTHING_SHOWN, map: toDisplayMap(entry, view) })
  }
  // The same for an event. A later choice wins if its verses are slow to load.
  const eventsShown = useRef(0)
  const showEventNow = (id: string) => {
    const entry = entryById(id)
    if (!entry) return
    const n = ++eventsShown.current
    const hidden = harmony.entry?.id === id ? harmony.hidden : new Set<number>()
    harmony.open(id)
    void api()
      .loadGroups(entry.accounts.flatMap(accountPassages))
      .then(groups => n === eventsShown.current && presenting.showNow({ ...NOTHING_SHOWN, ...toColumns(entry, groups, hidden) }))
      .catch(() => {})
  }
  const [scrollTop, setScrollTop] = useState(0)
  const [words, setWords] = useState<VerseRange[]>([])
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  const saveNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [listTab, setListTab] = useState<ListTab>('lesson')
  const [searchText, setSearchText] = useState('')
  const [searchPrefs, setSearchPrefs] = useState<SearchPrefs>(DEFAULT_SEARCH_PREFS)
  const [searchSel, setSearchSel] = useState<ListSelection>(EMPTY_SELECTION)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const verseInputRef = useRef<HTMLInputElement>(null)
  const searchQuery = useMemo<SearchQuery>(() => ({ text: searchText, ...searchPrefs }), [searchText, searchPrefs])
  const search = useSearch(searchQuery)

  const recentSelected = recentSel.selected
  const resetListSel = () => setRecentSel(EMPTY_SELECTION)

  useEffect(() => {
    const a = api()
    void a.getStyles().then(setStyles)
    void a.getMapCatalog().then(setMaps, () => {
      // Unreadable catalog: no Maps section, and the remembered map is kept.
    })
    void a.getSearchPrefs().then(setSearchPrefs)
    void a.listRecent().then(setRecent)
    void a.listFonts().then(setFonts)
    void a.getDisplayInfo().then(setInfo)
    void a.hasStrongs().then(setStrongsAvailable)
    void a.getStrongsOnDisplay().then(setStrongsOnDisplay)
    const offs = [a.onDisplayInfo(setInfo), a.onScrollPos(setScrollTop)]
    return () => offs.forEach(off => off())
  }, [])

  useEffect(() => {
    void api().getAudioState().then(setAudioState)
    const offs = [
      api().onAudioState(setAudioState),
      api().onDownloadProgress(download => setAudioState(s => (s ? { ...s, download } : s))),
      api().onFinderProgress(finder => setAudioState(s => (s ? { ...s, finder } : s))),
    ]
    return () => offs.forEach(off => off())
  }, [])
  const audioPrefs = audioState?.prefs ?? DEFAULT_AUDIO_PREFS

  // Reopen the last chapter read.
  const ready = index !== null && savedPrefs !== null
  useEffect(() => {
    if (ready) reading.open(prefs.chapter)
  }, [ready])
  useEffect(() => {
    if (reading.group) updatePrefs({ chapter: reading.chapter })
  }, [reading.chapter])

  // The chapter auto-continue is opening, played until the reading pane has it (its text loads after the view switch).
  const [advanceTo, setAdvanceTo] = useState<ChapterRef | null>(null)
  const byHand = () => setAdvanceTo(null)
  useEffect(() => {
    if (advanceTo && sameChapter(advanceTo, reading.chapter)) setAdvanceTo(null)
  }, [advanceTo, reading.chapter])
  // The chapter could not be opened: play what the pane shows.
  useEffect(() => {
    if (reading.error) setAdvanceTo(null)
  }, [reading.error])
  // Changes when the folders, the downloaded chapters or the voice choice change. Not with speed, volume or auto-continue:
  // changing those must not restart the chapter. Verse times found for the open chapter are taken up at once (Play from
  // verse), without stopping it.
  const libraryKey = audioState
    ? [audioPrefs.preferred, audioPrefs.ownName, audioPrefs.ownFolder, audioPrefs.librivoxFolder, audioState.own.count, audioState.own.withTimes, audioState.librivox.count].join('|')
    : ''
  // The rest of a day's reading, being played from the Plan tab: in Chapter view, with the reading pane going along.
  const [dayPieces, setDayPieces] = useState<Piece[] | null>(null)
  const dayRuns = useRef(0)
  /** The chapter the day's reading last had the pane open. */
  const dayPane = useRef('')
  // In Selected verses view only the selected verses are played.
  const selectedPieces = useMemo(
    () => (prefs.view === 'selected' && !advanceTo && index ? playlist(selection.passages, index) : null),
    [prefs.view, advanceTo, index, selection.passages],
  )
  const pieces = dayPieces ?? selectedPieces
  const readingNow = useRef<VerseRef | null>(null)
  const queue = usePlaylist({ pieces, libraryKey, reading: readingNow, notify: message => notify(message) })
  const piece = queue.current
  // The chapter being read, or that of the selected passage being played.
  const audioChapter: ChapterRef | null = dayPieces ? (piece?.chapter ?? null) : advanceTo ?? (prefs.view === 'selected' ? (piece?.chapter ?? null) : reading.chapter)
  const sound = useVolume(audioPrefs.volume, volume => void api().setAudioPrefs({ volume }).then(setAudioState))
  const player = useChapterAudio({
    chapter: ready ? audioChapter : null,
    clip: piece,
    onClipDone: (problem, running) => {
      const next = queue.onDone(problem, running)
      if (!next) setDayPieces(null)
      return next
    },
    onStart: into => {
      const to = dayPieces?.find(p => p.key === into.key)
      if (!to || dayPane.current === chapterKey(to.chapter)) return
      dayPane.current = chapterKey(to.chapter)
      reading.open(to.chapter, { ...to.chapter, verse: into.verse ?? to.from })
    },
    speed: audioPrefs.speed,
    volume: sound.muted ? 0 : sound.volume,
    autoContinue: audioPrefs.autoContinue,
    configured: audioState !== null && (audioState.prefs.ownFolder !== null || audioState.librivox.count > 0),
    libraryKey,
    // Auto-continue moves the reading pane on like the Next button would, but leaves a map in front where it is.
    onAdvance: next => {
      setAdvanceTo(next)
      updatePrefs({ view: 'chapter' })
      reading.open(next)
    },
  })
  // The verse being read, while playing or paused: marked in the reading pane and named on the audio bar.
  const verseNow =
    audioChapter && player.audio?.verseStarts && (player.status === 'playing' || player.status === 'paused')
      ? verseAt(player.audio.verseStarts, player.position)
      : null
  readingNow.current = audioChapter && verseNow !== null ? { ...audioChapter, verse: verseNow } : null
  useEffect(
    () => queue.hold(player.status === 'playing' || player.status === 'paused'),
    [player.status, piece?.key, pieces],
  )
  const togglePlay = () => {
    if (player.status === 'ready') queue.starting()
    player.toggle()
  }
  const readVerse = prefs.markReading ? verseNow : null
  const [audioRun, setAudioRun] = useState(0)
  useAudioDisplay({
    on: prefs.followAudio,
    playing: player.status === 'playing',
    chapter: audioChapter,
    selected: piece && !dayPieces ? {
      shown: { ...NOTHING_SHOWN, passages: selection.passages, groups: selection.groups },
      key: piece.key,
    } : null,
    verse: verseNow,
    timed: !!player.audio?.verseStarts,
    run: audioRun,
    index,
    presenting,
  })
  /** Plays from a verse the user picked. */
  const playVerse = (starts: number[], v: VerseRef) => {
    const to = pieces ? queue.pieceFor(v) : null
    if (to && to !== piece) {
      queue.goTo(to)
      player.startWhenOpen({ key: to.key, verse: v.verse })
    } else if (dayPieces && !to) {
      // Outside the day's reading, which ends: the chapter plays on from there.
      setDayPieces(null)
      player.startWhenOpen({ key: chapterKey(v), verse: v.verse })
    } else {
      player.playFrom(playFromTime(starts, v.verse))
    }
    setAudioRun(n => n + 1)
  }
  /** Plays from a verse of a chapter that is not the one in the audio bar: it opens for the user, and starts there. */
  const openAndPlay = (v: VerseRef) => {
    const chapter = { bookId: v.bookId, chapter: v.chapter }
    player.startWhenOpen({ key: chapterKey(chapter), verse: v.verse })
    setDayPieces(null)
    setAdvanceTo(chapter)
    updatePrefs({ view: 'chapter' })
    reading.open(chapter, v)
    setAudioRun(n => n + 1)
  }
  const readKey = audioChapter && readVerse !== null ? `${audioChapter.bookId}.${audioChapter.chapter}.${readVerse}` : null
  const readShown =
    readKey !== null &&
    (prefs.view === 'chapter' || selection.groups.some(g => g.verses.some(v => `${v.bookId}.${v.chapter}.${v.verse}` === readKey)))
  const goToRead = () => {
    toText()
    // After the text has come forward from behind a map.
    setTimeout(() => paneRef.current && readKey && goToVerse(paneRef.current, readKey))
  }
  const openAudioSettings = () => {
    setAudioOpen(true)
    void api().getAudioState(true).then(setAudioState)
  }
  const stepSpeed = () => void api().setAudioPrefs({ speed: nextSpeed(audioPrefs.speed) }).then(setAudioState)

  // Words dragged in the text are only good for the text they came from. (The same verses loaded again are the same text.)
  useEffect(() => setWords([]), [reading.chapter, selection.passages, prefs.view])

  // A new display window starts at the top and says nothing until it scrolls.
  useEffect(() => setScrollTop(0), [presenting.presenting])

  // New results invalidate the old selection.
  useEffect(() => setSearchSel(EMPTY_SELECTION), [search.hits])

  // Opening the Search section (in its column or in its own window) retries loading the Bible text if it failed.
  const searchHidden = !popouts.out.search && (folded.find || folded.search)
  useEffect(() => {
    if (!searchHidden && search.status === 'unavailable') search.retry()
  }, [searchHidden])

  /** The user opens a chapter: a day's reading being played ends, unless it is in that chapter. */
  const leaveDay = (chapter: ChapterRef) => {
    if (dayPieces && !(piece && sameChapter(piece.chapter, chapter))) setDayPieces(null)
  }
  const openAt = (p: VerseSpan) => {
    byHand()
    const chapter = { bookId: p.bookId, chapter: p.startChapter }
    leaveDay(chapter)
    reading.open(chapter, { ...chapter, verse: p.startVerse })
  }

  // isStale: the show was overtaken (a later lesson step), so it must not bring the text forward or open it.
  const show = async (text: string, recordRecent = true, followVerse = true, isStale = () => false) => {
    if (!index) return
    const result = parseReferences(text, index)
    setErrors(result.errors)
    if (result.groups.length === 0) return
    const firstGroup = result.groups[0]
    if (followVerse) setCrossRefVerse({ bookId: firstGroup.bookId, chapter: firstGroup.startChapter, verse: firstGroup.startVerse })
    setWords([])
    if (!(await selection.set(result.groups)) || isStale()) return
    toText()
    openAt(result.groups[0])
    if (!recordRecent) return
    resetListSel()
    await api().addRecent(text)
    setRecent(await api().listRecent())
  }

  // Opening a chapter to read never touches the selection.
  const readChapter = (chapter: ChapterRef) => {
    byHand()
    leaveDay(chapter)
    toText()
    updatePrefs({ view: 'chapter' })
    reading.open(chapter)
  }

  // A cross-reference click shows it instead (Follow decides the display) or adds it, by the user's choice.
  // Either way the Cross-references list stays on the verse it was listing.
  const clickCrossRef = (t: VerseSpan) => {
    if (prefs.clicks.crossRef === 'show') {
      const text = toReferenceText([{ ...t, whole: false }])
      resetListSel()
      setInput(text)
      void show(text, false, false)
    } else addCrossRef(t)
  }
  const addCrossRef = (t: VerseSpan) => {
    setWords([])
    picked(selection.add({ ...t, whole: false }))
    openAt(t)
  }

  /** Opens a verse for the user alone: nothing goes to the display or into Recent. */
  const openForUser = ({ verse, ...chapter }: VerseRef) => {
    byHand()
    leaveDay(chapter)
    toText()
    updatePrefs({ view: 'chapter' })
    reading.open(chapter, { ...chapter, verse })
  }
  const openReading = (p: PlanPassage) => openForUser({ bookId: p.bookId, chapter: p.from, verse: p.verses?.[0] ?? 1 })
  /** Opens the first of a day's passages and plays them all, in turn. */
  const playReading = (passages: PlanPassage[]) => {
    openReading(passages[0])
    if (!index) return
    // Keys of its own each time, so the passage being played starts again when it is clicked.
    const run = ++dayRuns.current
    const list = playlist(passages.map(p => passageGroup(p, index)), index).map(p => ({ ...p, key: `day ${run} ${p.key}` }))
    setDayPieces(list)
    dayPane.current = chapterKey(list[0].chapter)
    queue.goTo(list[0])
    player.startWhenOpen({ key: list[0].key })
    setAudioRun(n => n + 1)
  }
  const addToMemory = (spans: VerseSpan[]) => index && notify(memory.add(spans, index))
  const goToPassage = (p: RefGroup) => {
    if (prefs.view === 'chapter') openAt(p)
    else reading.scrollTo({ bookId: p.bookId, chapter: p.startChapter, verse: p.startVerse })
  }

  /** Opens a Study section wherever it is: unfolded and in view, or its own window in front. */
  const reveal = (panel: PopoutPanel) => {
    if (popouts.out[panel]) {
      popouts.show(panel)
      return
    }
    fold('study', false)
    fold(panel, false)
    setAsked({ panel })
  }
  /** All the verses that can be clicked: what is open, and in the teacher view what the class sees. */
  const versesAtHand = () => [reading.group, ...selection.groups, ...(harmony.shown?.groups ?? []), ...presenting.shown.groups].flatMap(g => g?.verses ?? [])
  /** The dictionary keys for a word in the text. */
  const keysOf = (p: VersePoint) => {
    const verse = versesAtHand().find(v => v.bookId === p.bookId && v.chapter === p.chapter && v.verse === p.verse)
    return verse ? keysAt(verse.text, p.offset, strongsAt(verse.strongs ?? [], p.offset)?.id ?? null) : []
  }

  /** Follows a verse in the Notes section, opening the section wherever it is. */
  const showNotes = (verse: VerseRef) => {
    setCrossRefVerse(verse)
    setNotesView('verse')
    reveal('notes')
  }
  const addNote = (verse: VerseRef, passages = selection.passages) => {
    showNotes(verse)
    notes.start(passageFor(passages, verse))
  }
  // References in a note or an article open as cross-references do; the section stays as it is.
  const openPassages = (refs: Passage[]) => {
    if (prefs.clicks.crossRef === 'show') {
      const text = toReferenceText(refs)
      resetListSel()
      setInput(text)
      void show(text, false, false)
      return
    }
    addPassages(refs)
  }
  /** Adds passages to the selection in one step, and opens the first. */
  const addPassages = (refs: Passage[]) => {
    if (refs.length === 0) return
    setWords([])
    picked(selection.add(...refs))
    openAt(refs[0])
  }

  // Verses were picked by clicking: show them as a reference in the verse box.
  const picked = (text: string) => {
    byHand()
    toText()
    resetListSel()
    setSearchSel(EMPTY_SELECTION)
    setInput(text)
    setErrors([])
  }

  // The line Browse last put in Recent; `own` when it was not there already, so a longer selection may replace it.
  const browseLine = useRef<{ text: string; own: boolean } | null>(null)
  const recentQueue = useRef(Promise.resolve())
  /** Puts a selection made in Browse in Recent. One that builds on the last (`before`) takes its line's place. */
  const recordBrowse = (text: string, before: string | null) => {
    // One at a time, so quick clicks see each other's lines.
    recentQueue.current = recentQueue.current
      .then(async () => {
        const last = browseLine.current
        browseLine.current = null
        if (!text) return
        const replaces = last !== null && last.own && last.text === before
        if (replaces) await api().removeRecent([last.text])
        browseLine.current = { text, own: !(await api().listRecent()).includes(text) }
        await api().addRecent(text)
        setRecent(await api().listRecent())
      })
      .catch(() => {})
  }

  const pickInBrowse = (verse: VerseRef, mods: ClickMods) => {
    setCrossRefVerse(verse)
    const adds = prefs.clicks.browse === 'add'
    const before = adds || mods.ctrl || mods.shift ? selection.text() : null
    const text = selection.pick(verse, mods, adds)
    picked(text)
    recordBrowse(text, before)
    if (prefs.view === 'chapter') reading.scrollTo(verse)
    // Selected verses view: the verse is not in the pane until the new selection has loaded.
    else void selection.whenLoaded().then(ok => ok && reading.scrollTo(verse))
  }

  const focusVerseBox = () => verseInputRef.current?.focus()

  const clear = () => {
    picked('')
    // While presenting the keys stay with the window (N, P, B...), so the verse box does not take the focus;
    // Esc a second time goes into it.
    if (!presenting.presenting) focusVerseBox()
    setWords([])
    selection.clear()
  }

  // Saves the selected verses (not the verse box text) as a Recent entry.
  const addShownToRecent = async () => {
    if (selection.passages.length === 0) return
    await api().addRecent(toReferenceText(selection.passages))
    setRecent(await api().listRecent())
  }

  const updateStyles = (next: Styles) => {
    setStyles(next)
    void api().setStyles(next)
  }

  const reloadWords = async () => {
    reading.reload()
    selection.reload()
    harmony.reload()
    await presenting.refresh()
  }
  const changeHighlight = async (change: () => Promise<void>) => {
    if (words.length === 0) return
    await change()
    window.getSelection()?.removeAllRanges()
    setWords([])
    await reloadWords()
  }
  // The words stay selected, so they can be bold and underlined and then get a color.
  const markWords = async (kind: WordMarkKind) => {
    if (words.length === 0) return
    await api().toggleWordMark(words, kind)
    await reloadWords()
  }
  const highlight = (color: string) => changeHighlight(() => api().addHighlights(words, color))
  const removeHighlight = () => changeHighlight(() => api().removeHighlights(words))

  const updateSearchPrefs = (patch: Partial<SearchPrefs>) => {
    const next = { ...searchPrefs, ...patch }
    setSearchPrefs(next)
    void api().setSearchPrefs(next)
  }

  const openSearch = (text?: string) => {
    if (text !== undefined) setSearchText(text)
    if (popoutsRef.current.out.search) popoutsRef.current.show('search')
    else {
      fold('find', false)
      fold('search', false)
    }
    requestAnimationFrame(() => {
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    })
  }

  // The main box: `?words` or `/pattern/` opens Search; anything else is references.
  const submitInput = () => {
    const prefix = parseSearchPrefix(input)
    if (!prefix) {
      void show(input)
      return
    }
    updateSearchPrefs({ mode: prefix.mode })
    openSearch(prefix.text)
  }

  const showHits = (indices: number[]) => {
    const text = indices
      .map(i => search.hits[i])
      .filter(h => h !== undefined)
      .map(hitReference)
      .join(', ')
    if (!text) return
    resetListSel()
    setInput(text)
    setErrors([])
    if (prefs.clicks.search === 'add') {
      addHits(text)
      return
    }
    void show(text, false)
  }

  // Search results that add: each highlighted result joins the selection; nothing is removed.
  const addHits = (text: string) => {
    if (!index) return
    const groups = parseReferences(text, index).groups
    if (groups.length === 0) return
    setWords([])
    let boxText = ''
    for (const g of groups) boxText = selection.add(g)
    setCrossRefVerse({ bookId: groups[0].bookId, chapter: groups[0].startChapter, verse: groups[0].startVerse })
    byHand()
    toText()
    setInput(boxText)
    openAt(groups[0])
  }

  const clickSearch = (index: number, mods: ClickMods) => {
    const next = clickSelection(searchSel, index, mods)
    setSearchSel(next)
    showHits(next.selected)
  }

  const submitSearch = () => showHits(searchSel.selected.length > 0 ? searchSel.selected : [0])

  const notify = (message: string) => {
    if (saveNoticeTimer.current) clearTimeout(saveNoticeTimer.current)
    setSaveNotice(message)
    saveNoticeTimer.current = setTimeout(() => setSaveNotice(null), 4000)
  }

  // Right-click on a verse of the chapter in the audio bar: play from it, or correct where it starts.
  const verseAudioMenu = (v: VerseRef): VerseAudioActions | null => {
    const info = verseAudioItems({ verse: v, chapter: audioChapter, audio: player.audio, status: player.status })
    const starts = player.audio?.verseStarts
    if (!info || !starts) {
      // A verse of another selected passage: its recording opens when it is played.
      const to = pieces && player.status !== 'unset' ? queue.pieceFor(v) : null
      if (!to || to === piece) return null
      const none = () => {}
      return {
        verse: v.verse, fixed: false, canMark: false, playOnly: true,
        onPlay: () => playVerse([], v), onMark: none, onEarlier: none, onLater: none, onAutomatic: none,
      }
    }
    const failed = () => notify('Could not save the verse start.')
    const save = async (t: number, then?: (now: number[] | null) => void) => {
      const at = roundTime(t)
      const why = checkVerseFix(starts, info.verse, at)
      if (why) return notify(why)
      try {
        const now = await player.fixVerse(info.verse, at)
        then?.(now)
      } catch {
        failed()
      }
    }
    // Plays from the new start at once, so the user hears whether it is right (unless another chapter was opened meanwhile).
    const nudge = (by: number, way: string) =>
      save(starts[info.verse - 1] + by, now => {
        notify(`Verse ${info.verse} now starts ½ second ${way}.`)
        if (now) playVerse(now, v)
      })
    return {
      ...info,
      onPlay: () => playVerse(starts, v),
      onMark: () => void save(player.position - REACTION),
      onEarlier: () => void nudge(-NUDGE, 'earlier'),
      onLater: () => void nudge(NUDGE, 'later'),
      onAutomatic: () => player.fixVerse(info.verse, null).catch(failed),
    }
  }

  const save = async (suggestedName: string, content: string) => {
    const result = await api().saveTextFile(suggestedName, content)
    if (result.kind === 'canceled') return
    notify(result.kind === 'saved' ? `Saved: ${result.fileName}` : `Could not save: ${result.message}`)
  }

  const copyVerses = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => notify('Copied'),
      () => notify('Could not copy.'),
    )

  // Ctrl+C with no words dragged over copies the selected verses, or in the teacher view the verses the class sees.
  const onCopyKey = useRef<(e: ClipboardEvent) => void>(() => {})
  onCopyKey.current = e => {
    const groups = teaching ? presenting.shown.groups : selection.groups
    if (e.defaultPrevented || !e.clipboardData || dialogOpen || helpOpen || (!teaching && (mapFront || harmonyFront || onSlide)) || groups.length === 0) return
    if (isTextEntry(document.activeElement) || (window.getSelection()?.toString() ?? '') !== '') return
    e.preventDefault()
    e.clipboardData.setData('text/plain', toVerseText(groups))
    notify('Copied')
  }
  useEffect(() => {
    const onCopy = (e: ClipboardEvent) => onCopyKey.current(e)
    document.addEventListener('copy', onCopy)
    return () => document.removeEventListener('copy', onCopy)
  }, [])

  const saveList = () => void save('Verse list.txt', toVerseList(selection.groups))
  const saveText = () => void save('Verse text.txt', toVerseText(selection.groups))

  const print = async () => {
    if (!styles) return
    const html = buildPrintHtml(selection.groups, { heading: styles.heading.font, verse: styles.verse.font })
    const result = await api().printHtml(html)
    if (result.kind === 'error') notify(`Could not print: ${result.message}`)
  }

  const entryView = async (id: string, context: string | null): Promise<StrongsView> => {
    const entry = await api().getStrongsEntry(id)
    return entry ? { kind: 'entry', entry, context } : { kind: 'missing', id }
  }

  // A click on a word in the reading pane, or in the teacher view, which shows the entry itself.
  const lookupWord = async (p: VersePoint) => {
    dictionary.lookUp(keysOf(p))
    const target = lookupTarget(versesAtHand(), p)
    if (!target) return
    if (!teaching) {
      fold('study', false)
      fold('strongs', false)
    }
    if (!strongsAvailable) {
      setStrongs(showLookup({ kind: 'unavailable' }))
      return
    }
    if (target.kind === 'untagged') {
      setStrongsMark(null)
      setStrongs(showLookup({ kind: 'untagged', word: target.word }))
      return
    }
    const where = `${bookById(p.bookId).name} ${p.chapter}:${p.verse}`
    setStrongs(showLookup(await entryView(target.span.id, `"${target.word}" in ${where}`)))
    setStrongsMark({ bookId: p.bookId, chapter: p.chapter, verse: p.verse, start: target.span.start, end: target.span.end })
  }

  const toggleStrongsOnDisplay = (on: boolean) => {
    setStrongsOnDisplay(on)
    void api().setStrongsOnDisplay(on)
  }

  const followStrongsLink = async (id: string) => {
    const next = await entryView(id, null)
    setStrongs(s => followLink(s, next))
  }

  const clearRecent = async () => {
    await api().clearRecent()
    setRecent(await api().listRecent())
    resetListSel()
  }

  const replaceRecent = (items: string[]) => {
    // After any line Browse is still adding, which then no longer counts as its own to replace.
    const done = recentQueue.current.then(async () => {
      browseLine.current = null
      await api().replaceRecent(items)
      setRecent(await api().listRecent())
      resetListSel()
    })
    recentQueue.current = done.catch(() => {})
    return done
  }

  const clickList = (index: number, mods: ClickMods) => {
    const next = clickSelection(recentSel, index, mods)
    setRecentSel(next)
    if (next.selected.length === 0) return
    const text = joinSelected(recent, next.selected)
    setInput(text)
    setErrors([])
    void show(text, false)
  }

  const contextList = (index: number) => setRecentSel(contextSelection(recentSel, index))

  const deleteFromList = async () => {
    const sel = recentSel.selected
    if (sel.length === 0) return
    await api().removeRecent(sel.map(i => recent[i]))
    setRecent(await api().listRecent())
    setRecentSel(EMPTY_SELECTION)
  }

  const lessonFiles = useLessonFiles(api(), lesson, l => withCatalogTitles(l, maps ?? []))
  const lessonSteps = lesson.kept?.lesson.steps ?? []
  const lessonLabels = useMemo(() => lessonSteps.map(s => stepLabel(s, index, maps ?? [])), [lessonSteps, index, maps])
  const lessonProblems = useMemo(
    () => lessonSteps.map(s => (index && (s.kind !== 'map' || maps) ? stepProblem(s, index, maps ?? []) : null)),
    [lessonSteps, index, maps],
  )

  // Counts the steps gone to, so a passage still loading does not reach the display after a later step.
  const stepGone = useRef(0)
  // A lesson step opens, and while presenting goes to the display at once, even with Follow off.
  const goToStep = (i: number) => {
    const step = lesson.kept?.lesson.steps[i]
    const n = ++stepGone.current
    if (!step || lessonProblems[i]) return
    if (step.kind === 'slide') {
      setSlideFront(true)
      presenting.showNow({ ...NOTHING_SHOWN, slide: toDisplaySlide(step, lesson.outNow()) })
      return
    }
    if (step.kind === 'map') {
      const entry = findMap(step.name, maps ?? [])
      if (!entry) return
      const view = step.view ?? WHOLE_VIEW
      mapTab.open(entry.id, view)
      presenting.showNow({ ...NOTHING_SHOWN, map: toDisplayMap(entry, view) })
      return
    }
    if (!index) return
    const refs = parseReferences(step.text, index).groups
    if (refs.length === 0) return
    resetListSel()
    setInput(step.text)
    setErrors([])
    void show(step.text, false, true, () => n !== stepGone.current)
    if (presenting.presenting) {
      void api()
        .loadGroups(refs)
        .then(groups => n === stepGone.current && presenting.showNow({ passages: refs, groups, strongs: null, map: null }))
        .catch(() => {})
    }
  }

  // N / P, and Page Down / Page Up when they step: a step with a problem still becomes current, so the strip shows it.
  const stepLesson = (dir: 1 | -1) => {
    const target = lesson.step(dir)
    if (target !== null) goToStep(target)
  }

  // Each ticked account is a step of its own. Steps go in after the current one, so then the last goes in first.
  const addAccounts = () => {
    const steps = (harmony.entry?.accounts ?? []).filter(a => !harmony.hidden.has(a.bookId)).map(a => toReferenceText(accountPassages(a)))
    if (lesson.current !== null) steps.reverse()
    for (const text of steps) lesson.add({ kind: 'passage', text, note: '' })
  }
  const addToLesson = () => {
    if (onSlide) return
    if (mapFront && mapTab.entry) lesson.add({ kind: 'map', name: mapTab.entry.title, view: mapTab.view, note: '' })
    else if (harmonyFront) addAccounts()
    else if (selection.passages.length > 0) lesson.add({ kind: 'passage', text: toReferenceText(selection.passages), note: '' })
  }
  const canAddToLesson = !onSlide && ((mapFront && mapTab.entry !== null) || harmonyFront || selection.passages.length > 0)

  /** The slide being made or changed: its place in the lesson, or null for a new one. */
  const [slideEdit, setSlideEdit] = useState<{ at: number | null; slide: SlideStep } | null>(null)
  const editSlide = (at: number) => {
    const step = lesson.kept?.lesson.steps[at]
    if (step?.kind === 'slide') setSlideEdit({ at, slide: step })
  }
  const slideFiles = useSlidesFromFile({
    addPicture: bytes => api().addPicture(bytes),
    openPresentation: (bytes, name) => api().openPresentation(bytes, name),
    room: () => IMPORT_LIMIT - (latestLesson.current.kept?.lesson.steps.length ?? 0),
    addAll: steps => latestLesson.current.addAll(steps),
  })
  const latestLesson = useRef(lesson)
  latestLesson.current = lesson

  const lessonStepNow = lesson.current !== null ? lessonSteps[lesson.current] : undefined
  const lessonStrip =
    lesson.current !== null && lessonStepNow ? (
      <LessonNoteStrip
        number={lesson.current + 1}
        count={lessonSteps.length}
        note={lessonStepNow.note}
        problem={lessonProblems[lesson.current]}
      />
    ) : undefined
  const lessonKeys = prefs.lessonKeys && presenting.presenting && lessonSteps.length > 0

  const scrollPane = (cmd: ScrollCommand) => {
    const el = harmonyFront ? harmonyRef.current : paneRef.current
    if (!el) return
    const top = scrollTarget(cmd, {
      top: el.scrollTop,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      lineHeight: prefs.text.size * READING_LINE_HEIGHT,
    })
    el.scrollTo({ top, behavior: 'smooth' })
  }

  const stepText = (dir: 1 | -1) => updatePrefs(({ text }) => ({ text: { ...text, size: stepReadingSize(text.size, dir) } }))

  const chooseMonitor = (id: number | null) => void api().setDisplayMonitor(id)
  const otherTheme = prefs.theme === 'dark' ? 'light' : 'dark'
  const dialogOpen = exportOpen || slideEdit !== null || (lessonExportOpen && !!lesson.kept) || (handoutOpen && !!lesson.kept) || !!printPlan || !!practicing || cardsOpen || styleOpen || audioOpen || settingsOpen || missingOpen
  // The teacher view covers the study window. Whatever opens a window, or ends presenting, closes it.
  const [teacherOpen, setTeacherOpen] = useState(false)
  const canTeach = presenting.presenting && styles !== null && !dialogOpen && !helpOpen
  const teaching = teacherOpen && canTeach
  useEffect(() => {
    if (!canTeach) setTeacherOpen(false)
  }, [canTeach])
  /** What to do once the study window can be used again. */
  const afterTeacher = useRef<(() => void) | null>(null)
  const openTeacher = () => {
    // Finishes a note or a name that is being written.
    ;(document.activeElement as HTMLElement | null)?.blur()
    dropWords()
    setTeacherOpen(true)
  }
  const closeTeacher = (then?: () => void) => {
    afterTeacher.current = then ?? null
    setTeacherOpen(false)
  }
  useEffect(() => {
    if (teaching) return
    afterTeacher.current?.()
    afterTeacher.current = null
  }, [teaching])
  const scrollDisplay = (cmd: ScrollCommand) => api().scroll(cmd)
  const scaleDisplay = (dir: 1 | -1) => styles && updateStyles({ ...styles, scale: stepScale(styles.scale, dir) })
  const sizeNote = (teacherNoteSize: number) => updatePrefs({ teacherNoteSize })
  // Esc first drops dragged words (and their toolbar); only the next Esc clears.
  const dropWords = () => {
    window.getSelection()?.removeAllRanges()
    setWords([])
  }
  // In the teacher view the audio may be in another chapter than the class sees.
  const classChapters = teaching && player.status !== 'unset' ? chaptersOf(presenting.shown.groups.flatMap(g => g.verses)) : []
  const timedChapters = useTimedChapters(classChapters, libraryKey)
  const classAudioMenu = (v: VerseRef): VerseAudioActions | null => {
    if (pieces ? queue.pieceFor(v) : audioChapter && sameChapter(audioChapter, v)) return verseAudioMenu(v)
    if (!timedChapters.has(chapterKey(v))) return null
    const none = () => {}
    return { verse: v.verse, fixed: false, canMark: false, playOnly: true, onPlay: () => openAndPlay(v), onMark: none, onEarlier: none, onLater: none, onAutomatic: none }
  }
  const audioBar = (onVerse?: () => void) =>
    audioState && (
      <AudioBar
        chapter={audioChapter}
        player={{ ...player, toggle: togglePlay }}
        passage={
          piece && dayPieces
            ? { label: piece.label, nth: dayPieces.indexOf(piece) + 1, count: dayPieces.length }
            : piece && pieces
              ? { label: piece.label, nth: piece.passage + 1, count: selection.passages.length }
              : null
        }
        verse={readVerse}
        onVerse={onVerse}
        marking={prefs.markReading}
        onMarking={on => updatePrefs({ markReading: on })}
        volume={sound.volume}
        muted={sound.muted}
        onVolume={sound.setVolume}
        onMute={sound.toggleMute}
        speed={audioPrefs.speed}
        onSpeed={stepSpeed}
        onSettings={openAudioSettings}
      />
    )
  /** What is done in the Study column goes back to the study window for it. */
  const classTools: VerseTools = {
    words,
    onWords: setWords,
    onHighlight: c => void highlight(c),
    onMark: kind => void markWords(kind),
    onRemoveHighlight: () => void removeHighlight(),
    strongsEnabled: strongsAvailable,
    onLookup: p => void lookupWord(p),
    verseAudioMenu: classAudioMenu,
    onCopyVerses: text => copyVerses(text),
    onAddMemory: v => addToMemory([passageFor(presenting.shown.passages, v)]),
    onAddNote: v => {
      const { passages } = presenting.shown
      closeTeacher(() => addNote(v, passages))
    },
    dictionaryWord: p => dictionary.find(keysOf(p)),
    onDictionary: p => {
      dictionary.lookUp(keysOf(p))
      closeTeacher(() => reveal('dictionary'))
    },
    harmonyAction: v => {
      const event = entryForVerse(v)
      return event && (() => closeTeacher(() => harmony.open(event.id)))
    },
  }
  const typeVerse = () => {
    focusVerseBox()
    verseInputRef.current?.select()
  }
  /** Into the verse box after what is there, so more can be added. */
  const addVerses = () => {
    focusVerseBox()
    const box = verseInputRef.current
    box?.setSelectionRange(box.value.length, box.value.length)
    if (box) box.scrollLeft = box.scrollWidth
  }
  const teacherKeys = { typeVerse, addVerses, teaching, canTeach, openTeacher, closeTeacher, stepNote: (dir: 1 | -1) => sizeNote(stepNoteSize(prefs.teacherNoteSize, dir)) }
  const latest = useRef({
    presenting,
    clear,
    focusVerseBox,
    helpOpen,
    dialogOpen,
    openSearch,
    scrollPane,
    stepText,
    words,
    dropWords,
    markWords,
    textFront: !mapFront && !harmonyFront && !onSlide,
    toText,
    toggleAudio: togglePlay,
    lessonKeys,
    stepLesson,
    ...teacherKeys,
  })
  latest.current = {
    presenting,
    clear,
    focusVerseBox,
    helpOpen,
    dialogOpen,
    openSearch,
    scrollPane,
    stepText,
    words,
    dropWords,
    markWords,
    textFront: !mapFront && !harmonyFront && !onSlide,
    toText,
    toggleAudio: togglePlay,
    lessonKeys,
    stepLesson,
    ...teacherKeys,
  }

  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {})
  /** The key pressed before this one, so that Esc twice can be told from Esc once. */
  const lastKey = useRef('')
  /** Esc closed the teacher view and is still held down: it must not go on to clear the verses. */
  const escHeld = useRef(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) escHeld.current = false
      else if (escHeld.current) return
      const escAgain = e.key === 'Escape' && !e.shiftKey && lastKey.current === 'Escape'
      // Shift+Esc clears nothing, so an Esc after it is the first.
      lastKey.current = e.shiftKey && e.key === 'Escape' ? '' : e.key
      // The book menu handles its own keys (e.g. Esc closes it) and marks them handled.
      if (e.defaultPrevented) return
      // A key pressed in a section's own window: its focused element decides whether the user is typing.
      // (The event's view is not always set, so it is found from the element the key went to.)
      const el = (e.target as Node | null)?.ownerDocument?.activeElement ?? document.activeElement
      const inputFocused = !!el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)
      const cur = latest.current
      const typing = isTextEntry(el)
      const action = keyToAction({ key: e.key, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, inputFocused, typing, lessonKeys: cur.lessonKeys })
      // These windows handle Esc themselves; no other shortcut may act from behind them.
      if (cur.dialogOpen) return
      if (cur.helpOpen) {
        if (action && (action.type === 'clear' || action.type === 'help')) {
          e.preventDefault()
          setHelpOpen(false)
        }
        return
      }
      if (!action) return
      if (cur.teaching) {
        e.preventDefault()
        if (action.type === 'clear' && cur.words.length > 0) {
          cur.dropWords()
          lastKey.current = ''
        } else if (action.type === 'clear') {
          // It closes the teacher view and does nothing else, nor does it count as the first of two.
          cur.closeTeacher()
          lastKey.current = ''
          escHeld.current = true
        } else if (action.type === 'verseBox') cur.closeTeacher(cur.typeVerse)
        else if (action.type === 'addVerses') cur.closeTeacher(cur.addVerses)
        else if (action.type === 'search') cur.closeTeacher(cur.openSearch)
        else if (action.type === 'help') setHelpOpen(true)
        else if (action.type === 'scroll') cur.presenting.shown.map === null && !cur.presenting.shown.slide && api().scroll(action.cmd)
        else if (action.type === 'scale') cur.stepNote(action.dir)
        else if (action.type === 'audio') cur.toggleAudio()
        else if (action.type === 'lessonStep') cur.stepLesson(action.dir)
        else if (action.type === 'toggleBlank') cur.presenting.toggleBlank()
        else if (action.type === 'mark') !e.repeat && void cur.markWords(action.kind)
        // Send does nothing: what would be sent is out of sight.
        return
      }
      if (action.type === 'verseBox' || (action.type === 'teacher' && !cur.canTeach)) return
      e.preventDefault()
      // A key from a section's own window that opens something in the study window brings the study
      // window forward first, so it does not open behind the pop-out. (Ctrl+F with Search popped out
      // brings that pop-out forward instead; the other shortcuts need no window in front.)
      const opensHere = action.type === 'help' || action.type === 'addVerses' || action.type === 'teacher' || (action.type === 'search' && !popoutsRef.current.out.search)
      const from = keyDocument(e.target)
      if (opensHere && from && from !== document) window.focus()
      if (action.type === 'scroll') cur.scrollPane(action.cmd)
      else if (action.type === 'scale') cur.stepText(action.dir)
      else if (action.type === 'clear') {
        // Esc first brings the text forward from the map or the harmony, then drops dragged words, then clears.
        if (!cur.textFront) cur.toText()
        else if (cur.words.length > 0) cur.dropWords()
        else cur.clear()
        // While presenting, Esc once keeps N, P and B working; Esc again goes into the verse box.
        if (escAgain && cur.presenting.presenting) cur.focusVerseBox()
      }
      else if (action.type === 'help') setHelpOpen(true)
      else if (action.type === 'addVerses') cur.addVerses()
      else if (action.type === 'teacher') cur.openTeacher()
      else if (action.type === 'search') cur.openSearch()
      else if (action.type === 'send') cur.presenting.send()
      else if (action.type === 'audio') cur.toggleAudio()
      else if (action.type === 'lessonStep') cur.stepLesson(action.dir)
      else if (action.type === 'mark') {
        if (!e.repeat) void cur.markWords(action.kind)
      }
      else cur.presenting.toggleBlank()
    }
    window.addEventListener('keydown', onKey)
    keyHandler.current = onKey
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Links follow the chapter of the verse the Commentary section shows, or else the chapter being read.
  const linkChapter = crossRefVerse ? { bookId: crossRefVerse.bookId, chapter: crossRefVerse.chapter } : reading.chapter

  // Each section's contents, drawn in its column or, when it is popped out, in its own window.
  const sectionBody: Record<PopoutPanel, ReactNode> = {
    browse: (
      <BrowsePanel
        index={index}
        open={reading.chapter}
        passages={selection.passages}
        focus={reading.target.verse}
        onOpen={readChapter}
        onVerse={pickInBrowse}
        onWholeChapter={c => {
          const text = selection.pickChapter(c)
          picked(text)
          recordBrowse(text, null)
        }}
      />
    ),
    search: (
      <SearchPanel
        inputRef={searchInputRef}
        text={searchText}
        mode={searchPrefs.mode}
        scope={searchPrefs.scope}
        state={search}
        selected={searchSel.selected}
        onText={setSearchText}
        onMode={mode => updateSearchPrefs({ mode })}
        onScope={scope => updateSearchPrefs({ scope })}
        onClick={clickSearch}
        onSubmit={submitSearch}
      />
    ),
    lists: (
      <>
        <ListTabs active={listTab} onChange={setListTab} />
        {listTab === 'lesson' ? (
          <LessonList
            kept={lesson.kept}
            labels={lessonLabels}
            problems={lessonProblems}
            current={lesson.current}
            selected={lesson.selection.selected}
            error={slideFiles.error ?? lessonFiles.error}
            asking={lessonFiles.asking}
            onClick={(i, mods) => {
              const target = lesson.click(i, mods)
              if (target !== null) goToStep(target)
            }}
            onContext={lesson.context}
            onDelete={lesson.removeSelected}
            onMove={lesson.move}
            onNote={lesson.setNote}
            onRename={lesson.rename}
            // Slides still coming in belong to the lesson being left.
            onNew={() => {
              slideFiles.cancel()
              void lessonFiles.newLesson()
            }}
            onOpen={() => {
              slideFiles.cancel()
              void lessonFiles.open()
            }}
            onSave={() => void lessonFiles.save()}
            onSaveAs={() => void lessonFiles.saveAs()}
            onExport={() => setLessonExportOpen(true)}
            onHandout={() => setHandoutOpen(true)}
            onAnswer={lessonFiles.answer}
            onNewSlide={() => setSlideEdit({ at: null, slide: emptySlide() })}
            onEditSlide={editSlide}
            onSlideFiles={files => void slideFiles.add(files)}
            slideProgress={slideFiles.progress}
            onCancelSlides={slideFiles.cancel}
          />
        ) : listTab === 'plan' ? (
          <PlanPanel control={plan} index={index} onOpen={openReading} onPlay={player.status === 'unset' ? undefined : playReading} onPrint={setPrintPlan} />
        ) : listTab === 'memory' ? (
          <MemoryPanel
            control={memory}
            onAdd={selection.passages.length > 0 ? () => addToMemory(selection.passages) : null}
            onOpen={s => openForUser({ bookId: s.bookId, chapter: s.startChapter, verse: s.startVerse })}
            onPractice={setPracticing}
            onPrint={() => setCardsOpen(true)}
          />
        ) : (
          <RecentList
            items={recent}
            selected={recentSelected}
            onClick={clickList}
            onContext={contextList}
            onDelete={() => void deleteFromList()}
            onClear={() => void clearRecent()}
            index={index}
            files={api()}
            onReplace={replaceRecent}
          />
        )}
      </>
    ),
    display:
      presenting.presenting && styles ? (
        <PreviewPanel
          groups={presenting.shown.groups}
          strongs={presenting.shown.strongs}
          map={presenting.shown.map}
          slide={presenting.shown.slide}
          reading={presenting.reading}
          hidden={presenting.shown.hidden}
          columns={presenting.shown.columns}
          others={presenting.shown.others}
          styles={styles}
          blank={presenting.blank}
          info={info}
          scrollTop={scrollTop}
          onScroll={cmd => api().scroll(cmd)}
        />
      ) : null,
    maps:
      maps && maps.length > 0 ? (
        <MapsPanel
          maps={maps}
          chapter={prefs.view === 'chapter' ? reading.chapter : null}
          presenting={presenting.presenting}
          onOpen={mapTab.open}
          onShow={showMapNow}
        />
      ) : null,
    harmony: (
      <HarmonyPanel
        chapter={prefs.view === 'chapter' ? reading.chapter : null}
        index={index}
        open={harmony.entry?.id ?? null}
        presenting={presenting.presenting}
        onOpen={harmony.open}
        onShow={showEventNow}
      />
    ),
    strongs: (
      <StrongsPanel
        state={strongs}
        onLink={id => void followStrongsLink(id)}
        onBack={() => setStrongs(goBack)}
        onDisplay={strongsOnDisplay}
        onToggleDisplay={toggleStrongsOnDisplay}
        showAdd={prefs.clicks.crossRef === 'show'}
        onOpen={clickCrossRef}
        onAdd={addCrossRef}
      />
    ),
    crossrefs: (
      <CrossRefsPanel
        key={crossRefVerse ? `${crossRefVerse.bookId}.${crossRefVerse.chapter}.${crossRefVerse.verse}` : 'none'}
        verse={crossRefVerse}
        view={crossRefs}
        showAdd={prefs.clicks.crossRef === 'show'}
        onOpen={clickCrossRef}
        onAdd={addCrossRef}
      />
    ),
    notes: (
      <NotesPanel
        verse={crossRefVerse}
        view={notesView}
        onView={setNotesView}
        notes={notes}
        index={index}
        onAdd={() => crossRefVerse && addNote(crossRefVerse)}
        onOpen={openPassages}
      />
    ),
    commentary: (
      <CommentaryPanel
        verse={crossRefVerse}
        work={prefs.commentary}
        onWork={work => updatePrefs({ commentary: work })}
        view={commentary}
      >
        <LinkButtons links={links} chapter={linkChapter} onOpen={id => api().openLink(id, linkChapter)} />
      </CommentaryPanel>
    ),
    dictionary: (
      <DictionaryPanel dictionary={dictionary} onOpen={refs => index && openPassages(parseReferences(refs, index).groups)} />
    ),
    topics: (
      <TopicsPanel
        topics={topics}
        verse={crossRefVerse}
        verseTopics={verseTopics}
        listOpen={prefs.verseTopics}
        onListOpen={verseTopics => updatePrefs({ verseTopics })}
        index={index}
        showAdd={prefs.clicks.crossRef === 'show'}
        onOpen={refs => index && openPassages(parseReferences(refs, index).groups)}
        onAdd={refs => index && addPassages(refs.flatMap(r => parseReferences(r, index).groups))}
      />
    ),
  }
  const popout = (p: PopoutPanel): SectionPopout => ({
    out: popouts.out[p],
    failed: popouts.failed === p,
    onPopOut: () => popouts.popOut(p),
    onShow: () => popouts.show(p),
    // Back in its column, open: the column too.
    onBringBack: () => {
      popouts.bringBack(p)
      fold(inFind(p) ? 'find' : 'study', false)
      fold(p, false)
    },
  })

  const sizeOf = (p: PopoutPanel): SectionSize | undefined =>
    isSizedSection(p)
      ? {
          value: prefs.sectionSizes[p] ?? USUAL_SIZE,
          onStep: dir =>
            updatePrefs(({ sectionSizes }) => ({ sectionSizes: { ...sectionSizes, [p]: stepSectionSize(sectionSizes[p] ?? USUAL_SIZE, dir) } })),
          onUsual: () => updatePrefs(({ sectionSizes }) => ({ sectionSizes: { ...sectionSizes, [p]: USUAL_SIZE } })),
        }
      : undefined

  // Roll up all folds a column's sections, apart from those in their own windows. Open again opens the ones it folded.
  const wereOpen = useRef<Record<'find' | 'study', PopoutPanel[]>>({ find: [], study: [] })
  const rollOf = (column: 'find' | 'study') => {
    const sections = (column === 'find' ? prefs.findOrder : prefs.studyOrder).filter((p: PopoutPanel) => sectionBody[p] && !popouts.out[p])
    if (sections.length === 0) return undefined
    const open = sections.filter(p => !folded[p])
    return {
      rolled: open.length === 0,
      onRoll: () => {
        if (open.length > 0) {
          wereOpen.current[column] = open
          open.forEach(p => fold(p, true))
          return
        }
        const again = sections.filter(p => wereOpen.current[column].includes(p))
        ;(again.length > 0 ? again : sections).forEach(p => fold(p, false))
      },
    }
  }

  const popoutHost: PopoutHost = {
    style: { ...themeVars(prefs.theme), colorScheme: prefs.theme },
    onKey: e => keyHandler.current(e),
    onPopoutClosed: (p, cb) => api().onPopoutClosed(q => q === p && cb()),
  }

  return (
    <WorkButtonsContext.Provider value={prefs.workButtons}>
    <PopoutHostContext.Provider value={popoutHost}>
      <div className="control" inert={teaching} style={{ ...themeVars(prefs.theme), colorScheme: prefs.theme }}>
        <div className="toolbar">
          <div className="toolbar__verses">
            <ReferenceInput
              value={input}
              onChange={v => {
                setInput(v)
                setErrors([])
              }}
              onSubmit={submitInput}
              errors={errors}
              index={index}
              inputRef={verseInputRef}
            />
          </div>
          <button type="button" className="btn btn--primary" onClick={submitInput}>
            Show
          </button>
          <button type="button" className="btn" onClick={clear}>
            Clear
          </button>
          <button type="button" className="btn" disabled={!styles} onClick={() => setStyleOpen(true)}>
            Text style
          </button>
          <button
            type="button"
            className="btn"
            title={`Use the ${otherTheme} look for this window`}
            onClick={() => updatePrefs({ theme: otherTheme })}
          >
            {otherTheme === 'dark' ? 'Dark' : 'Light'}
          </button>
          <button type="button" className="btn" disabled={!index} onClick={() => setExportOpen(true)}>
            Export…
          </button>
          <button type="button" className="btn" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
          <button type="button" className="btn" title="Help (F1)" onClick={() => setHelpOpen(true)}>
            ? Help
          </button>
          {info.monitors.length > 1 && (
            <MonitorList
              className="toolbar__monitor"
              monitors={info.monitors}
              chosenId={info.chosenMonitorId}
              onChange={chooseMonitor}
              blurOnChange
            />
          )}
          {!presenting.presenting && (
            <button
              type="button"
              className="btn btn--primary"
              title="Show the selected verses, or the open map, on the display"
              onClick={presenting.start}
            >
              Present ▶
            </button>
          )}
        </div>
        {presenting.presenting && (
          <PresentBar
            presenting={presenting}
            empty={styles?.empty ?? 'logo'}
            followAudio={prefs.followAudio}
            onFollowAudio={audioState && player.status !== 'unset' ? on => updatePrefs({ followAudio: on }) : undefined}
            onScroll={scrollDisplay}
            onScale={scaleDisplay}
            onTeacher={canTeach ? openTeacher : undefined}
          />
        )}
        {presenting.presenting && !info.secondMonitor && info.chosenMonitorId === null && (
          <div className="banner">No second monitor detected — the display is showing in a window on this screen.</div>
        )}

        <div
          ref={columnsRef}
          className={`columns${folded.find ? ' columns--find-folded' : ''}${folded.study ? ' columns--study-folded' : ''}`}
          style={{ gridTemplateColumns: columnTemplate(shown) }}
        >
          <SidePanel
            side="left"
            label="Find"
            className="panel--side"
            collapsed={folded.find}
            onToggle={() => fold('find', !folded.find)}
            roll={rollOf('find')}
          >
            <ColumnSections<FindSection>
              usual={FIND_SECTIONS}
              order={prefs.findOrder}
              onOrder={(findOrder, panel) => {
                updatePrefs({ findOrder })
                setAsked({ panel })
              }}
              body={sectionBody}
              className={SECTION_CLASS}
              folded={folded}
              onFold={fold}
              popout={popout}
              size={sizeOf}
            />
          </SidePanel>

          {folded.find ? (
            <div className="col-edge col-edge--off" />
          ) : (
            <ColumnHandle
              column="find"
              label="Find"
              width={shown.find}
              min={MIN_SIDE}
              max={sideMax(shown.study)}
              onDrag={w => setDraggedWidths({ ...widths, find: w })}
              onSet={w => setColumn('find', w)}
              onDragEnd={() => setDraggedWidths(null)}
            />
          )}

          <ReadingPane
            translations={translations.open}
            compare={
              translations.infos.length > 0 && (
                <CompareMenu
                  infos={translations.infos}
                  prefs={prefs.compare}
                  onPrefs={compare => updatePrefs({ compare })}
                  onMissing={() => setMissingOpen(true)}
                />
              )
            }
            verseAudioMenu={verseAudioMenu}
            playing={readKey}
            chapter={reading.chapter}
            group={reading.group}
            view={prefs.view}
            passages={selection.passages}
            selected={selection.groups}
            text={prefs.text}
            onTextStep={stepText}
            theme={prefs.theme}
            target={reading.target}
            error={reading.error ?? selection.error}
            notice={saveNotice}
            scrollerRef={paneRef}
            onView={view => {
              byHand()
              if (view !== 'chapter') setDayPieces(null)
              updatePrefs({ view })
            }}
            onChapter={readChapter}
            onPassage={goToPassage}
            onRemove={i => {
              byHand()
              selection.remove(i)
            }}
            onVerseNumber={(verse, mods) => {
              setCrossRefVerse(verse)
              picked(selection.pick(verse, mods))
            }}
            notes={noteMarks}
            onNote={showNotes}
            onAddNote={addNote}
            onAddMemory={v => addToMemory([passageFor(selection.passages, v)])}
            dictionaryWord={p => dictionary.find(keysOf(p))}
            onDictionary={p => {
              dictionary.lookUp(keysOf(p))
              reveal('dictionary')
            }}
            // The teacher view's are words of its own.
            words={teaching ? NO_WORDS : words}
            onWords={setWords}
            onHighlight={c => void highlight(c)}
            onMark={kind => void markWords(kind)}
            onRemoveHighlight={() => void removeHighlight()}
            strongsEnabled={strongsAvailable}
            strongsMark={strongsMark}
            onLookup={p => void lookupWord(p)}
            onCopyVerses={copyVerses}
            onSaveList={saveList}
            onSaveText={saveText}
            onPrint={() => void print()}
            onAddRecent={() => void addShownToRecent()}
            canAddToLesson={canAddToLesson}
            onAddToLesson={addToLesson}
            lessonStrip={lessonStrip}
            onClear={clear}
            mapTitle={mapTab.entry?.title ?? null}
            front={onSlide ? 'slide' : mapTab.front}
            onFront={front => (front === 'slide' ? setSlideFront(true) : toFront(front))}
            slide={
              slideNow && styles && lesson.current !== null
                ? {
                    title: slideLabel(slideNow),
                    view: <SlideTab slide={slideNow} styles={styles} info={info} onEdit={() => editSlide(lesson.current!)} />,
                  }
                : null
            }
            onCloseMap={mapTab.close}
            map={
              mapTab.entry && <MapViewer key={mapTab.entry.id} map={mapTab.entry} view={mapTab.view} onView={mapTab.setView} />
            }
            harmony={
              harmony.entry && {
                title: harmony.entry.title,
                onClose: harmony.close,
                view: (
                  <HarmonyView
                    tab={harmony}
                    text={prefs.text}
                    theme={prefs.theme}
                    scrollerRef={harmonyRef}
                    strongsEnabled={strongsAvailable}
                    strongsMark={strongsMark}
                    onLookup={p => void lookupWord(p)}
                    onAccount={a => openForUser({ bookId: a.bookId, chapter: a.spans[0][0], verse: a.spans[0][1] })}
                  />
                ),
              }
            }
            harmonyAction={v => {
              const event = entryForVerse(v)
              return event && (() => harmony.open(event.id))
            }}
            audio={audioBar(readShown ? goToRead : undefined)}
          />

          {folded.study ? (
            <div className="col-edge col-edge--off" />
          ) : (
            <ColumnHandle
              column="study"
              label="Study"
              width={shown.study}
              min={MIN_SIDE}
              max={sideMax(shown.find)}
              onDrag={w => setDraggedWidths({ ...widths, study: w })}
              onSet={w => setColumn('study', w)}
              onDragEnd={() => setDraggedWidths(null)}
            />
          )}

          <SidePanel
            side="right"
            label="Study"
            className="panel--side"
            collapsed={folded.study}
            onToggle={() => fold('study', !folded.study)}
            roll={rollOf('study')}
          >
            <ColumnSections<StudySection>
              usual={STUDY_SECTIONS}
              order={prefs.studyOrder}
              onOrder={(studyOrder, panel) => {
                updatePrefs({ studyOrder })
                setAsked({ panel })
              }}
              body={sectionBody}
              className={SECTION_CLASS}
              folded={folded}
              onFold={fold}
              popout={popout}
              size={sizeOf}
            />
          </SidePanel>
        </div>

        {styleOpen && styles && (
          <TextStyleDialog
            fonts={fonts}
            text={prefs.text}
            onText={text => updatePrefs({ text })}
            styles={styles}
            onStyles={updateStyles}
            monitors={info.monitors}
            chosenMonitorId={info.chosenMonitorId}
            onMonitor={chooseMonitor}
            onClose={() => setStyleOpen(false)}
          />
        )}
        {audioOpen && audioState && (
          <AudioSettings
            state={audioState}
            onPrefs={patch => void api().setAudioPrefs(patch).then(setAudioState)}
            onChooseFolder={kind => void api().chooseAudioFolder(kind).then(setAudioState)}
            onDownload={() => void api().startLibrivoxDownload()}
            onCancel={() => void api().cancelLibrivoxDownload()}
            onClose={() => setAudioOpen(false)}
            onFindVerseTimes={() => void api().startVerseFinder()}
            onPauseFinder={paused => void api().pauseVerseFinder(paused)}
            onStopFinder={() => void api().stopVerseFinder()}
          />
        )}
        {exportOpen && index && (
          <ExportPanel
            index={index}
            strongsAvailable={strongsAvailable}
            onExport={request => api().exportBible(request)}
            onCancel={() => void api().cancelExport()}
            onProgress={subscribeExportProgress}
            onClose={() => setExportOpen(false)}
          />
        )}
        {lessonExportOpen && lesson.kept && (
          <LessonExportDialog
            problemCount={lessonProblems.filter(Boolean).length}
            prefs={lessonExportPrefs}
            onPrefs={setLessonExportPrefs}
            onExport={prefs => api().exportLesson({ lesson: withCatalogTitles(lesson.kept!.lesson, maps ?? []), ...prefs })}
            onClose={() => setLessonExportOpen(false)}
          />
        )}
        {handoutOpen && lesson.kept && index && (
          <HandoutWindow
            lesson={lesson.kept.lesson}
            onChange={lesson.change}
            index={index}
            maps={maps ?? []}
            problemCount={lessonProblems.filter(Boolean).length}
            files={handoutFiles}
            onFiles={setHandoutFiles}
            onSave={sheet => api().exportHandout({ lesson: withCatalogTitles(lesson.kept!.lesson, maps ?? []), sheet, ...handoutFiles })}
            onClose={() => setHandoutOpen(false)}
          />
        )}
        {slideEdit && styles && (
          <SlideWindow
            slide={slideEdit.slide}
            isNew={slideEdit.at === null}
            styles={styles}
            info={info}
            addPicture={bytes => api().addPicture(bytes)}
            onSave={slide => {
              if (slideEdit.at === null) lesson.add(slide)
              else lesson.setSlide(slideEdit.at, slide)
              setSlideEdit(null)
            }}
            onClose={() => setSlideEdit(null)}
          />
        )}
        {printPlan && (
          <PlanPrintDialog
            title={prefs.planTitle}
            onTitle={planTitle => updatePrefs({ planTitle })}
            prefs={planPrint}
            onPrefs={setPlanPrint}
            onSave={() => api().exportPlan({ plan: printPlan, title: prefs.planTitle, ...planPrint })}
            onClose={() => setPrintPlan(null)}
          />
        )}
        {practicing && (
          <PracticeWindow
            verses={practicing}
            presenting={presenting}
            onAnswer={memory.answer}
            onClass={() => player.status === 'playing' && togglePlay()}
            onClose={() => setPracticing(null)}
          />
        )}
        {cardsOpen && memory.list && (
          <CardsPrintDialog
            list={memory.list}
            prefs={cardFiles}
            onPrefs={setCardFiles}
            onSave={verses => api().exportCards({ verses, ...cardFiles })}
            onClose={() => setCardsOpen(false)}
          />
        )}
        {settingsOpen && (
          <SettingsDialog
            clicks={prefs.clicks}
            autoContinue={audioPrefs.autoContinue}
            lessonKeys={savedPrefs?.lessonKeys ?? true}
            captions={savedPrefs?.captions ?? true}
            onClicks={clicks => updatePrefs({ clicks })}
            onAutoContinue={on => void api().setAudioPrefs({ autoContinue: on }).then(setAudioState)}
            onLessonKeys={on => updatePrefs({ lessonKeys: on })}
            onCaptions={on => updatePrefs({ captions: on })}
            empty={styles?.empty ?? 'logo'}
            onEmpty={empty => styles && updateStyles({ ...styles, empty })}
            markReading={savedPrefs?.markReading ?? true}
            onMarkReading={on => updatePrefs({ markReading: on })}
            workButtons={prefs.workButtons}
            onWorkButtons={workButtons => updatePrefs({ workButtons })}
            onClose={closeSettings}
            links={links}
            onLinks={saveLinks}
            onTryLink={id => api().openLink(id, SAMPLE_CHAPTER)}
          />
        )}
        {missingOpen && <MissingVersesDialog infos={translations.infos} onOpen={openForUser} onClose={closeMissing} />}
        {helpOpen && <HelpPanel version={__APP_VERSION__} videos={videos} captions={savedPrefs?.captions ?? true} onClose={() => setHelpOpen(false)} />}
        {POPOUT_PANELS.filter(p => popouts.out[p] && sectionBody[p] !== null).map(p => (
          <PopoutWindow key={p} panel={p} onClosed={() => popout(p).onBringBack()} onFailed={() => popouts.failedToOpen(p)}>
            <section className={`section section--open ${SECTION_CLASS[p] ?? ''}`} aria-label={POPOUT_TITLES[p]}>
              <SectionBody size={sizeOf(p)}>{sectionBody[p]}</SectionBody>
            </section>
          </PopoutWindow>
        ))}
      </div>
      {teaching && (
        <TeacherView
          theme={prefs.theme}
          presenting={presenting}
          styles={styles}
          info={info}
          scrollTop={scrollTop}
          lesson={lesson.kept?.lesson ?? null}
          current={lesson.current}
          out={lesson.out}
          labels={lessonLabels}
          problems={lessonProblems}
          index={index}
          maps={maps ?? []}
          noteSize={prefs.teacherNoteSize}
          onNoteSize={sizeNote}
          ends={prefs.classEnds}
          onEnds={classEnds => updatePrefs({ classEnds })}
          onStep={stepLesson}
          onScroll={scrollDisplay}
          onScale={scaleDisplay}
          tools={classTools}
          strongs={strongs}
          onStrongsLink={id => void followStrongsLink(id)}
          onStrongsBack={() => setStrongs(goBack)}
          audio={audioBar()}
          notice={saveNotice}
          onBack={() => closeTeacher()}
        />
      )}
    </PopoutHostContext.Provider>
    </WorkButtonsContext.Provider>
  )
}
