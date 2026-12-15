import { BOOKS } from '../../../src/shared/books'
import { MAP_CREDIT, validMapEntry, type ChapterTag, type MapEntry, type MapPeriod, type MapSource } from '../../../src/shared/maps'

export type SourceTag = [book: string, from: number, to: number, weight: 1 | 2]

/** One map in data/maps/maps.json. */
export interface SourceMap {
  id: string
  /** The file's name on Wikimedia Commons, without "File:". */
  file: string
  title: string
  source: MapSource
  period: MapPeriod
  /** The license Commons states for the file; import-maps stops if it differs. */
  license: string
  tags: SourceTag[]
}

export const EXPECTED_LICENSE: Record<MapSource, string> = { biblica: 'CC BY-SA 4.0', smith1915: 'Public domain' }

function toTag([book, from, to, weight]: SourceTag): ChapterTag | null {
  const found = BOOKS.find(b => b.name === book)
  return found ? { bookId: found.id, from, to, weight } : null
}

/** The catalog entry for a map, given its shipped picture's size; null if anything in it is wrong. */
export function toEntry(src: SourceMap, size: { width: number; height: number }): MapEntry | null {
  const tags = src.tags.map(toTag)
  if (tags.some(t => t === null)) return null
  return validMapEntry({
    id: src.id,
    title: src.title,
    source: src.source,
    period: src.period,
    credit: MAP_CREDIT[src.source],
    width: size.width,
    height: size.height,
    chapters: tags,
  })
}

/** Everything wrong with the hand-written list, one message each; [] when it is fine. */
export function checkSourceList(list: SourceMap[]): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const files = new Set<string>()
  for (const m of list) {
    if (m.license !== EXPECTED_LICENSE[m.source]) problems.push(`${m.id}: the license should be ${EXPECTED_LICENSE[m.source]}`)
    if (!toEntry(m, { width: 1, height: 1 })) problems.push(`${m.id}: bad title, period or chapter tags`)
    if (ids.has(m.id)) problems.push(`${m.id}: the id is used twice`)
    if (files.has(m.file)) problems.push(`${m.id}: the file is used twice`)
    ids.add(m.id)
    files.add(m.file)
  }
  return problems
}

/** Width and height from a baseline or progressive JPEG's frame header, or null if it is not a JPEG. */
export function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null
    const marker = buf[i + 1]
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
    i += 2 + buf.readUInt16BE(i + 2)
  }
  return null
}
