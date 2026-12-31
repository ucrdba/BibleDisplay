import { parseReferences } from './parser'
import type { BibleIndex } from './types'

/** The most lines Recent keeps. */
export const RECENT_LIMIT = 50

/** Recent as a file: one line per entry, in the order shown. Lesson's Open… reads it too. */
export const recentFileText = (items: string[]): string => items.map(i => `${i}\r\n`).join('')

/** A file the user picked, as main read it. */
export type RecentFileResult = { kind: 'ok'; fileName: string; text: string } | { kind: 'canceled' } | { kind: 'error'; message: string }

export interface RecentFile {
  /** At most RECENT_LIMIT, each once, in the file's order. */
  items: string[]
  /** Entries left out because Recent was full. */
  over: number
  /** Lines without a verse. */
  unreadable: number
}

/** The lines of a file that show verses. A lesson's title, notes and # lines are passed over. */
export function readRecentFile(text: string, index: BibleIndex): RecentFile {
  const items = new Set<string>()
  let unreadable = 0
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim()
    if (!line || /^([#>]|lesson:)/i.test(line)) continue
    if (parseReferences(line, index).groups.length > 0) items.add(line)
    else unreadable++
  }
  const all = [...items]
  return { items: all.slice(0, RECENT_LIMIT), over: Math.max(0, all.length - RECENT_LIMIT), unreadable }
}
