import { isCommentaryWork, type CommentaryWork } from './commentary'
import { isDictionaryWork, type DictionaryWork } from './dictionary'
import { DEFAULT_COLUMN_WIDTHS, normalizeColumnWidths, type ColumnWidths } from './columns'
import { FIRST_CHAPTER, normalizeChapter, type ChapterRef } from './chapters'
import { normalizeSectionSizes, type SectionSizes } from './sectionSize'
import { normalizeFindOrder, normalizeStudyOrder, type FindSection, type StudySection } from './studyOrder'
import { isClassEnd } from './classClock'
import { normalizeCompare, type ComparePrefs } from './compare'
import { entryById } from './harmony'
import type { MapView } from './maps'
import { DEFAULT_PLAN_TITLE, PLAN_TITLE_MAX } from './readingPlan'
import { normalizeMapView } from './mapView'
import { isTopicWork, type TopicWork } from './topics'

export type Theme = 'light' | 'dark'
export type ReadingViewMode = 'chapter' | 'selected'

/** What the reading pane shows: the text, the open map, or the open event of the harmony. */
export type ReadingFront = 'text' | 'map' | 'harmony'

/** The map open in the reading pane, and the part of it being looked at. */
export interface OpenMap {
  id: string
  view: MapView
}

/** How the reading pane's text looks. Its colors come from the theme. */
export interface ReadingText {
  font: string
  size: number
  numbers: boolean
  layout: 'paragraph' | 'lines'
}

/** What a click does: replace the selection (show / only) or add to it. */
export interface ClickPrefs {
  crossRef: 'show' | 'add'
  search: 'show' | 'add'
  browse: 'only' | 'add'
}

/** The choices in the tabs of My Work: a row of buttons, or one button with a menu. */
export type WorkButtons = 'buttons' | 'menu'

/** Study window choices kept between sessions. */
export interface StudyPrefs {
  theme: Theme
  view: ReadingViewMode
  text: ReadingText
  chapter: ChapterRef
  map: OpenMap | null
  /** The event of the harmony of the Gospels that is open ("72"), or null. */
  harmony: string | null
  front: ReadingFront
  /** Send every change to the display at once while presenting. */
  follow: boolean
  /** What clicks on cross-references, search results and Browse verses do. */
  clicks: ClickPrefs
  /** Page Down / Page Up step through a lesson while presenting. */
  lessonKeys: boolean
  /** The Help videos start with their captions showing. */
  captions: boolean
  /** Mark the verse the audio is reading, and keep it in view. */
  markReading: boolean
  /** While presenting, the display shows the chapter the audio is reading, and its verse. */
  followAudio: boolean
  /** The side columns' widths, as the user dragged them. */
  columns: ColumnWidths
  /** The commentary the Commentary section shows. */
  commentary: CommentaryWork
  /** The dictionary the Dictionary section shows first. */
  dictionary: DictionaryWork
  /** The book the Topics section shows first. */
  topics: TopicWork
  /** The Topics section lists the subjects of the verse. */
  verseTopics: boolean
  /** The Find column's sections, top to bottom. */
  findOrder: FindSection[]
  /** The Study column's sections, top to bottom. */
  studyOrder: StudySection[]
  /** The text size of each side section that does not have the usual one. */
  sectionSizes: SectionSizes
  /** The title of a printed reading plan. */
  planTitle: string
  /** When class ends ("10:45"), for the teacher view's clock, or null. */
  classEnds: string | null
  /** The size of the note in the teacher view. */
  teacherNoteSize: number
  /** The translations beside the KJV. */
  compare: ComparePrefs
  workButtons: WorkButtons
}

export const READING_SIZE_MIN = 10
export const READING_SIZE_MAX = 60
const READING_SIZE_STEP = 2
const NOTE_SIZE_MIN = 18
const NOTE_SIZE_MAX = 72
const NOTE_SIZE_STEP = 4

export const DEFAULT_STUDY_PREFS: StudyPrefs = {
  theme: 'light',
  view: 'chapter',
  text: { font: 'Georgia', size: 18, numbers: true, layout: 'lines' },
  chapter: FIRST_CHAPTER,
  map: null,
  harmony: null,
  front: 'text',
  follow: true,
  clicks: { crossRef: 'show', search: 'show', browse: 'only' },
  lessonKeys: true,
  captions: true,
  markReading: true,
  followAudio: false,
  columns: DEFAULT_COLUMN_WIDTHS,
  commentary: 'jfb',
  dictionary: 'easton',
  topics: 'nave',
  verseTopics: true,
  findOrder: normalizeFindOrder(null),
  studyOrder: normalizeStudyOrder(null),
  sectionSizes: {},
  planTitle: DEFAULT_PLAN_TITLE,
  classEnds: null,
  teacherNoteSize: 28,
  compare: normalizeCompare(null),
  workButtons: 'buttons',
}

const clampSize = (n: number) => Math.min(READING_SIZE_MAX, Math.max(READING_SIZE_MIN, Math.round(n)))

export const stepReadingSize = (size: number, dir: 1 | -1) => clampSize(size + dir * READING_SIZE_STEP)

const clampNote = (n: number) => Math.min(NOTE_SIZE_MAX, Math.max(NOTE_SIZE_MIN, Math.round(n)))

export const stepNoteSize = (size: number, dir: 1 | -1) => clampNote(size + dir * NOTE_SIZE_STEP)

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {})

export function normalizeStudyPrefs(raw: unknown): StudyPrefs {
  const D = DEFAULT_STUDY_PREFS
  const r = obj(raw)
  const t = obj(r.text)
  const m = obj(r.map)
  const c = obj(r.clicks)
  const view = normalizeMapView(m.view)
  const map = typeof m.id === 'string' && m.id !== '' && view ? { id: m.id, view } : null
  const harmony = typeof r.harmony === 'string' && entryById(r.harmony) ? r.harmony : null
  return {
    theme: r.theme === 'dark' ? 'dark' : 'light',
    view: r.view === 'selected' ? 'selected' : 'chapter',
    text: {
      font: typeof t.font === 'string' && t.font.length > 0 ? t.font : D.text.font,
      size: typeof t.size === 'number' && Number.isFinite(t.size) ? clampSize(t.size) : D.text.size,
      numbers: typeof t.numbers === 'boolean' ? t.numbers : D.text.numbers,
      layout: t.layout === 'paragraph' ? 'paragraph' : 'lines',
    },
    chapter: normalizeChapter(r.chapter),
    map,
    harmony,
    front: map && r.front === 'map' ? 'map' : harmony && r.front === 'harmony' ? 'harmony' : 'text',
    follow: typeof r.follow === 'boolean' ? r.follow : D.follow,
    clicks: {
      crossRef: c.crossRef === 'add' ? 'add' : 'show',
      search: c.search === 'add' ? 'add' : 'show',
      browse: c.browse === 'add' ? 'add' : 'only',
    },
    lessonKeys: typeof r.lessonKeys === 'boolean' ? r.lessonKeys : D.lessonKeys,
    captions: typeof r.captions === 'boolean' ? r.captions : D.captions,
    markReading: typeof r.markReading === 'boolean' ? r.markReading : D.markReading,
    followAudio: typeof r.followAudio === 'boolean' ? r.followAudio : D.followAudio,
    columns: normalizeColumnWidths(r.columns),
    commentary: isCommentaryWork(r.commentary) ? r.commentary : 'jfb',
    dictionary: isDictionaryWork(r.dictionary) ? r.dictionary : 'easton',
    topics: isTopicWork(r.topics) ? r.topics : 'nave',
    verseTopics: typeof r.verseTopics === 'boolean' ? r.verseTopics : D.verseTopics,
    findOrder: normalizeFindOrder(r.findOrder),
    studyOrder: normalizeStudyOrder(r.studyOrder),
    sectionSizes: normalizeSectionSizes(r.sectionSizes),
    planTitle: typeof r.planTitle === 'string' ? r.planTitle.slice(0, PLAN_TITLE_MAX) : D.planTitle,
    classEnds: isClassEnd(r.classEnds) ? r.classEnds : null,
    teacherNoteSize:
      typeof r.teacherNoteSize === 'number' && Number.isFinite(r.teacherNoteSize) ? clampNote(r.teacherNoteSize) : D.teacherNoteSize,
    compare: normalizeCompare(r.compare),
    workButtons: r.workButtons === 'menu' ? 'menu' : 'buttons',
  }
}
