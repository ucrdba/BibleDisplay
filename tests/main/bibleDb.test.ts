import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildStrongs } from '../../data/lib/strongs/buildStrongs'
import type { Token } from '../../data/lib/strongs/usfm'
import { BibleDb, BibleDbError } from '../../src/main/bibleDb'
import { JOHN_3_16, makeFixtureBible } from '../helpers/fixtureBible'

let db: BibleDb | null = null
afterEach(() => {
  db?.close()
  db = null
})

describe('BibleDb.open', () => {
  it('throws a clear error when the file is missing', () => {
    expect(() => BibleDb.open(join(tmpdir(), 'no-such-bible.db'))).toThrow(BibleDbError)
    expect(() => BibleDb.open(join(tmpdir(), 'no-such-bible.db'))).toThrow(/not found/)
  })

  it('throws a clear error when the file is not a database', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'bible-')), 'bible.db')
    writeFileSync(path, 'this is not a database, just some text that is long enough to be read')
    expect(() => BibleDb.open(path)).toThrow(/damaged/)
  })
})

describe('BibleDb queries', () => {
  it('returns verse counts per chapter', () => {
    db = BibleDb.open(makeFixtureBible())
    const counts = db.verseCounts()
    expect(counts[43][2]).toBe(18)
    expect(counts[43][3]).toBe(1)
    expect(counts[41][2]).toBe(3)
  })

  it('returns verses in a range, across chapters, in order', () => {
    db = BibleDb.open(makeFixtureBible())
    const verses = db.getVerses({ bookId: 43, startChapter: 3, startVerse: 17, endChapter: 4, endVerse: 1 })
    expect(verses.map(v => `${v.chapter}:${v.verse}`)).toEqual(['3:17', '3:18', '4:1'])
    expect(verses[0].bookId).toBe(43)
  })

  it('attaches red-letter spans to their verse only', () => {
    db = BibleDb.open(makeFixtureBible())
    const [v16, v17] = db.getVerses({ bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 17 })
    expect(v16.text).toBe(JOHN_3_16)
    expect(v16.redLetter).toEqual([{ start: 0, end: JOHN_3_16.length }])
    expect(v17.redLetter).toEqual([])
  })
})

describe('BibleDb.allVerses', () => {
  it('returns every verse in Bible order as [book, chapter, verse, text]', () => {
    db = BibleDb.open(makeFixtureBible())
    const rows = db.allVerses()
    expect(rows.map(([b, c, v]) => `${b}.${c}.${v}`)).toEqual(['41.3.3', '43.3.16', '43.3.17', '43.3.18', '43.4.1'])
    expect(rows[1]).toEqual([43, 3, 16, JOHN_3_16])
  })
})

describe("BibleDb Strong's data", () => {
  const t = (word: string, strongs: string | null = null): Token => ({ word, strongs })
  const withStrongs = () => {
    const path = makeFixtureBible()
    buildStrongs(
      path,
      [{ book: 43, verses: new Map([['3:16', [t('For'), t('God', 'G2316'), t('so'), t('loved', 'G25')]]]) }],
      [{ id: 'G25', lemma: 'x', xlit: 'agapao', pron: 'ag-ap-ah-o', derivation: '', definition: 'to love', kjvDef: 'love' }],
    )
    return path
  }

  it('is unavailable without the tables, and verses carry no spans', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.hasStrongs).toBe(false)
    expect(db.strongsEntry('G25')).toBeNull()
    expect(db.getVerses({ bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 })[0].strongs).toEqual([])
  })

  it('returns each verse with its Strong\u2019s spans in order', () => {
    db = BibleDb.open(withStrongs())
    expect(db.hasStrongs).toBe(true)
    const [v16, v17] = db.getVerses({ bookId: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 17 })
    expect(v16.strongs?.map(s => [JOHN_3_16.slice(s.start, s.end), s.id])).toEqual([
      ['God', 'G2316'],
      ['loved', 'G25'],
    ])
    expect(v17.strongs).toEqual([])
  })

  it('finds every verse with a word, each word marked once per verse', () => {
    const path = makeFixtureBible()
    buildStrongs(path, [{ book: 43, verses: new Map([
      ['3:17', [t('God', 'G2316')]],
      ['3:16', [t('For'), t('God', 'G2316'), t('so'), t('loved', 'G25')]],
    ]) }], [])
    db = BibleDb.open(path)
    expect(db.wordCount('G2316')).toBe(2)
    expect(db.wordCount('G9999')).toBe(0)
    const hits = db.wordStudy('G2316')
    expect(hits.map(h => [h.bookId, h.chapter, h.verse])).toEqual([[43, 3, 16], [43, 3, 17]])
    expect(hits[0].text).toBe(JOHN_3_16)
    expect(hits[0].marks.map(m => JOHN_3_16.slice(m.start, m.end))).toEqual(['God'])
    expect(db.wordStudy('G9999')).toEqual([])
  })

  it('finds no words without the tables', () => {
    db = BibleDb.open(makeFixtureBible())
    expect(db.wordCount('G25')).toBe(0)
    expect(db.wordStudy('G25')).toEqual([])
  })

  it('looks up an entry', () => {
    db = BibleDb.open(withStrongs())
    expect(db.strongsEntry('G25')).toEqual({
      id: 'G25',
      lemma: 'x',
      xlit: 'agapao',
      pron: 'ag-ap-ah-o',
      derivation: '',
      definition: 'to love',
      kjvDef: 'love',
    })
    expect(db.strongsEntry('G9999')).toBeNull()
  })
})
