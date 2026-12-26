import { describe, expect, it } from 'vitest'
import { articleBlocks } from '../../data/lib/dictionary/articleText'
import { buildDictionary } from '../../data/lib/dictionary/buildDictionary'
import { checkDictionary } from '../../data/lib/dictionary/checkDictionary'
import { otherKeys, titleCase } from '../../data/lib/dictionary/headings'
import { BibleDb } from '../../src/main/bibleDb'
import type { DictionaryWork } from '../../src/shared/dictionary'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { EASTON, HITCHCOCK, makeLexiconZip, SMITH } from '../helpers/lexiconFixture'

const zips = { easton: EASTON, smith: SMITH, hitchcock: HITCHCOCK }
const read = <T>(path: string, use: (db: BibleDb) => T): T => {
  const db = BibleDb.open(path)
  try {
    return use(db)
  } finally {
    db.close()
  }
}
const article = (path: string, work: DictionaryWork, heading: string) => read(path, db => db.article(work, heading))

describe('headings', () => {
  it('writes them in ordinary capitals', () => {
    expect(['MARY THE VIRGIN', 'TIMOTHY, FIRST EPISTLE TO', 'MIGDAL-EL', 'ABRAHAM’S BOSOM'].map(titleCase)).toEqual([
      'Mary the Virgin', 'Timothy, First Epistle to', 'Migdal-El', 'Abraham’s Bosom',
    ])
  })
  it('finds them by their other forms', () => {
    expect(otherKeys('BAPTISM, CHRISTIAN')).toEqual(['baptism', 'christian baptism'])
    expect(otherKeys('ABIA, ABIAH, OR ABIJAH')).toEqual(['abia', 'abiah', 'abijah'])
    expect(otherKeys('ABSALOMS PILLAR, OR PLACE')).toEqual(['absaloms pillar'])
    expect(otherKeys('WORD, THE')).toEqual(['word'])
    expect(otherKeys('NICODEMUS')).toEqual([])
  })
})

describe('buildDictionary', () => {
  it('writes Easton: paragraphs, italics, references and links', () => {
    const path = makeFixtureBible()
    const reports = buildDictionary(path, zips)
    expect(reports.map(r => [r.work, r.articles])).toEqual([['easton', 4], ['smith', 5]])
    expect(reports[0].badReferences).toEqual(['Nicodemus: "99" is John 3:18'])
    expect(article(path, 'easton', 'Nicodemus')).toEqual({
      meaning: 'victory of the people',
      blocks: [
        { runs: ['A ', { i: 'Pharisee' }, ' (', { refs: 'Joh 3:16-17', text: 'John 3:16-17' }, ', 99).'] },
        { runs: ['See ', { see: 'pharisees', text: 'PHARISEES' }, ' and NOBODY.'] },
      ],
    })
    expect(article(path, 'easton', 'Pharisees')!.blocks).toEqual([{ runs: ['Separatists & more.'] }])
  })
  it('writes Smith: lists, his encoding, and headings that are there twice', () => {
    const path = makeFixtureBible()
    buildDictionary(path, zips)
    expect(article(path, 'smith', 'Abia, Abiah, or Abijah')).toEqual({
      meaning: 'the Lord is my father',
      blocks: [{ n: 1, runs: ['First. (', { refs: 'Joh 3:16', text: 'John 3:16' }, ')'] }, { n: 2, runs: ['Second.'] }],
    })
    expect(article(path, 'smith', 'Abel')!.blocks).toEqual([{ runs: ['A son of Adam.'] }, { runs: ['A city.'] }])
    expect(article(path, 'smith', 'Mary')!.blocks[0].runs[1]).toEqual({ see: 'mary magdalene', text: 'MARY MAGDALENE' })
    expect(article(path, 'smith', 'Pharisees')).toBeNull()
  })
  it('changes nothing when a module is damaged, not free, or has an unknown tag', () => {
    const path = makeFixtureBible()
    buildDictionary(path, zips)
    const before = read(path, db => db.dictionaryRows())
    const bad: [Partial<typeof zips>, RegExp][] = [
      [{ smith: new Uint8Array([1, 2, 3]) }, /not a zip/],
      [{ easton: makeLexiconZip([['A', '<p>x</p>']], { conf: { DistributionLicense: 'Copyrighted' } }) }, /not Public Domain/],
      [{ easton: makeLexiconZip([['A', '<table>x</table>']]) }, /Unknown tag <table>/],
      [{ easton: makeLexiconZip([['A', '<p> </p>']]) }, /A is empty/],
    ]
    for (const [change, message] of bad) expect(() => buildDictionary(path, { ...zips, ...change })).toThrow(message)
    expect(read(path, db => db.dictionaryRows())).toEqual(before)
  })
  it('knows a reference that disagrees with its target', () => {
    const index = { verseCount: () => 40 }
    const run = (text: string, osis: string) => {
      const [b] = articleBlocks(`<p><ref osisRef="Bible:${osis}">${text}</ref></p>`, { index, article: () => null })
      return typeof b.runs[0] === 'object'
    }
    for (const [t, o] of [['Gen. 25:4', 'Gen.25.4'], ['7', 'Isa.60.7'], ['Gen. 20', 'Gen.20'], ['9', 'Lev.9.1-Lev.9.24'], ['3-5', 'John.3.3-John.3.5']]) expect(run(t, o)).toBe(true)
    for (const [t, o] of [['33', 'Gen.24.13'], ['Gen. 25:4', 'Gen.25.5'], ['Mark 3:4', 'Luke.3.4'], ['61:1', 'Exod.11.1'], ['John 3:41', 'John.3.41']]) expect(run(t, o)).toBe(false)
  })
})

describe('checkDictionary', () => {
  it('passes a good database and says what is wrong with others', () => {
    const path = makeFixtureBible()
    expect(checkDictionary(path)[0]).toContain('npm run import-dictionaries')
    buildDictionary(path, zips)
    const samples = [{ work: 'smith' as const, key: 'nicodemus', heading: 'Nicodemus', contains: 'victory' }]
    expect(checkDictionary(path, { minArticles: { easton: 4, smith: 5 }, samples })).toEqual([])
    const problems = checkDictionary(path, {
      minArticles: { easton: 9, smith: 5 },
      samples: [{ ...samples[0], contains: 'nothing like it' }, { ...samples[0], key: 'pharisees' }],
    })
    expect(problems).toEqual([
      'Only 4 easton articles; expected at least 9.',
      'smith’s Nicodemus should mention "nothing like it".',
      '"pharisees" should find smith’s Nicodemus; it finds easton’s Pharisees.',
    ])
  })
})
