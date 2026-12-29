import type { ArticleHead, DictionaryRow } from './dictionary'
import { parseReferences } from './parser'
import type { BibleIndex, RefGroup } from './types'

export const TOPIC_BOOKS = [
  { id: 'nave', short: "Nave's", name: "Nave's Topical Bible" },
  { id: 'torrey', short: "Torrey's", name: "Torrey's New Topical Textbook" },
] as const
export type TopicWork = (typeof TOPIC_BOOKS)[number]['id']
export const isTopicWork = (x: unknown): x is TopicWork => TOPIC_BOOKS.some(b => b.id === x)

/** Part of a point: text, a Bible reference (`refs` as the verse box takes it), or a link to a subject (its key) of the same book. */
export type TopicRun = string | { refs: string; text: string } | { see: string; text: string }
/** `under`: it belongs to the last point before it that is not, which is then a heading. */
export interface TopicPoint {
  under: boolean
  runs: TopicRun[]
}

export type TopicHead = ArticleHead<TopicWork>
/** A subject that cites a verse, and the first of its points that does. */
export interface VerseTopic extends TopicHead {
  point: number
}
export type TopicRow = DictionaryRow<TopicWork>

/** The subjects of a verse shown before "Show all". */
export const VERSE_TOPICS_SHOWN = 8
/** A subject with more points than this opens with its headings folded. */
export const FOLD_OVER = 30
/** The + on a point asks first over the one, and is not there over the other. */
export const ADD_ASKS_OVER = 25
export const ADD_MOST = 100
/** Verses written out: of one passage, and references at a time. */
export const PASSAGE_VERSES = 5
export const REFS_AT_ONCE = 50

/** A point's references, in order. */
export const refsOf = (point: TopicPoint): string[] => point.runs.flatMap(r => (typeof r === 'object' && 'refs' in r ? [r.refs] : []))

/** A subject's points under their headings; `at` is a point's place in the subject. */
export interface TopicGroup {
  at: number
  under: number[]
}
export function groupPoints(points: TopicPoint[]): TopicGroup[] {
  const out: TopicGroup[] = []
  points.forEach((p, at) => {
    const last = out.at(-1)
    if (p.under && last) last.under.push(at)
    else out.push({ at, under: [] })
  })
  return out
}

/** The first `most` verses of a passage, and the label of its last verse when there are more. */
export function firstVerses(refs: string, index: BibleIndex, most = PASSAGE_VERSES): { group: RefGroup; until: string | null } | null {
  const group = parseReferences(refs, index).groups[0]
  if (!group) return null
  let chapter = group.startChapter
  let verse = group.startVerse
  for (let n = 1; n < most; n++) {
    if (chapter === group.endChapter && verse >= group.endVerse) return { group, until: null }
    if (verse < index.verseCount(group.bookId, chapter)) verse++
    else {
      chapter++
      verse = 1
    }
  }
  if (chapter === group.endChapter && verse >= group.endVerse) return { group, until: null }
  const until = group.startChapter === group.endChapter ? `verse ${group.endVerse}` : `${group.endChapter}:${group.endVerse}`
  return { group: { ...group, endChapter: chapter, endVerse: verse, whole: false }, until }
}
