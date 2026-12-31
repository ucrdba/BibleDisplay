import type { Lesson } from '../../shared/lesson'
import { findMap, stepLabel } from '../../shared/lessonCheck'
import type { MapEntry, MapView } from '../../shared/maps'
import { parseReferences } from '../../shared/parser'
import type { SlideStep } from '../../shared/slides'
import type { BibleIndex, BibleVerse, VerseSpan } from '../../shared/types'

export interface MapPicture {
  jpeg: Buffer
  /** Pixels. */
  width: number
  height: number
}

/** Part of a handout's verse: text, a blank, or on the answer sheet the word that fills it. */
export type VersePart = string | { blank: true } | { filled: string }

/** One piece of an exported lesson, in reading order. Both writers draw the same blocks. */
export type LessonBlock =
  | { kind: 'heading'; level: 1 | 2; text: string }
  | { kind: 'verses'; verses: { number: string; text: string }[] }
  // small: leaves room on the page for its heading and questions, as handouts need.
  | { kind: 'picture'; picture: MapPicture; small?: true }
  | { kind: 'credit'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'points'; points: string[]; bullets: boolean }
  | { kind: 'missing' }
  // Only in handouts:
  | { kind: 'subtitle'; text: string }
  | { kind: 'nameDate' }
  | { kind: 'words'; heading: string; words: string[] }
  | { kind: 'gapped'; verses: { number: string; parts: VersePart[] }[] }
  | { kind: 'question'; number: number; text: string; lines: number }
  | { kind: 'answer'; number: number; text: string; answer: string }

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
  /** The picture of a slide; null when it cannot be read. */
  slidePicture(name: string): MapPicture | null
}

/** Every blank is this long, so its length tells nothing about the word. */
export const BLANK = '_'.repeat(14)
export const NAME_LINE = `Name ${'_'.repeat(34)}   Date ${'_'.repeat(16)}`
export const hasBlanks = (parts: VersePart[]) => parts.some(p => typeof p !== 'string' && 'blank' in p)

/** A small picture's greatest height, as a part of the page's. */
export const SMALL_PICTURE = 0.6
/** Any other picture's: leaves room for its heading and credit, and on the first page the title. */
export const LARGE_PICTURE = 0.85
/** Between the words of the word list. Never starts a line. */
export const WORD_GAP = '\u00a0\u00a0·  '

/** What a step that cannot be shown says in the document. */
export const NOT_FOUND = '(not found)'

/** A slide's words and picture. Its heading is written by the caller. */
export function slideBlocks(step: SlideStep, src: LessonDocSources, small = false): LessonBlock[] {
  const blocks: LessonBlock[] = []
  if (step.layout !== 'picture' && step.points.length > 0) blocks.push({ kind: 'points', points: step.points, bullets: step.bullets })
  if (step.picture) {
    const picture = src.slidePicture(step.picture)
    blocks.push(picture ? { kind: 'picture', picture, ...(small && { small: true as const }) } : { kind: 'missing' })
  }
  return blocks
}

/** What a slide is called in a document: not by its first point, which follows. */
export const slideTitle = (step: SlideStep) => step.heading || 'Slide'

/** The lesson as headings, verses, pictures and notes. Notes (the opening note too) only when includeNotes is on. */
export function buildLessonDoc(lesson: Lesson, includeNotes: boolean, src: LessonDocSources): LessonDoc {
  const blocks: LessonBlock[] = []
  const note = (text: string) => {
    if (includeNotes && text.trim()) blocks.push({ kind: 'note', text: text.trim() })
  }
  note(lesson.opening)
  for (const step of lesson.steps) {
    blocks.push({ kind: 'heading', level: 1, text: step.kind === 'slide' ? slideTitle(step) : stepLabel(step, src.index, src.maps) })
    if (step.kind === 'slide') blocks.push(...slideBlocks(step, src))
    else if (step.kind === 'map') {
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
