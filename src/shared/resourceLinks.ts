import { BOOKS } from './books'
import type { ChapterRef } from './chapters'

/** A saved link to an online resource. A link that follows the passage has codes filled in for the current chapter. */
export interface ResourceLink {
  id: string
  name: string
  url: string
  follows: boolean
}

export type OpenLinkResult = { ok: true } | { ok: false; error: string }

export const MAX_LINKS = 20
export const MAX_LINK_NAME = 40
export const MAX_LINK_URL = 500

/** The chapter a link is tried with in Settings. */
export const SAMPLE_CHAPTER: ChapterRef = { bookId: 43, chapter: 3 }

export const DEFAULT_LINKS: readonly ResourceLink[] = [
  { id: 'guzik', name: 'Guzik (Enduring Word)', url: 'https://enduringword.com/bible-commentary/{enduringword}/', follows: true },
  {
    id: 'chuck-smith',
    name: 'Chuck Smith (Blue Letter Bible)',
    url: 'https://www.blueletterbible.org/Comm/smith_chuck/c2000_{c2000}.cfm',
    follows: true,
  },
]

export const LINK_CODES = ['chapter', 'chapter:3', 'book', 'Book', 'osis', 'enduringword', 'c2000'] as const

const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-')

/** Enduring Word's chapter pages: john-3, 1-corinthians-13, and Psalms as psalm-23. */
const enduringWord = (c: ChapterRef) => `${c.bookId === 19 ? 'psalm' : slug(BOOKS[c.bookId - 1].name)}-${c.chapter}`

/**
 * Blue Letter Bible's Chuck Smith C2000 pages (checked against its index on 2026-12-18): each book's code and the chapters
 * its pages start at. A page covers chapters up to the next one listed; "a" marks the first page of a split chapter.
 * Jonah is on Obadiah's page, Haggai on Zephaniah's and 3 John on 2 John's.
 */
const C2000: Record<number, [code: string, starts: string]> = {
  1: ['Gen', '1a 2 4 6 8 10 13 15 19 21 24 27 29 32 37 39 42 47'],
  2: ['Exd', '1 6 11 13 16 19 21 23 26 30 33 35'],
  3: ['Lev', '1 11 16 21 25'],
  4: ['Num', '1 11 21 29'],
  5: ['Deu', '1 5 9 17 21 26 30'],
  6: ['Jos', '1 9 17'],
  7: ['Jdg', '1 8 15 17'],
  8: ['Rth', '1'],
  9: ['1Sa', '1 11 17 26'],
  10: ['2Sa', '1 8 17'],
  11: ['1Ki', '1 5 9 17'],
  12: ['2Ki', '1 5 9 17'],
  13: ['1Ch', '1 12 20'],
  14: ['2Ch', '1 10 14 19 28'],
  15: ['Ezr', '1'],
  16: ['Neh', '1 8'],
  17: ['Est', '1'],
  18: ['Job', '1 5 11 21 31 38'],
  19: ['Psa', '1 16 20 31 41 47 51 61 71 81 91 101 107 117 120 136'],
  20: ['Pro', '1 6 11 16 21 26'],
  21: ['Ecc', '1 7'],
  22: ['Sgs', '1'],
  23: ['Isa', '1 6 11 16 21 26 31 36 41 43 46 48 51 53 56 61 63'],
  24: ['Jer', '1 3 6 11 16 21 23 26 28 31 36 41 46 50'],
  25: ['Lam', '1'],
  26: ['Eze', '1 6 11 16 21 26 31 36 40'],
  27: ['Dan', '1 5 9 11'],
  28: ['Hsa', '1 5 10'],
  29: ['Joe', '1 3'],
  30: ['Amo', '1 6'],
  31: ['Oba', '1'],
  32: ['Oba', '1'],
  33: ['Mic', '1'],
  34: ['Nah', '1'],
  35: ['Hab', '1'],
  36: ['Zep', '1'],
  37: ['Zep', '1'],
  38: ['Zec', '1 6 11 13'],
  39: ['Mal', '1'],
  40: ['Mat', '1 5 6 7 8 10 12 13 14 16 17 18 20 23 25 27'],
  41: ['Mar', '1 2 4 6 8 10 12 13 14 15'],
  42: ['Luk', '1 2 3 5 7 9 11 12 14 16 18 19 20 22 23'],
  43: ['Jhn', '1 3 5 6 7 9 11 13 15 16 18 20'],
  44: ['Act', '1 3 5 7 9 10 12 14 16 17 18 20 22 24 26 28'],
  45: ['Rom', '1 3 5 7 8 9 11 13 15'],
  46: ['1Cr', '1 3 5 7 9 11 12 13 14 15'],
  47: ['2Cr', '1 3 5 6 7 9 11'],
  48: ['Gal', '1 3 4 5'],
  49: ['Eph', '1 2a 3 4 5'],
  50: ['Phl', '1 2 3'],
  51: ['Col', '1 2'],
  52: ['1Th', '1 4'],
  53: ['2Th', '1'],
  54: ['1Ti', '1 3 5'],
  55: ['2Ti', '1 3'],
  56: ['Tts', '1'],
  57: ['Phm', '1'],
  58: ['Hbr', '1 3 5 7 9 11 12'],
  59: ['Jam', '1 3'],
  60: ['1Pe', '1 3'],
  61: ['2Pe', '1'],
  62: ['1Jo', '1 2 4 5'],
  63: ['2Jo', '1'],
  64: ['2Jo', '1'],
  65: ['Jud', '1'],
  66: ['Rev', '1 2 4 7 10 13 16 17 19 21'],
}

function c2000(c: ChapterRef): string {
  const [code, starts] = C2000[c.bookId]
  const pages = starts.split(' ')
  const page = [...pages].reverse().find(p => parseInt(p, 10) <= c.chapter) ?? pages[0]
  return `${code}/${code}_${page.replace(/^\d+/, n => n.padStart(3, '0'))}`
}

export const isWebAddress = (url: string) => /^https?:\/\/[^\s/?#]+/i.test(url.trim())

/** The address a link opens for a chapter: a fixed link's address as typed, or a following link's with its codes filled in. */
export function fillLink(link: Pick<ResourceLink, 'url' | 'follows'>, c: ChapterRef): string {
  const url = link.url.trim()
  if (!link.follows) return url
  const book = BOOKS[c.bookId - 1]
  const values: Record<string, string> = {
    chapter: String(c.chapter),
    'chapter:3': String(c.chapter).padStart(3, '0'),
    book: slug(book.name),
    Book: encodeURIComponent(book.name),
    osis: book.osis,
    enduringword: enduringWord(c),
    c2000: c2000(c),
  }
  return url.replace(/\{([^{}]+)\}/g, (whole, code: string) => values[code] ?? whole)
}

/** Codes in an address this app does not fill in. */
export function unknownCodes(url: string): string[] {
  return [...url.matchAll(/\{([^{}]+)\}/g)].map(m => m[1]).filter(code => !(LINK_CODES as readonly string[]).includes(code))
}

/** Why a link cannot be saved, or null. */
export function linkProblem(link: Pick<ResourceLink, 'name' | 'url'>): string | null {
  const name = link.name.trim()
  const url = link.url.trim()
  if (name === '') return 'Give the link a name.'
  if (name.length > MAX_LINK_NAME) return `A name can be up to ${MAX_LINK_NAME} characters.`
  if (!isWebAddress(url)) return 'The address must start with http:// or https://'
  if (url.length > MAX_LINK_URL) return `An address can be up to ${MAX_LINK_URL} characters.`
  return null
}

const ID = /^[\w-]{1,64}$/

/** Saved links read back: good ones only (trimmed, ids unique), at most MAX_LINKS; anything but a list is no links. */
export function normalizeLinks(raw: unknown): ResourceLink[] {
  if (!Array.isArray(raw)) return []
  const out: ResourceLink[] = []
  const ids = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const r = item as Record<string, unknown>
    if (typeof r.id !== 'string' || !ID.test(r.id) || ids.has(r.id)) continue
    if (typeof r.name !== 'string' || typeof r.url !== 'string') continue
    const link = { id: r.id, name: r.name.trim(), url: r.url.trim(), follows: r.follows === true }
    if (linkProblem(link)) continue
    ids.add(link.id)
    out.push(link)
    if (out.length === MAX_LINKS) break
  }
  return out
}

/** A chapter sent over IPC: a real book and one of its chapters, or null. */
export function toChapterRef(raw: unknown): ChapterRef | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { bookId, chapter } = raw as Record<string, unknown>
  if (typeof bookId !== 'number' || !Number.isInteger(bookId) || bookId < 1 || bookId > BOOKS.length) return null
  if (typeof chapter !== 'number' || !Number.isInteger(chapter) || chapter < 1 || chapter > BOOKS[bookId - 1].chapters) return null
  return { bookId, chapter }
}

let made = 0
/** An id for a new link. */
export function newLinkId(): string {
  made += 1
  return `link-${Date.now().toString(36)}-${made}`
}
