import { BOOKS } from './books'
import type { ChapterRef } from './chapters'

export const MAP_PERIODS = [
  'Patriarchs and Exodus',
  'Tribes and Judges',
  'Kings and Prophets',
  'Empires and Exile',
  'Life of Jesus',
  'Acts and the Letters',
  'The Holy Land',
] as const
export type MapPeriod = (typeof MAP_PERIODS)[number]

export const MAP_SOURCES = ['biblica', 'smith1915'] as const
export type MapSource = (typeof MAP_SOURCES)[number]

export const MAP_SOURCE_LABEL: Record<MapSource, string> = { biblica: 'Biblica', smith1915: 'Smith 1915' }

export const MAP_CREDIT: Record<MapSource, string> = {
  biblica: 'Map: Biblica, Inc., open.bible, CC BY-SA 4.0',
  smith1915: 'Map: G. A. Smith and J. G. Bartholomew, Atlas of the Historical Geography of the Holy Land, 1915',
}

/** Chapters a map covers. Weight 1: the map is about them; 2: they are one part of a broader map. */
export interface ChapterTag {
  bookId: number
  from: number
  to: number
  weight: 1 | 2
}

export interface MapEntry {
  id: string
  title: string
  source: MapSource
  period: MapPeriod
  credit: string
  /** Size of the shipped picture in pixels. */
  width: number
  height: number
  chapters: ChapterTag[]
}

export interface MapCatalog {
  version: 1
  maps: MapEntry[]
}

/** The part of a map being looked at: its centre, width and height, as fractions of the map's width and height. */
export interface MapView {
  cx: number
  cy: number
  w: number
  h: number
}

/** What the display needs to draw a map. */
export interface DisplayMap {
  id: string
  title: string
  credit: string
  width: number
  height: number
  view: MapView
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0

export function validTag(raw: unknown): ChapterTag | null {
  if (!isObj(raw)) return null
  const { bookId, from, to, weight } = raw
  const book = BOOKS.find(b => b.id === bookId)
  if (!book || !posInt(from) || !posInt(to) || from > to || to > book.chapters) return null
  if (weight !== 1 && weight !== 2) return null
  return { bookId: book.id, from, to, weight }
}

export function validMapEntry(raw: unknown): MapEntry | null {
  if (!isObj(raw)) return null
  const { id, title, source, period, credit, width, height, chapters } = raw
  if (typeof id !== 'string' || !ID.test(id)) return null
  if (typeof title !== 'string' || title.trim() === '') return null
  if (!MAP_SOURCES.includes(source as MapSource) || !MAP_PERIODS.includes(period as MapPeriod)) return null
  if (typeof credit !== 'string' || credit === '' || !posInt(width) || !posInt(height) || !Array.isArray(chapters)) return null
  const tags = chapters.map(validTag)
  if (tags.some(t => t === null)) return null
  return {
    id,
    title,
    source: source as MapSource,
    period: period as MapPeriod,
    credit,
    width,
    height,
    chapters: tags as ChapterTag[],
  }
}

/** The usable maps in a loaded catalog: bad entries and repeated ids are left out. */
export function validateCatalog(raw: unknown): MapEntry[] {
  const list = isObj(raw) && raw.version === 1 && Array.isArray(raw.maps) ? raw.maps : []
  const seen = new Set<string>()
  const out: MapEntry[] = []
  for (const item of list) {
    const entry = validMapEntry(item)
    if (!entry || seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

/** The maps tagged with a chapter, closest first: by weight, then by catalog order. */
export function mapsForChapter(maps: MapEntry[], c: ChapterRef): MapEntry[] {
  const scored = maps.flatMap((m, i) => {
    const weights = m.chapters.filter(t => t.bookId === c.bookId && t.from <= c.chapter && c.chapter <= t.to).map(t => t.weight)
    return weights.length > 0 ? [{ m, i, w: Math.min(...weights) }] : []
  })
  return scored.sort((a, b) => a.w - b.w || a.i - b.i).map(s => s.m)
}

/** Maps whose titles contain every typed word, ignoring case. */
export function filterMaps(maps: MapEntry[], text: string): MapEntry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return maps.filter(m => {
    const title = m.title.toLowerCase()
    return words.every(w => title.includes(w))
  })
}

export function groupByPeriod(maps: MapEntry[]): { period: MapPeriod; maps: MapEntry[] }[] {
  return MAP_PERIODS.map(period => ({ period, maps: maps.filter(m => m.period === period) })).filter(g => g.maps.length > 0)
}

/** The address a map's picture is served at (see main/mapCatalog). */
export const mapUrl = (id: string) => `bible-map://${id}/`

export const toDisplayMap = (m: MapEntry, view: MapView): DisplayMap => ({
  id: m.id,
  title: m.title,
  credit: m.credit,
  width: m.width,
  height: m.height,
  view,
})
