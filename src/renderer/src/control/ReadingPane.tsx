import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
import { chapterLabel, nextChapter, prevChapter, type ChapterRef } from '../../../shared/chapters'
import type { ClickMods, VerseRef } from '../../../shared/pickerSelection'
import type { VersePoint } from '../../../shared/strongs'
import type { LoadedTranslation } from '../../../shared/compare'
import { toVerseText } from '../../../shared/exportVerses'
import type { ReadingFront, ReadingText, ReadingViewMode, Theme } from '../../../shared/studyPrefs'
import type { DisplayGroup, RefGroup, VerseRange, WordMarkKind } from '../../../shared/types'
import { allMarked } from '../../../shared/wordMarks'
import { setHighlight } from '../verse/highlights'
import { onCtrlWheel } from './ctrlWheel'
import { CompareView } from './CompareView'
import { goToVerse, verseInView } from './followVerse'
import { HighlightToolbar } from './HighlightToolbar'
import { KeepPlace } from './KeepPlace'
import { PreviewMenu } from './PreviewMenu'
import { ReadingView } from './ReadingView'
import { keepSelection, selectionToRanges, verseTextRange } from './selection'
import type { ScrollRequest } from './useReading'
import type { VerseAudioActions } from './verseAudioMenu'
import { wordUnder } from './wordUnder'

interface Anchor {
  x: number
  y: number
}

const TOOLBAR_WIDTH = 560
const TOOLBAR_HEIGHT = 40
const MENU_WIDTH = 190
const MENU_HEIGHT = 400
/** The verse-audio items, at most five and a separator. */
const AUDIO_MENU_HEIGHT = 170

interface Props {
  chapter: ChapterRef
  /** The open chapter's verses, or null until they have loaded. */
  group: DisplayGroup | null
  view: ReadingViewMode
  passages: RefGroup[]
  /** The selected verses, one group for each passage. */
  selected: DisplayGroup[]
  text: ReadingText
  theme: Theme
  target: ScrollRequest
  error: string | null
  notice: string | null
  scrollerRef: RefObject<HTMLDivElement | null>
  /** Ctrl + mouse wheel over the text: 1 for larger, -1 for smaller. */
  onTextStep?(dir: 1 | -1): void
  onView(view: ReadingViewMode): void
  onChapter(chapter: ChapterRef): void
  onPassage(passage: RefGroup): void
  onRemove(i: number): void
  onVerseNumber(verse: VerseRef, mods: ClickMods): void
  /** How many notes start at a verse; those verses get a ✎, and a click on it shows them. */
  notes?: ReadonlyMap<string, number>
  onNote?(verse: VerseRef): void
  /** "Add note…" on a right-clicked verse. */
  onAddNote?(verse: VerseRef): void
  /** "Add to memory verses" on a right-clicked verse. */
  onAddMemory?(verse: VerseRef): void
  /** The heading of the dictionary's article on a word, or null. */
  dictionaryWord?(p: VersePoint): string | null
  /** Look the word up in the dictionary. */
  onDictionary?(p: VersePoint): void
  /** The verse-audio items for a right-clicked verse, or null when it has none. */
  verseAudioMenu?(verse: VerseRef): VerseAudioActions | null
  /** The verse the audio is reading ("43.3.16"), marked and kept in view; null when there is none. */
  playing?: string | null
  /** Words dragged over, for highlighting; [] when nothing is. */
  words: VerseRange[]
  onWords(ranges: VerseRange[]): void
  onHighlight(color: string): void
  /** Bold or underline the words, or take it off; they stay selected. */
  onMark(kind: WordMarkKind): void
  onRemoveHighlight(): void
  strongsEnabled: boolean
  strongsMark: VerseRange | null
  onLookup(p: VersePoint): void
  /** Put verses (with their reference and numbers) on the clipboard. */
  onCopyVerses(text: string): void
  onSaveList(): void
  onSaveText(): void
  onPrint(): void
  onAddRecent(): void
  /** Add to lesson is available (verses selected, or a map in front). */
  canAddToLesson: boolean
  onAddToLesson(): void
  /** The lesson note strip, shown above the text or the map while a step is current. */
  lessonStrip?: ReactNode
  onClear(): void
  /** The open map's title, or null when no map is open (then there are no tabs). */
  mapTitle: string | null
  front: ReadingFront | 'slide'
  onFront(front: ReadingFront | 'slide'): void
  /** The slide being taught: its name and its view; null or missing when the current step is not a slide. */
  slide?: { title: string; view: ReactNode } | null
  onCloseMap(): void
  /** The map viewer, shown while the map tab is in front. */
  map: ReactNode
  /** The open event of the harmony: its title and its view; null or missing when none is open. */
  harmony?: { title: string; view: ReactNode; onClose(): void } | null
  /** "Show in harmony" on a right-clicked verse; null when it is in no event. */
  harmonyAction?(verse: VerseRef): (() => void) | null
  /** The translations beside the text. */
  translations?: LoadedTranslation[]
  /** The Compare button. */
  compare?: ReactNode
  /** The audio bar, always at the bottom of the pane (also when a map is in front). */
  audio?: ReactNode
}

export function ReadingPane(props: Props) {
  const { chapter, group, view, passages, selected, text, theme, target, scrollerRef, strongsMark, playing = null, translations = [] } = props
  const beside = translations.map(t => t.id).join('|')
  const menuRef = useRef<HTMLDivElement>(null)
  const paneRef = useRef<HTMLElement>(null)
  // Not over an open map: there the wheel zooms the map.
  const onTextWheel = useRef(props.onTextStep)
  onTextWheel.current = props.front === 'map' && props.mapTitle !== null ? undefined : props.onTextStep
  useEffect(() => onCtrlWheel(paneRef.current!, dir => onTextWheel.current?.(dir)), [])
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [menu, setMenu] = useState<(Anchor & { verse: VerseRef | null; point: VersePoint | null; hasText: boolean }) | null>(null)

  const groups = view === 'selected' ? selected : group ? [group] : []
  const shown = {
    groups,
    text,
    theme,
    marked: view === 'selected' ? [] : passages,
    headings: view === 'selected',
    playing,
    onVerseNumber: props.onVerseNumber,
    notes: props.notes,
    onNote: props.onNote,
  }
  const verses = groups.flatMap(g => g.verses)
  const before = prevChapter(chapter)
  const after = nextChapter(chapter)
  const showMap = props.mapTitle !== null && props.front === 'map'
  const harmony = props.harmony ?? null
  const showHarmony = harmony !== null && props.front === 'harmony'
  const slide = props.slide ?? null
  const showSlide = slide !== null && props.front === 'slide'
  const showText = !showMap && !showHarmony && !showSlide

  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const v = target.verse
    if (!v) el.scrollTop = 0
    else el.querySelector(`[data-verse-key="${v.bookId}.${v.chapter}.${v.verse}"]`)?.scrollIntoView?.({ block: 'center' })
  }, [target.n, view])

  // Keeps the verse being read in view, unless the user has scrolled away from it. Waits while the text is hidden or in use.
  const lastPlaying = useRef<string | null>(null)
  const scrollDue = useRef(false)
  const busy = !showText || menu !== null || props.words.length > 0
  useEffect(() => {
    const el = scrollerRef.current
    const last = lastPlaying.current
    lastPlaying.current = playing
    if (!el || !playing) {
      scrollDue.current = false
      return
    }
    if (playing !== last && (last === null || verseInView(el, last) || verseInView(el, playing))) scrollDue.current = true
    if (scrollDue.current && !busy) {
      scrollDue.current = false
      goToVerse(el, playing)
    }
  }, [playing, busy])

  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [menu])

  // Tint the looked-up word. (In the harmony, its own view does.)
  useEffect(() => {
    if (showHarmony) return
    const el = scrollerRef.current
    const m = strongsMark
    setHighlight(
      'strongs-current',
      el && m ? verseTextRange(el, `${m.bookId}.${m.chapter}.${m.verse}`, m.start, m.end) : null,
    )
  }, [strongsMark, group, selected, view, text, theme, showHarmony, beside])

  useEffect(() => () => {
    setHighlight('strongs-hover', null)
    setHighlight('strongs-current', null)
  }, [])

  const wordAt = (x: number, y: number) => wordUnder(scrollerRef.current, verses, x, y)

  // Bold and underline draw the words anew; they stay selected, so another change can follow.
  const findPicked = useRef<() => Range | null>(() => null)
  const picking = useRef(false)
  picking.current = props.words.length > 0
  useLayoutEffect(() => {
    if (!picking.current) return
    const range = findPicked.current()
    const sel = window.getSelection()
    if (!range || !sel) return
    sel.removeAllRanges()
    sel.addRange(range)
  }, [group, selected])

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    if (!props.strongsEnabled || !el) return
    const hit = wordAt(e.clientX, e.clientY)
    setHighlight('strongs-hover', hit?.tagged ? hit.range : null)
    el.style.cursor = hit?.tagged ? 'pointer' : ''
  }

  // Pressing the mouse on words that are still selected would start to move them; it must choose words anew instead.
  const handleMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button === 0 && !e.shiftKey) window.getSelection()?.removeAllRanges()
  }

  const handleMouseUp = (e: ReactMouseEvent<HTMLDivElement>) => {
    const sel = window.getSelection()
    const el = scrollerRef.current
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !el) {
      props.onWords([])
      setAnchor(null)
      // A click (no text dragged) looks up the word under the pointer.
      const hit = e.button === 0 ? wordAt(e.clientX, e.clientY) : null
      if (hit) props.onLookup(hit.p)
      return
    }
    const range = sel.getRangeAt(0)
    const ranges = selectionToRanges(el, range)
    findPicked.current = keepSelection(el, range)
    props.onWords(ranges)
    if (ranges.length === 0) {
      setAnchor(null)
      return
    }
    const rect = range.getBoundingClientRect()
    const below = rect.bottom + 6
    setAnchor({
      x: Math.min(rect.left, Math.max(0, window.innerWidth - TOOLBAR_WIDTH)),
      y: below + TOOLBAR_HEIGHT > window.innerHeight ? rect.top - 6 - TOOLBAR_HEIGHT : below,
    })
  }

  const handleContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    const key = (e.target as Element).closest?.('.reading__verse')?.querySelector('[data-verse-key]')?.getAttribute('data-verse-key')
    const [bookId, chapter, verse] = key ? key.split('.').map(Number) : []
    const at = key ? { bookId, chapter, verse } : null
    const height = MENU_HEIGHT + (at && props.verseAudioMenu?.(at) ? AUDIO_MENU_HEIGHT : 0)
    setMenu({
      x: Math.min(e.clientX, Math.max(0, window.innerWidth - MENU_WIDTH)),
      y: Math.min(e.clientY, Math.max(0, window.innerHeight - height)),
      verse: at,
      point: wordAt(e.clientX, e.clientY)?.p ?? null,
      hasText: (window.getSelection()?.toString().trim() ?? '') !== '',
    })
  }

  const heading = menu?.point ? (props.dictionaryWord?.(menu.point) ?? null) : null

  // The selected verses, or the open chapter when none are.
  const toCopy = selected.length > 0 ? selected : group ? [group] : []

  const viewButton = (value: ReadingViewMode, label: string) => (
    <button
      type="button"
      className={view === value ? 'btn btn--primary' : 'btn'}
      aria-pressed={view === value}
      onClick={() => props.onView(value)}
    >
      {label}
    </button>
  )

  const addToLesson = (
    <button type="button" className="btn" disabled={!props.canAddToLesson} onClick={props.onAddToLesson}>
      Add to lesson
    </button>
  )

  return (
    <main className="panel reading-pane" ref={paneRef}>
      {(props.mapTitle !== null || harmony || slide) && (
        <div className="reading-tabs" role="tablist" aria-label="Reading pane">
          <button
            type="button"
            role="tab"
            className="reading-tabs__tab"
            aria-selected={showText}
            onClick={() => props.onFront('text')}
          >
            {view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}
          </button>
          {props.mapTitle !== null && (
          <span className="reading-tabs__map">
            <button
              type="button"
              role="tab"
              className="reading-tabs__tab"
              aria-selected={showMap}
              onClick={() => props.onFront('map')}
            >
              Map: {props.mapTitle}
            </button>
            <button type="button" className="icon-btn" aria-label="Close map" title="Close map" onClick={props.onCloseMap}>
              ✕
            </button>
          </span>
          )}
          {harmony && (
            <span className="reading-tabs__map">
              <button
                type="button"
                role="tab"
                className="reading-tabs__tab"
                aria-selected={showHarmony}
                onClick={() => props.onFront('harmony')}
              >
                Harmony: {harmony.title}
              </button>
              <button type="button" className="icon-btn" aria-label="Close harmony" title="Close harmony" onClick={harmony.onClose}>
                ✕
              </button>
            </span>
          )}
          {slide && (
            <button type="button" role="tab" className="reading-tabs__tab" aria-selected={showSlide} onClick={() => props.onFront('slide')}>
              Slide: {slide.title}
            </button>
          )}
          {!showText && !showSlide && addToLesson}
        </div>
      )}
      {props.lessonStrip}
      {showMap && <div className="reading-pane__map">{props.map}</div>}
      {showHarmony && <div className="reading-pane__map">{harmony.view}</div>}
      {showSlide && <div className="reading-pane__map">{slide.view}</div>}

      <div className="reading-pane__text" hidden={!showText}>
        <div className="reading-pane__bar">
          <div className="reading-pane__chapters">
            <button type="button" className="btn" title="Previous chapter" disabled={!before} onClick={() => before && props.onChapter(before)}>
              ‹ {before && chapterLabel(before)}
            </button>
            <button type="button" className="btn" title="Next chapter" disabled={!after} onClick={() => after && props.onChapter(after)}>
              {after && chapterLabel(after)} ›
            </button>
          </div>
          <h2 className="reading-pane__title">{view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}</h2>
          {props.notice && <span className="save-notice">{props.notice}</span>}
          {props.compare}
          <div className="btn-group" role="group" aria-label="View">
            {viewButton('chapter', 'Chapter')}
            {viewButton('selected', 'Selected verses')}
          </div>
          {addToLesson}
        </div>

        {passages.length > 0 && (
          <ul className="passages" aria-label="Selected passages">
            {passages.map((p, i) => (
              <li key={`${i}-${p.label}`}>
                <button type="button" className="link-btn" title={`Go to ${p.label}`} onClick={() => props.onPassage(p)}>
                  {p.label}
                </button>
                <button type="button" className="icon-btn" title={`Remove ${p.label}`} onClick={() => props.onRemove(i)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        {props.error && (
          <p className="error-text" role="alert">
            {props.error}
          </p>
        )}

        <div
          className="reading-pane__scroll"
          ref={scrollerRef}
          onMouseUp={handleMouseUp}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHighlight('strongs-hover', null)}
          onContextMenu={handleContextMenu}
        >
          {view === 'selected' && selected.length === 0 ? (
            <p className="muted">No verses selected. Type a reference, search, or pick verses in Browse.</p>
          ) : (
            <KeepPlace scroller={scrollerRef} by={`${beside} ${text.size}`}>
              {translations.length > 0 ? <CompareView {...shown} translations={translations} /> : <ReadingView {...shown} />}
            </KeepPlace>
          )}
        </div>
      </div>
      {props.audio}

      {/* Not while the right-click menu is open: it would cover the menu. */}
      {props.words.length > 0 && anchor && !menu && (
        <HighlightToolbar
          x={anchor.x}
          y={anchor.y}
          marked={{ bold: allMarked(verses, props.words, 'bold'), underline: allMarked(verses, props.words, 'underline') }}
          onMark={props.onMark}
          onHighlight={props.onHighlight}
          onRemove={props.onRemoveHighlight}
          onClose={() => {
            window.getSelection()?.removeAllRanges()
            setAnchor(null)
            props.onWords([])
          }}
        />
      )}
      {menu && (
        <PreviewMenu
          x={menu.x}
          y={menu.y}
          menuRef={menuRef}
          canSave={passages.length > 0}
          copy={
            toCopy.length > 0
              ? {
                  hasText: menu.hasText,
                  // The browser's own copy, the same as Ctrl+C.
                  onCopy: () => void document.execCommand('copy'),
                  versesLabel: selected.length > 0 ? 'Copy verses' : 'Copy chapter',
                  onCopyVerses: () => props.onCopyVerses(toVerseText(toCopy)),
                }
              : null
          }
          onClose={() => setMenu(null)}
          onSaveList={props.onSaveList}
          onSaveText={props.onSaveText}
          onPrint={props.onPrint}
          onAddRecent={props.onAddRecent}
          onAddToLesson={props.onAddToLesson}
          onClear={props.onClear}
          onAddNote={menu.verse && props.onAddNote ? () => props.onAddNote!(menu.verse!) : null}
          onAddMemory={menu.verse && props.onAddMemory ? () => props.onAddMemory!(menu.verse!) : null}
          lookUp={heading && menu.point ? { heading, onLookUp: () => props.onDictionary?.(menu.point!) } : null}
          onHarmony={menu.verse ? (props.harmonyAction?.(menu.verse) ?? null) : null}
          verseAudio={menu.verse ? (props.verseAudioMenu?.(menu.verse) ?? null) : null}
        />
      )}
    </main>
  )
}
