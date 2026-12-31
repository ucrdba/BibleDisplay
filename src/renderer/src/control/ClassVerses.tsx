import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { toVerseText } from '../../../shared/exportVerses'
import type { VerseRef } from '../../../shared/pickerSelection'
import { textKey, type Shown } from '../../../shared/presenting'
import type { VersePoint } from '../../../shared/strongs'
import type { VerseRange, WordMarkKind } from '../../../shared/types'
import { allMarked } from '../../../shared/wordMarks'
import { setHighlight } from '../verse/highlights'
import { HighlightToolbar } from './HighlightToolbar'
import { PreviewMenu } from './PreviewMenu'
import type { VerseAudioActions } from './verseAudioMenu'
import { useVersePointer } from './useVersePointer'

const TOOLBAR_WIDTH = 660
const MENU_WIDTH = 210
const MENU_HEIGHT = 380

/** What can be done with the verses the class sees, as in the reading pane. */
export interface VerseTools {
  words: VerseRange[]
  onWords(ranges: VerseRange[]): void
  onHighlight(color: string): void
  onMark(kind: WordMarkKind): void
  onRemoveHighlight(): void
  strongsEnabled: boolean
  onLookup(p: VersePoint): void
  verseAudioMenu(verse: VerseRef): VerseAudioActions | null
  onCopyVerses(text: string): void
  onAddMemory(verse: VerseRef): void
  onAddNote(verse: VerseRef): void
  /** The heading of the dictionary's article on a word, or null. */
  dictionaryWord(p: VersePoint): string | null
  onDictionary(p: VersePoint): void
  /** "Show in harmony"; null when the verse is in no event. */
  harmonyAction(verse: VerseRef): (() => void) | null
}

interface Props {
  shown: Shown
  tools: VerseTools
  /** The picture of the display. */
  children: ReactNode
}

/** Around the teacher view's picture of the display: its words and verses can be clicked, dragged over and right-clicked. */
export function ClassVerses({ shown, tools, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; verse: VerseRef; point: VersePoint | null; hasText: boolean } | null>(null)
  const verses = shown.groups.flatMap(g => g.verses)
  const pointer = useVersePointer({
    root,
    verses,
    words: tools.words,
    onWords: tools.onWords,
    onLookup: tools.onLookup,
    hover: tools.strongsEnabled,
    toolbarWidth: TOOLBAR_WIDTH,
    drawn: [shown.groups],
  })

  // Something else on the display: what was dragged over or right-clicked is gone.
  const key = textKey(shown)
  useEffect(
    () => () => {
      pointer.drop()
      setMenu(null)
      setHighlight('strongs-hover', null)
    },
    [key],
  )

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    const at = (e.target as Element).closest?.('.verse')?.querySelector('[data-verse-key]')?.getAttribute('data-verse-key')
    if (!at) {
      setMenu(null)
      return
    }
    const [bookId, chapter, verse] = at.split('.').map(Number)
    setMenu({
      x: Math.min(e.clientX, Math.max(0, window.innerWidth - MENU_WIDTH)),
      y: Math.min(e.clientY, Math.max(0, window.innerHeight - MENU_HEIGHT)),
      verse: { bookId, chapter, verse },
      point: pointer.wordAt(e.clientX, e.clientY)?.p ?? null,
      hasText: (window.getSelection()?.toString().trim() ?? '') !== '',
    })
  }
  const heading = menu?.point ? tools.dictionaryWord(menu.point) : null

  return (
    <>
      <div className="teacher__picture" ref={root} {...pointer.handlers} onContextMenu={onContextMenu}>
        {children}
      </div>
      {tools.words.length > 0 && pointer.anchor && !menu && (
        <HighlightToolbar
          x={pointer.anchor.x}
          y={pointer.anchor.y}
          marked={{ bold: allMarked(verses, tools.words, 'bold'), underline: allMarked(verses, tools.words, 'underline') }}
          onMark={tools.onMark}
          onHighlight={tools.onHighlight}
          onRemove={tools.onRemoveHighlight}
          onClose={pointer.drop}
        />
      )}
      {menu && (
        <PreviewMenu
          x={menu.x}
          y={menu.y}
          copy={{
            hasText: menu.hasText,
            onCopy: () => void document.execCommand('copy'),
            versesLabel: 'Copy verses',
            onCopyVerses: () => tools.onCopyVerses(toVerseText(shown.groups)),
          }}
          onClose={() => setMenu(null)}
          onAddNote={() => tools.onAddNote(menu.verse)}
          onAddMemory={() => tools.onAddMemory(menu.verse)}
          lookUp={heading && menu.point ? { heading, onLookUp: () => tools.onDictionary(menu.point!) } : null}
          onHarmony={tools.harmonyAction(menu.verse)}
          verseAudio={tools.verseAudioMenu(menu.verse)}
        />
      )}
    </>
  )
}
