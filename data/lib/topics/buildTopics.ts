import Database from 'better-sqlite3'
import { renameSync, rmSync } from 'node:fs'
import { createIndex } from '../../../src/shared/bibleIndex'
import { dictionaryKey } from '../../../src/shared/dictionary'
import { parseReferences } from '../../../src/shared/parser'
import { refsOf, type TopicPoint, type TopicRow, type TopicWork } from '../../../src/shared/topics'
import type { BibleIndex, VerseCounts } from '../../../src/shared/types'
import { otherKeys, titleCase } from '../dictionary/headings'
import { DictionaryBuildError, readLexicon, type LexiconEntry } from '../dictionary/swordLexicon'
import { navePoints } from './naveTopic'
import { torreyPoints } from './torreyTopic'

export interface TopicSources {
  /** CrossWire's zips of the modules (packages/rawzip). */
  nave: Uint8Array
  torrey: Uint8Array
}
export interface TopicReport {
  work: TopicWork
  subjects: number
  points: number
  references: number
  badReferences: string[]
}

/** The kind of file this version of the app can read. */
export const TOPICS_FORMAT = '1'

const SCHEMA = `
CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE topics (id INTEGER PRIMARY KEY, work TEXT NOT NULL, heading TEXT NOT NULL, body TEXT NOT NULL);
CREATE UNIQUE INDEX topics_heading ON topics (work, heading);
CREATE TABLE topic_keys (key TEXT NOT NULL, work TEXT NOT NULL, heading TEXT NOT NULL, rank INTEGER NOT NULL);
CREATE TABLE cites (verse INTEGER NOT NULL, topic_id INTEGER NOT NULL, point INTEGER NOT NULL, span INTEGER NOT NULL, PRIMARY KEY (verse, topic_id)) WITHOUT ROWID;
`

const READERS = { nave: navePoints, torrey: torreyPoints }

/** Entries by key. Two with one name become one subject, the longer first. */
function byKey(entries: LexiconEntry[]): Map<string, { heading: string; texts: string[] }> {
  const out = new Map<string, { heading: string; texts: string[] }>()
  for (const e of entries) {
    const key = dictionaryKey(e.key)
    if (!key) throw new DictionaryBuildError(`A subject has no name: ${e.text.slice(0, 40)}`)
    const had = out.get(key)
    if (!had) out.set(key, { heading: e.key, texts: [e.text] })
    else if (!had.texts.includes(e.text)) had.texts.push(e.text)
  }
  for (const e of out.values()) e.texts.sort((a, b) => b.length - a.length)
  return out
}

/** Each verse a subject cites, with its first point there and its shortest passage. Whole chapters, and passages over chapters, do not count. */
function citesOf(points: TopicPoint[], index: BibleIndex): Map<number, { point: number; span: number }> {
  const out = new Map<number, { point: number; span: number }>()
  points.forEach((p, point) => {
    for (const refs of refsOf(p)) {
      for (const g of parseReferences(refs, index).groups) {
        if (g.whole || g.startChapter !== g.endChapter) continue
        const span = g.endVerse - g.startVerse + 1
        for (let v = g.startVerse; v <= g.endVerse; v++) {
          const verse = g.bookId * 1_000_000 + g.startChapter * 1000 + v
          const had = out.get(verse)
          if (!had) out.set(verse, { point, span })
          else had.span = Math.min(had.span, span)
        }
      }
    }
  })
  return out
}

function countVerses(biblePath: string): VerseCounts {
  const db = new Database(biblePath, { readonly: true, fileMustExist: true })
  try {
    const counts: VerseCounts = {}
    for (const [b, c, n] of db.prepare('SELECT book_id, chapter, max(verse) FROM verses GROUP BY book_id, chapter').raw().all() as number[][]) {
      ;(counts[b] ??= [])[c - 1] = n
    }
    return counts
  } finally {
    db.close()
  }
}

/** Writes the topics file. It takes its place only when complete; the Bible database is only read. */
export function buildTopics(biblePath: string, outPath: string, zips: TopicSources): TopicReport[] {
  const index = createIndex(countVerses(biblePath))
  const temporary = `${outPath}.new`
  rmSync(temporary, { force: true })
  const reports: TopicReport[] = []
  const db = new Database(temporary)
  try {
    db.exec(SCHEMA)
    db.transaction(() => {
      db.prepare('INSERT INTO about VALUES (?, ?)').run('format', TOPICS_FORMAT)
      const topic = db.prepare('INSERT INTO topics (work, heading, body) VALUES (?, ?, ?)')
      const keyRow = db.prepare('INSERT INTO topic_keys VALUES (?, ?, ?, ?)')
      const cite = db.prepare('INSERT INTO cites VALUES (?, ?, ?, ?)')
      for (const work of ['nave', 'torrey'] as const) {
        const entries = byKey(readLexicon(zips[work]))
        /** Every key that finds a subject, and that subject's own key. */
        const found = new Map([...entries.keys()].map(k => [k, k]))
        for (const [key, e] of entries) for (const k of otherKeys(e.heading)) if (!found.has(k)) found.set(k, key)
        const report: TopicReport = { work, subjects: entries.size, points: 0, references: 0, badReferences: [] }
        for (const [key, e] of entries) {
          const heading = titleCase(e.heading)
          const points = e.texts.flatMap(t =>
            READERS[work](t, {
              index,
              topic: name => found.get(dictionaryKey(name)) ?? null,
              onBadReference: (text, target) => report.badReferences.push(`${heading}: "${text}" (${target})`),
            }),
          )
          if (points.length === 0) throw new DictionaryBuildError(`${work}'s subject ${heading} is empty`)
          const id = topic.run(work, heading, JSON.stringify(points)).lastInsertRowid
          const rows: TopicRow[] = [[key, work, heading, 0], ...otherKeys(e.heading).map((k): TopicRow => [k, work, heading, 1])]
          for (const r of rows) keyRow.run(...r)
          for (const [verse, c] of citesOf(points, index)) cite.run(verse, id, c.point, c.span)
          report.points += points.length
          report.references += points.reduce((n, p) => n + refsOf(p).length, 0)
        }
        reports.push(report)
      }
    })()
    db.exec('VACUUM')
    db.close()
    renameSync(temporary, outPath)
    return reports
  } catch (e) {
    db.close()
    rmSync(temporary, { force: true })
    throw e
  }
}
