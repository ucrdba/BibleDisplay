import type { TopicPoint, TopicRun } from '../../../src/shared/topics'
import type { BibleIndex } from '../../../src/shared/types'

export interface TopicOptions {
  index: BibleIndex
  /** The key of the subject a "See" names in the same book, or null when there is none. */
  topic(name: string): string | null
  /** Called for each reference left as plain text. */
  onBadReference?(text: string, target: string): void
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }
export const unescape = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&\w+;/g, e => ENTITIES[e] ?? e)

/** Collects points; spaces are made single, and none are left at either end. */
export class PointWriter {
  private readonly points: TopicPoint[] = []

  start(under: boolean): void {
    this.points.push({ under, runs: [] })
  }

  add(run: TopicRun): void {
    const runs = this.points.at(-1)?.runs
    if (!runs) {
      if (typeof run === 'string' && run.trim() === '') return
      this.start(false)
      return this.add(run)
    }
    const last = runs.at(-1)
    if (typeof run === 'string' && typeof last === 'string') runs[runs.length - 1] = last + run
    else runs.push(run)
  }

  done(): TopicPoint[] {
    for (const p of this.points) {
      p.runs = p.runs.map(r => (typeof r === 'string' ? r.replace(/\s+/g, ' ') : r))
      if (typeof p.runs[0] === 'string') p.runs[0] = p.runs[0].trimStart()
      const end = p.runs.length - 1
      if (typeof p.runs[end] === 'string') p.runs[end] = (p.runs[end] as string).trimEnd()
      p.runs = p.runs.filter(r => r !== '')
    }
    return this.points.filter(p => p.runs.length > 0)
  }
}

/** What a point says, without its links. */
export const plainPoint = (p: TopicPoint): string => p.runs.map(r => (typeof r === 'string' ? r : r.text)).join('')
