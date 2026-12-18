import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import { buildCommentary } from '../../data/lib/commentary/buildCommentary'
import { BibleDb } from '../../src/main/bibleDb'
import { spanLabel } from '../../src/shared/parser'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

let db: BibleDb | null = null
afterEach(() => {
  db?.close()
  db = null
})

const withCommentary = () => {
  const path = makeFixtureBible()
  const jfb = makeModuleZip({
    name: 'jfb',
    notes: { '43.3.0': '<title>CHAPTER 3</title>', '43.3.1': 'First.', '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link', '43.3.17': 'Condemn.' },
  })
  const mhc = makeModuleZip({ name: 'mhcc', notes: { '43.3.1': 'Nicodemus.' } })
  buildCommentary(path, [
    { work: 'jfb', zip: jfb, emptyVersesJoinNote: false },
    { work: 'mhc', zip: mhc, emptyVersesJoinNote: true },
  ])
  return path
}
const labels = (notes: { range: Parameters<typeof spanLabel>[0]; text: string }[] | null) => notes?.map(n => `${spanLabel(n.range)}: ${n.text}`)

describe('BibleDb.commentary', () => {
  it('gives the notes covering a verse', () => {
    db = BibleDb.open(withCommentary())
    expect(db.hasCommentary).toBe(true)
    expect(labels(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 }))).toEqual(['John 3:14-16: Moses.'])
    expect(labels(db.commentary('mhc', { bookId: 43, chapter: 3, verse: 16 }))).toEqual(['John 3:1-18: Nicodemus.'])
  })

  it('gives a chapter’s introduction before the first verse’s note', () => {
    db = BibleDb.open(withCommentary())
    expect(labels(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 1 }))).toEqual(['John 3:1: **CHAPTER 3**', 'John 3:1: First.'])
  })

  it('gives an empty list for a verse with no note, and counts the notes', () => {
    db = BibleDb.open(withCommentary())
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 18 })).toEqual([])
    expect(db.commentaryCount('jfb')).toBe(4)
    expect(db.commentaryCount('mhc')).toBe(1)
  })

  it('gives null when the Bible database has no commentary', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.hasCommentary).toBe(false)
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 })).toBeNull()
    expect(db.commentaryCount('jfb')).toBe(0)
  })

  it('still opens a database whose table was dropped', () => {
    const path = withCommentary()
    const raw = new Database(path)
    raw.exec('DROP TABLE commentary')
    raw.close()
    db = BibleDb.open(path)
    expect(db.commentary('jfb', { bookId: 43, chapter: 3, verse: 16 })).toBeNull()
  })
})
