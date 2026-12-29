import { existsSync } from 'node:fs'
import { TopicsDb } from '../../../src/main/topicsDb'
import type { VerseRef } from '../../../src/shared/pickerSelection'
import { refsOf, type TopicWork } from '../../../src/shared/topics'
import { plainPoint } from './pointText'

export interface TopicExpectations {
  minSubjects: Record<TopicWork, number>
  /** A subject, words one of its points has, and a reference that point has. */
  samples: { work: TopicWork; heading: string; contains: string; refs: string }[]
  /** A verse, and a subject that must cite it. */
  cited: { verse: VerseRef; work: TopicWork; heading: string }[]
}

export const TOPIC_EXPECTATIONS: TopicExpectations = {
  minSubjects: { nave: 5_300, torrey: 620 },
  samples: [
    { work: 'torrey', heading: 'Prayer', contains: 'God hears', refs: 'Psa 65:2' },
    { work: 'nave', heading: 'Demas', contains: 'A companion of Paul', refs: 'Phm 1:24' },
    { work: 'nave', heading: 'Abdon', contains: 'A judge of Israel', refs: 'Jdg 12:13-15' },
  ],
  cited: [
    { verse: { bookId: 43, chapter: 3, verse: 16 }, work: 'nave', heading: 'Salvation' },
    { verse: { bookId: 43, chapter: 3, verse: 16 }, work: 'torrey', heading: 'Love of God, the' },
  ],
}

/** What is wrong with the topics file; empty when nothing is. */
export function checkTopics(path: string, expect: TopicExpectations = TOPIC_EXPECTATIONS): string[] {
  const db = existsSync(path) ? TopicsDb.open(path) : null
  if (!db) return ['There is no topics file this version can read. Run: npm run import-topics']
  try {
    const problems: string[] = []
    const rows = db.rows()
    for (const [work, least] of Object.entries(expect.minSubjects)) {
      const n = rows.filter(r => r[1] === work && r[3] === 0).length
      if (n < least) problems.push(`Only ${n} ${work} subjects; expected at least ${least}.`)
    }
    for (const s of expect.samples) {
      const point = db.topic(s.work, s.heading)?.find(p => plainPoint(p).includes(s.contains))
      if (!point || !refsOf(point).includes(s.refs)) problems.push(`${s.work}'s ${s.heading} should have "${s.contains}" with ${s.refs}.`)
    }
    for (const c of expect.cited) {
      if (!db.forVerse(c.verse).some(t => t.work === c.work && t.heading === c.heading)) {
        problems.push(`${c.work}'s ${c.heading} should cite ${c.verse.bookId}.${c.verse.chapter}.${c.verse.verse}.`)
      }
    }
    return problems
  } finally {
    db.close()
  }
}
