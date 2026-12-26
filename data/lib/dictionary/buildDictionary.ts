import Database from 'better-sqlite3'
import { createIndex } from '../../../src/shared/bibleIndex'
import { dictionaryKey, type DictionaryRow, type DictionaryWork } from '../../../src/shared/dictionary'
import type { VerseCounts } from '../../../src/shared/types'
import { verseChecksum } from '../strongs/buildStrongs'
import { articleBlocks, plainText } from './articleText'
import { otherKeys, titleCase } from './headings'
import { DictionaryBuildError, readLexicon, type LexiconEntry } from './swordLexicon'

export interface DictionarySources {
  /** CrossWire's zips of the modules (packages/rawzip). */
  easton: Uint8Array
  smith: Uint8Array
  hitchcock: Uint8Array
}

export interface DictionaryReport {
  work: DictionaryWork
  articles: number
  /** References whose text and target disagree, or that are not in the Bible: left as plain text. */
  badReferences: string[]
}

const SCHEMA = `
DROP TABLE IF EXISTS dictionary;
DROP TABLE IF EXISTS dictionary_keys;
CREATE TABLE dictionary (
  work TEXT NOT NULL, heading TEXT NOT NULL,
  body TEXT NOT NULL,
  meaning TEXT
);
CREATE UNIQUE INDEX dictionary_heading ON dictionary (work, heading);
CREATE TABLE dictionary_keys (key TEXT NOT NULL, work TEXT NOT NULL, heading TEXT NOT NULL, rank INTEGER NOT NULL);
`

/** Entries by key. A few headings are there twice: the same text once, different texts one after the other. */
function byKey(entries: LexiconEntry[]): Map<string, { heading: string; texts: string[] }> {
  const out = new Map<string, { heading: string; texts: string[] }>()
  for (const e of entries) {
    const key = dictionaryKey(e.key)
    if (!key) throw new DictionaryBuildError(`An article has no heading: ${e.text.slice(0, 40)}`)
    const had = out.get(key)
    if (!had) out.set(key, { heading: e.key, texts: [e.text] })
    else if (!had.texts.includes(e.text)) had.texts.push(e.text)
  }
  return out
}

/** Replaces the dictionary tables in the Bible database. Anything wrong stops it with nothing changed. */
export function buildDictionary(dbPath: string, zips: DictionarySources): DictionaryReport[] {
  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const counts: VerseCounts = {}
    for (const [b, c, n] of db.prepare('SELECT book_id, chapter, max(verse) FROM verses GROUP BY book_id, chapter').raw().all() as number[][]) {
      ;(counts[b] ??= [])[c - 1] = n
    }
    const index = createIndex(counts)
    const plain = (texts: string[]) => texts.map(t => plainText(articleBlocks(t, { index, article: () => null })).replace(/[;\s]+$/, '')).join('; ')

    const meanings = new Map([...byKey(readLexicon(zips.hitchcock))].map(([key, e]) => [key, plain(e.texts)]))
    const articles: [work: DictionaryWork, heading: string, body: string, meaning: string | null][] = []
    const rows: DictionaryRow[] = []
    const reports: DictionaryReport[] = []

    for (const work of ['easton', 'smith'] as const) {
      const entries = byKey(readLexicon(zips[work]))
      /** Every key that finds an article, and that article's own key. */
      const found = new Map([...entries.keys()].map(k => [k, k]))
      for (const [key, e] of entries) for (const k of otherKeys(e.heading)) if (!found.has(k)) found.set(k, key)
      const badReferences: string[] = []
      for (const [key, e] of entries) {
        const heading = titleCase(e.heading)
        const others = otherKeys(e.heading)
        const blocks = e.texts.flatMap(t =>
          articleBlocks(t, {
            index,
            article: name => found.get(dictionaryKey(name)) ?? null,
            onBadReference: (text, target) => badReferences.push(`${heading}: "${text}" is ${target}`),
          }),
        )
        if (blocks.length === 0) throw new DictionaryBuildError(`${work}'s article ${heading} is empty`)
        // "Abia, or Abijah" has the meaning of either name; "Abel, Stone of" not that of Abel.
        const names = /\bor\b/i.test(e.heading) ? [key, ...others] : [key]
        const meaning = names.map(n => meanings.get(n)).find(Boolean) ?? null
        articles.push([work, heading, JSON.stringify(blocks), meaning])
        rows.push([key, work, heading, 0], ...others.map((k): DictionaryRow => [k, work, heading, 1]))
      }
      reports.push({ work, articles: entries.size, badReferences })
    }

    db.transaction(() => {
      db.exec(SCHEMA)
      const article = db.prepare('INSERT INTO dictionary VALUES (?, ?, ?, ?)')
      for (const a of articles) article.run(...a)
      const key = db.prepare('INSERT INTO dictionary_keys VALUES (?, ?, ?, ?)')
      for (const r of rows) key.run(...r)
    })()
    db.exec('VACUUM')
    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new DictionaryBuildError('The verse text changed during the import')
    return reports
  } finally {
    db.close()
  }
}
