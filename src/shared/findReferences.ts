import { BOOKS } from './books'
import { parseReferences } from './parser'
import { bookKeys, normalizeBookText } from './resolve'
import type { BibleIndex, RefGroup } from './types'

export interface FoundReference {
  start: number
  end: number
  /** One, or several for a list such as "Jn 3:16, 18". */
  groups: RefGroup[]
}

const SHORT_FORMS = new Set(BOOKS.flatMap(bookKeys))
/** Books that may be followed by a chapter alone: "Rom 8" or "Is 5" is too easily ordinary writing. */
const FULL_NAMES = new Set([...BOOKS.map(b => b.name), 'Psalm', 'Song of Songs'].map(normalizeBookText))

const ADDRESS = /(?:https?:\/\/|www\.)\S+/gi
// 1: the book; 2: a chapter and verses; 3: a chapter alone. A number after a comma that starts a book name ("2 Cor") is not a verse.
const REFERENCE =
  /(?<![\p{L}\p{N}])((?:[1-3] ?)?[A-Z][A-Za-z]*(?: of [A-Z][a-z]+)?)\.? ?(?:(\d{1,3}:\d{1,3}(?!\d)(?: ?[-–—] ?\d{1,3}(?::\d{1,3})?(?!\d))?(?:, ?\d{1,3}(?:[-–—]\d{1,3})?(?![\d:]| ?[A-Z]))*)|(\d{1,3})(?!:\d|[\p{L}\d]))/gu

/** The Bible references written in a text. Only ones that exist; web addresses are left alone. */
export function findReferences(text: string, index: BibleIndex): FoundReference[] {
  const addresses = [...text.matchAll(ADDRESS)].map(m => ({ start: m.index, end: m.index + m[0].length }))
  const found: FoundReference[] = []
  for (const m of text.matchAll(REFERENCE)) {
    const start = m.index
    const end = start + m[0].length
    const book = normalizeBookText(m[1])
    if (!(m[2] ? SHORT_FORMS : FULL_NAMES).has(book)) continue
    if (addresses.some(a => start < a.end && end > a.start)) continue
    const { groups, errors } = parseReferences(m[0], index)
    if (errors.length === 0 && groups.length > 0) found.push({ start, end, groups })
  }
  return found
}
