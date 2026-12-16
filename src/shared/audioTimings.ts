import { NOT_RECORDED } from './audio'
import { BOOKS } from './books'

/** One LibriVox file: several chapters read one after another. */
export interface LibrivoxFile {
  name: string
  size: number
  /** LibriVox's section title, e.g. "Genesis Ch. 1 - 14". */
  title: string
  /** The chapters it holds, in order, as chapter keys. */
  chapters: string[]
}

export interface LibrivoxList {
  /** The Internet Archive item the files are downloaded from. */
  item: string
  files: LibrivoxFile[]
}

/** Where a chapter (or the part of one in this file) is, in seconds. */
export interface TimingPart {
  file: string
  start: number
  end: number
}

export interface TimingTable {
  source: string
  chapters: Record<string, TimingPart[]>
}

export const TIMING_SOURCE = 'librivox-10501'
/**
 * Chapters that run across two files. None do: the titles of two files name a chapter that the file before holds
 * whole (see data/lib/audio/sections.ts). The app still plays a chapter in two parts if one ever does.
 */
export const SPLIT_CHAPTERS: string[] = []
const FILE_NAME = /^bible_\d{3}_kjv_64kb\.mp3$/

export const allChapterKeys = (): string[] =>
  BOOKS.flatMap(b => Array.from({ length: b.chapters }, (_, i) => `${b.osis} ${i + 1}`))

/** The chapters the LibriVox reading has, in Bible order. */
const recordedChapterKeys = (): string[] => allChapterKeys().filter(k => !NOT_RECORDED.includes(k))

/**
 * Problems with the file list; [] when every chapter the reading has is in exactly one file, or two for the split
 * ones.
 */
export function checkLibrivoxList(list: LibrivoxList): string[] {
  const problems: string[] = []
  const all = recordedChapterKeys()
  const known = new Set(allChapterKeys())
  const seen: string[] = []
  list.files.forEach((f, i) => {
    if (!FILE_NAME.test(f.name)) problems.push(`${f.name}: not a LibriVox file name`)
    if (!Number.isInteger(f.size) || f.size <= 0) problems.push(`${f.name}: bad size ${f.size}`)
    if (f.chapters.length === 0) problems.push(`${f.name}: no chapters`)
    f.chapters.forEach((key, n) => {
      if (!known.has(key)) problems.push(`${f.name}: unknown chapter ${key}`)
      if (NOT_RECORDED.includes(key)) {
        problems.push(`${f.name}: lists ${key}, which is not in the recording`)
        return
      }
      // A chapter carried over from the previous file is listed again; count it once.
      const carried = n === 0 && i > 0 && list.files[i - 1].chapters.at(-1) === key
      if (carried && !SPLIT_CHAPTERS.includes(key)) problems.push(`${key}: split across files, which is not expected`)
      if (!carried) seen.push(key)
    })
  })
  const wanted = all.join('|')
  if (seen.join('|') !== wanted) {
    const have = new Set(seen)
    for (const key of all) if (!have.has(key)) problems.push(`${key}: in no file`)
    const counted = new Map<string, number>()
    for (const key of seen) counted.set(key, (counted.get(key) ?? 0) + 1)
    for (const [key, n] of counted) if (n > 1) problems.push(`${key}: in more than one file`)
    if (problems.length === 0) problems.push('The chapters are not in Bible order')
  }
  return problems
}

/** Problems with the timing table against the file list; [] when it can be shipped. */
export function checkTimings(table: TimingTable, list: LibrivoxList): string[] {
  const problems: string[] = []
  if (table.source !== TIMING_SOURCE) problems.push(`source is "${table.source}", expected "${TIMING_SOURCE}"`)
  const files = new Map(list.files.map(f => [f.name, f]))
  const byFile = new Map<string, { key: string; part: TimingPart }[]>()
  for (const key of NOT_RECORDED) if (key in table.chapters) problems.push(`${key}: has timings, but it is not in the recording`)
  for (const key of recordedChapterKeys()) {
    const parts = table.chapters[key]
    if (!Array.isArray(parts) || parts.length === 0) {
      problems.push(`${key}: missing`)
      continue
    }
    const want = SPLIT_CHAPTERS.includes(key) ? 2 : 1
    if (parts.length !== want) problems.push(`${key}: has ${parts.length} parts, expected ${want}`)
    for (const part of parts) {
      if (!files.has(part.file)) problems.push(`${key}: unknown file ${part.file}`)
      if (!Number.isFinite(part.start) || !Number.isFinite(part.end) || part.start < 0 || part.end <= part.start) {
        problems.push(`${key}: bad times ${part.start}–${part.end}`)
      }
      const inFile = byFile.get(part.file) ?? []
      inFile.push({ key, part })
      byFile.set(part.file, inFile)
    }
  }
  for (const f of list.files) {
    const found = (byFile.get(f.name) ?? []).sort((a, b) => a.part.start - b.part.start)
    const order = found.map(x => x.key)
    if (order.join('|') !== f.chapters.join('|')) {
      problems.push(`${f.name}: chapters ${order.join(', ') || 'none'} do not match ${f.chapters.join(', ')}`)
    }
    for (let i = 1; i < found.length; i++) {
      const { key, part } = found[i]
      const before = found[i - 1]
      if (part.start < before.part.end - 0.001) problems.push(`${key}: overlaps ${before.key} in ${f.name}`)
      else if (part.start > before.part.end + 0.05) {
        problems.push(`${key}: starts at ${part.start}, but ${before.key} ends at ${before.part.end} in ${f.name}`)
      }
    }
  }
  return problems
}
