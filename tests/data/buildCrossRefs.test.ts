import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { buildCrossRefs, CrossRefBuildError, parseCrossRefLine } from '../../data/lib/crossrefs/buildCrossRefs'
import { verseChecksum } from '../../data/lib/strongs/buildStrongs'
import { makeFixtureBible } from '../helpers/fixtureBible'

const HEADER = 'From Verse\tTo Verse\tVotes\t#www.openbible.info CC-BY 2026-12-14'

const rows = (path: string) => {
  const db = new Database(path, { readonly: true })
  try {
    return db
      .prepare(
        `SELECT from_book || '.' || from_chapter || '.' || from_verse AS f,
                to_book || '.' || to_chapter || '.' || to_verse || '-' || to_end_chapter || '.' || to_end_verse AS t, votes
         FROM cross_refs ORDER BY f, t`,
      )
      .all()
  } finally {
    db.close()
  }
}

describe('parseCrossRefLine', () => {
  it('reads a verse and a range', () => {
    expect(parseCrossRefLine('John.3.16\tJohn.3.17\t50')).toEqual({
      kind: 'row',
      row: { from: { book: 43, chapter: 3, verse: 16 }, to: { book: 43, chapter: 3, verse: 17 }, toEnd: { book: 43, chapter: 3, verse: 17 }, votes: 50 },
    })
    expect(parseCrossRefLine('Matt.5.48\tMatt.5.48-Matt.6.1\t3')).toMatchObject({
      kind: 'row',
      row: { to: { book: 40, chapter: 5, verse: 48 }, toEnd: { book: 40, chapter: 6, verse: 1 } },
    })
  })

  it('sorts out the lines it leaves out', () => {
    expect(parseCrossRefLine('John.3.16\tMark.3.3\t0')).toEqual({ kind: 'skip', reason: 'votes' })
    expect(parseCrossRefLine('John.3.16\tMark.3.3\t-2')).toEqual({ kind: 'skip', reason: 'votes' })
    expect(parseCrossRefLine('Isa.44.28\t2Chr.36.22-Ezra.1.3\t13')).toEqual({ kind: 'skip', reason: 'books' })
    for (const bad of ['nonsense', 'John.3.16\tJohn.3.17', 'John.3.16\tJohn.3.17\tmany', 'Jhn.3.16\tJohn.3.17\t5', 'John.3.18\tJohn.3.17-John.3.16\t5']) {
      expect(parseCrossRefLine(bad)).toEqual({ kind: 'unreadable' })
    }
  })
})

describe('buildCrossRefs', () => {
  it('keeps the good rows, drops the rest, and leaves the verse text alone', () => {
    const path = makeFixtureBible()
    const db = new Database(path)
    const before = verseChecksum(db)
    db.close()
    const text = [
      HEADER,
      'John.3.16\tJohn.3.17\t50',
      'John.3.16\tJohn.3.18-John.4.1\t80',
      'John.3.16\tMark.3.3\t0',
      'John.3.16\tRom.5.8\t1003',
      'John.3.16\tJohn.3.16\t9',
      'John.3.17\tJohn.3.16\t5',
      'John.3.17\tJohn.3.16\t7',
      'John.3.17\tMark.3.3-John.3.16\t4',
      'John.3.18\tMark.3.3\t2',
      'garbage',
      '',
    ].join('\r\n')

    const report = buildCrossRefs(path, text)

    expect(report).toEqual({ read: 10, kept: 4, unreadable: 1, noVotes: 1, crossBook: 1, notInKjv: 1, selfRefs: 1, duplicates: 1 })
    expect(rows(path)).toEqual([
      { f: '43.3.16', t: '43.3.17-3.17', votes: 50 },
      { f: '43.3.16', t: '43.3.18-4.1', votes: 80 },
      { f: '43.3.17', t: '43.3.16-3.16', votes: 7 },
      { f: '43.3.18', t: '41.3.3-3.3', votes: 2 },
    ])
    const after = new Database(path)
    expect(verseChecksum(after)).toEqual(before)
    after.close()
  })

  it('replaces the table when run again', () => {
    const path = makeFixtureBible()
    buildCrossRefs(path, `${HEADER}\nJohn.3.16\tJohn.3.17\t50`)
    buildCrossRefs(path, `${HEADER}\nJohn.3.17\tJohn.3.18\t9`)
    expect(rows(path)).toEqual([{ f: '43.3.17', t: '43.3.18-3.18', votes: 9 }])
  })

  it('refuses a file with more than 10 unreadable lines', () => {
    const path = makeFixtureBible()
    const text = [HEADER, ...Array.from({ length: 11 }, () => 'garbage')].join('\n')
    expect(() => buildCrossRefs(path, text)).toThrow(CrossRefBuildError)
    expect(() => buildCrossRefs(path, text)).toThrow(/11 lines could not be read/)
  })
})
