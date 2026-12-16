import Database from 'better-sqlite3'
import { BOOKS } from '../../../src/shared/books'
import { verseChecksum } from '../strongs/buildStrongs'

export interface Point {
  book: number
  chapter: number
  verse: number
}

export interface CrossRefRow {
  from: Point
  to: Point
  toEnd: Point
  votes: number
}

export type LineResult = { kind: 'row'; row: CrossRefRow } | { kind: 'skip'; reason: 'votes' | 'books' } | { kind: 'unreadable' }

export interface CrossRefReport {
  /** Lines after the header, blank lines not counted. */
  read: number
  kept: number
  unreadable: number
  noVotes: number
  crossBook: number
  notInKjv: number
  selfRefs: number
  duplicates: number
}

export class CrossRefBuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CrossRefBuildError'
  }
}

export const MAX_UNREADABLE = 10

const BOOK_IDS = new Map(BOOKS.map(b => [b.osis, b.id]))
const VERSE_RE = /^(\w+)\.(\d+)\.(\d+)$/

function parseVerse(s: string): Point | null {
  const m = VERSE_RE.exec(s)
  const book = m ? BOOK_IDS.get(m[1]) : undefined
  if (!m || book === undefined) return null
  const chapter = Number(m[2])
  const verse = Number(m[3])
  return chapter >= 1 && verse >= 1 ? { book, chapter, verse } : null
}

const order = (p: Point) => p.chapter * 1000 + p.verse

/** One line of OpenBible's cross_references.txt (not the header). */
export function parseCrossRefLine(line: string): LineResult {
  const fields = line.split('\t')
  if (fields.length !== 3 || !/^-?\d+$/.test(fields[2].trim())) return { kind: 'unreadable' }
  const from = parseVerse(fields[0].trim())
  const [startText, endText, extra] = fields[1].trim().split('-')
  const to = parseVerse(startText)
  const toEnd = endText === undefined ? to : parseVerse(endText)
  if (!from || !to || !toEnd || extra !== undefined) return { kind: 'unreadable' }
  const votes = Number(fields[2].trim())
  if (toEnd.book !== to.book) return { kind: 'skip', reason: 'books' }
  if (order(toEnd) < order(to)) return { kind: 'unreadable' }
  if (votes <= 0) return { kind: 'skip', reason: 'votes' }
  return { kind: 'row', row: { from, to, toEnd, votes } }
}

const SCHEMA = `
DROP TABLE IF EXISTS cross_refs;
CREATE TABLE cross_refs (
  from_book INTEGER NOT NULL, from_chapter INTEGER NOT NULL, from_verse INTEGER NOT NULL,
  to_book INTEGER NOT NULL, to_chapter INTEGER NOT NULL, to_verse INTEGER NOT NULL,
  to_end_chapter INTEGER NOT NULL, to_end_verse INTEGER NOT NULL,
  votes INTEGER NOT NULL
);
CREATE INDEX cross_refs_from ON cross_refs (from_book, from_chapter, from_verse);
`

const key = (p: Point) => `${p.book}.${p.chapter}.${p.verse}`

/** Replaces the cross_refs table in the Bible database with the references in `text`. */
export function buildCrossRefs(dbPath: string, text: string): CrossRefReport {
  const report: CrossRefReport = { read: 0, kept: 0, unreadable: 0, noVotes: 0, crossBook: 0, notInKjv: 0, selfRefs: 0, duplicates: 0 }
  const lines = text.split(/\r?\n/)
  if (lines[0]?.startsWith('From Verse')) lines.shift()

  const db = new Database(dbPath)
  try {
    const before = verseChecksum(db)
    const verses = new Set(
      (db.prepare('SELECT book_id, chapter, verse FROM verses').raw().all() as [number, number, number][]).map(([b, c, v]) => `${b}.${c}.${v}`),
    )
    const kept = new Map<string, CrossRefRow>()
    for (const line of lines) {
      if (line.trim() === '') continue
      report.read++
      const r = parseCrossRefLine(line)
      if (r.kind === 'unreadable') report.unreadable++
      else if (r.kind === 'skip') r.reason === 'votes' ? report.noVotes++ : report.crossBook++
      else {
        const { from, to, toEnd } = r.row
        if (![from, to, toEnd].every(p => verses.has(key(p)))) report.notInKjv++
        else if (key(to) === key(from) && key(toEnd) === key(from)) report.selfRefs++
        else {
          const id = `${key(from)}>${key(to)}-${key(toEnd)}`
          const old = kept.get(id)
          if (old) {
            report.duplicates++
            if (r.row.votes > old.votes) kept.set(id, r.row)
          } else kept.set(id, r.row)
        }
      }
    }
    if (report.unreadable > MAX_UNREADABLE) {
      throw new CrossRefBuildError(`${report.unreadable} lines could not be read (at most ${MAX_UNREADABLE} may be). Is this OpenBible's cross_references.txt?`)
    }

    db.transaction(() => {
      db.exec(SCHEMA)
      const insert = db.prepare('INSERT INTO cross_refs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      for (const { from, to, toEnd, votes } of kept.values()) {
        insert.run(from.book, from.chapter, from.verse, to.book, to.chapter, to.verse, toEnd.chapter, toEnd.verse, votes)
      }
    })()
    report.kept = kept.size

    const after = verseChecksum(db)
    if (after.sha256 !== before.sha256 || after.count !== before.count) throw new CrossRefBuildError('The verse text changed during the import')
    return report
  } finally {
    db.close()
  }
}
