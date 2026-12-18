import type { Lesson } from '../../shared/lesson'
import { findMap, stepLabel } from '../../shared/lessonCheck'
import type { MapEntry, MapView } from '../../shared/maps'
import { parseReferences } from '../../shared/parser'
import type { BibleIndex, BibleVerse, VerseSpan } from '../../shared/types'

export interface MapPicture {
  jpeg: Buffer
  /** Pixels. */
  width: number
  height: number
}

/** One piece of an exported lesson, in reading order. Both writers draw the same blocks. */
export type LessonBlock =
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'verses'; verses: { number: string; text: string }[] }
  | { kind: 'picture'; picture: MapPicture }
  | { kind: 'credit'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'missing' }

export interface LessonDoc {
  title: string
  blocks: LessonBlock[]
}

/** Where verse text and map pictures come from (the Bible database and the maps folder in the app). */
export interface LessonDocSources {
  index: BibleIndex
  getVerses(span: VerseSpan): BibleVerse[]
  maps: MapEntry[]
  /** The map's picture cropped to the view; null when it cannot be read. */
  picture(map: MapEntry, view: MapView | null): MapPicture | null
}

/** What a step that cannot be shown says in the document. */
export const NOT_FOUND = '(not found)'

/** The lesson as headings, verses, pictures and notes. Notes (the opening note too) only when includeNotes is on. */
export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: LessonDocSources): LessonDoc {
  const blocks: LessonBlock[] = []
  const note = (text: string) => {
    if (includeNotes && text.trim()) blocks.push({ kind: 'note', text: text.trim() })
  }
  note(lesson.opening)
  for (const step of lesson.steps) {
    blocks.push({ kind: 'heading', level: 1, text: stepLabel(step, src.index, src.maps) })
    if (step.kind === 'map') {
      const map = findMap(step.name, src.maps)
      const picture = map ? src.picture(map, step.view) : null
      if (map && picture) blocks.push({ kind: 'picture', picture }, { kind: 'credit', text: map.credit })
      else blocks.push({ kind: 'missing' })
    } else {
      const parsed = parseReferences(step.text, src.index)
      if (parsed.errors.length > 0 || parsed.groups.length === 0) blocks.push({ kind: 'missing' })
      else {
        for (const g of parsed.groups) {
          if (parsed.groups.length > 1) blocks.push({ kind: 'heading', level: 2, text: g.label })
          const spansChapters = g.startChapter !== g.endChapter
          blocks.push({
            kind: 'verses',
            verses: src.getVerses(g).map(v => ({ number: spansChapters ? `${v.chapter}:${v.verse}` : `${v.verse}`, text: v.text })),
          })
        }
      }
    }
    note(step.note)
  }
  return { title: lesson.title, blocks }
}
