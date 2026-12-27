import type { ChapterRef } from './chapters'
import data from './harmony.json'
import { parseReferences, spanLabel } from './parser'
import type { VerseRef } from './pickerSelection'
import type { BibleIndex, DisplayColumns, DisplayGroup, RefGroup } from './types'

/** Chapter and verse of the first verse, then of the last. */
export type HarmonySpan = [number, number, number, number]

/** What one book tells of an event. */
export interface HarmonyAccount {
  bookId: number
  /** "Matthew 21:1-11, 14-17" */
  label: string
  /** How many verses it has. */
  verses: number
  spans: HarmonySpan[]
}

/** An event in the life of Christ, or a part of a long one. */
export interface HarmonyEntry {
  /** "72", "128a", or "54.2" for the second part of event 54. */
  id: string
  title: string
  part?: true
  /** In the order of the Bible. */
  accounts: HarmonyAccount[]
}

export interface HarmonyPeriod {
  title: string
  entries: HarmonyEntry[]
}

/** The life of Christ in A. T. Robertson's order. Made by `npm run import-harmony`. */
export const HARMONY = data as unknown as HarmonyPeriod[]

const ENTRIES = HARMONY.flatMap(p => p.entries)
const BY_ID = new Map(ENTRIES.map(e => [e.id, e]))

export const entryById = (id: string | null): HarmonyEntry | null => (id === null ? null : (BY_ID.get(id) ?? null))

const TAGS: Record<number, string> = { 40: 'Mt', 41: 'Mk', 42: 'Lk', 43: 'Jn', 44: 'Acts', 46: '1 Cor' }
/** Who tells it: "Mt Mk Lk Jn". */
export const accountTags = (e: HarmonyEntry): string => e.accounts.map(a => TAGS[a.bookId]).join(' ')

const at = (chapter: number, verse: number) => chapter * 1000 + verse

const touches = (e: HarmonyEntry, bookId: number, from: number, to: number) =>
  e.accounts.some(a => a.bookId === bookId && a.spans.some(([sc, sv, ec, ev]) => at(sc, sv) <= to && at(ec, ev) >= from))

/** The events, and parts, that tell something from a chapter. */
export const entriesForChapter = ({ bookId, chapter }: ChapterRef): HarmonyEntry[] =>
  ENTRIES.filter(e => touches(e, bookId, at(chapter, 0), at(chapter, 999)))

/** The event a verse belongs to: of several, the one that tells the least around it. */
export function entryForVerse({ bookId, chapter, verse }: VerseRef): HarmonyEntry | null {
  const v = at(chapter, verse)
  const size = (e: HarmonyEntry) => e.accounts.find(a => a.bookId === bookId)!.verses
  return ENTRIES.filter(e => touches(e, bookId, v, v)).reduce<HarmonyEntry | null>((best, e) => (best === null || size(e) < size(best) ? e : best), null)
}

/** The entries whose titles have every word, or that tell something from a reference such as "mk 6:41". */
export function searchHarmony(text: string, index: BibleIndex | null): HarmonyPeriod[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return HARMONY
  const refs = index && /\d/.test(text) ? parseReferences(text, index) : null
  const found = (e: HarmonyEntry) =>
    refs && refs.errors.length === 0 && refs.groups.length > 0
      ? refs.groups.some(g => touches(e, g.bookId, at(g.startChapter, g.startVerse), at(g.endChapter, g.endVerse)))
      : words.every(w => e.title.toLowerCase().includes(w))
  return HARMONY.map(p => ({ ...p, entries: p.entries.filter(found) })).filter(p => p.entries.length > 0)
}

/** The event after (1) or before (-1). From a part: the part beside it, and past the last or first of them the next or its own event. */
export function stepEntry(e: HarmonyEntry, dir: 1 | -1): HarmonyEntry | null {
  let i = ENTRIES.indexOf(e) + dir
  while (!e.part && ENTRIES[i]?.part) i += dir
  return ENTRIES[i] ?? null
}

/** Each account's passages, to load their verses with. */
export const accountPassages = (a: HarmonyAccount): RefGroup[] =>
  a.spans.map(([startChapter, startVerse, endChapter, endVerse]) => {
    const span = { bookId: a.bookId, startChapter, startVerse, endChapter, endVerse }
    return { ...span, label: spanLabel(span), whole: false, inputStart: 0, inputEnd: 0 }
  })

/** What is drawn side by side: some of an event's accounts, with their verses. */
export interface HarmonyColumns {
  passages: RefGroup[]
  groups: DisplayGroup[]
  columns: DisplayColumns
}

/** Picks the accounts to show out of all the event's verses (one group for each passage, in order). */
export function toColumns(e: HarmonyEntry, groups: DisplayGroup[], hidden: ReadonlySet<number>): HarmonyColumns {
  const out: HarmonyColumns = { passages: [], groups: [], columns: { title: e.title, accounts: [] } }
  let from = 0
  for (const a of e.accounts) {
    const own = groups.slice(from, from + a.spans.length)
    from += a.spans.length
    if (hidden.has(a.bookId)) continue
    out.passages.push(...accountPassages(a))
    out.groups.push(...own)
    out.columns.accounts.push({ label: a.label, count: a.spans.length })
  }
  return out
}

/** The groups under each account of the columns. */
export function columnGroups(groups: DisplayGroup[], columns: DisplayColumns): { label: string; groups: DisplayGroup[] }[] {
  let from = 0
  return columns.accounts.map(({ label, count }) => ({ label, groups: groups.slice(from, (from += count)) }))
}
