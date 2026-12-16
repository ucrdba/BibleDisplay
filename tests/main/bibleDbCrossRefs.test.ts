import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { buildCrossRefs } from '../../data/lib/crossrefs/buildCrossRefs'
import { BibleDb } from '../../src/main/bibleDb'
import { JOHN_3_16, makeFixtureBible } from '../helpers/fixtureBible'

let db: BibleDb | null = null
afterEach(() => {
  db?.close()
  db = null
})

const withRefs = (lines: string[]) => {
  const path = makeFixtureBible()
  buildCrossRefs(path, lines.join('\n'))
  return path
}

describe('BibleDb.crossRefs', () => {
  it('lists a verse’s references, most votes first, ties in Bible order, with their text', () => {
    db = BibleDb.open(
      withRefs(['John.3.17\tMark.3.3\t5', 'John.3.17\tJohn.4.1\t5', 'John.3.17\tJohn.3.16\t9', 'John.3.17\tJohn.3.18-John.4.1\t5']),
    )
    expect(db.hasCrossRefs).toBe(true)
    const refs = db.crossRefs({ bookId: 43, chapter: 3, verse: 17 })!
    expect(refs.map(r => `${r.target.bookId} ${r.target.startChapter}:${r.target.startVerse}-${r.target.endChapter}:${r.target.endVerse}`)).toEqual([
      '43 3:16-3:16',
      '41 3:3-3:3',
      '43 3:18-4:1',
      '43 4:1-4:1',
    ])
    expect(refs[0].text).toBe(JOHN_3_16)
    expect(refs[2].text).toBe('He that believeth on him is not condemned. When therefore the Lord knew how the Pharisees had heard.')
    expect(db.crossRefCount()).toBe(4)
  })

  it('gives an empty list for a verse with none', () => {
    db = BibleDb.open(withRefs(['John.3.17\tJohn.3.16\t9']))
    expect(db.crossRefs({ bookId: 41, chapter: 3, verse: 3 })).toEqual([])
  })

  it('gives null when the Bible database has no cross-references', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.hasCrossRefs).toBe(false)
    expect(db.crossRefs({ bookId: 43, chapter: 3, verse: 16 })).toBeNull()
    expect(db.crossRefCount()).toBe(0)
  })

  it('still opens a database whose table was dropped', () => {
    const path = withRefs(['John.3.17\tJohn.3.16\t9'])
    const raw = new Database(path)
    raw.exec('DROP TABLE cross_refs')
    raw.close()
    db = BibleDb.open(path)
    expect(db.crossRefs({ bookId: 43, chapter: 3, verse: 17 })).toBeNull()
  })
})
