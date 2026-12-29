import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTopics } from '../../data/lib/topics/buildTopics'
import { checkTopics } from '../../data/lib/topics/checkTopics'
import { navePoints } from '../../data/lib/topics/naveTopic'
import { torreyReferences } from '../../data/lib/topics/torreyTopic'
import { TopicsDb } from '../../src/main/topicsDb'
import { createIndex } from '../../src/shared/bibleIndex'
import { COUNTS } from '../helpers/fakeControlApi'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeFixtureTopics, NAVE, TORREY } from '../helpers/topicsFixture'

const index = createIndex(COUNTS)
const topic = (path: string, work: 'nave' | 'torrey', heading: string) => {
  const db = TopicsDb.open(path)!
  try {
    return db.topic(work, heading)
  } finally {
    db.close()
  }
}

describe('buildTopics', () => {
  it("reads Nave's points, lists, links and quotation marks", () => {
    expect(topic(makeFixtureTopics(), 'nave', 'Love')).toEqual([
      { under: false, runs: ['OF GOD ', { refs: 'Joh 3:16', text: 'Joh 3:16' }, ',', { refs: 'Joh 3:17', text: '17' }] },
      { under: true, runs: ['Shown ', { refs: 'Joh 3:16-18', text: 'Joh 3:16-18' }] },
      { under: true, runs: ['See ', { see: 'sin', text: 'SIN' }] },
      { under: true, runs: ['See NOBODY'] },
      { under: false, runs: ['“Wrong” Joh 3:99'] },
    ])
  })
  it("reads Torrey's points, lines that go on, and references", () => {
    expect(topic(makeFixtureTopics(), 'torrey', 'Love of God, the')).toEqual([
      { under: false, runs: ['Is great, to all the world ', { refs: 'Joh 3:16', text: 'Joh 3:16' }, ',', { refs: 'Joh 3:17', text: '17' }, '; ', { refs: 'Joh 4:1', text: '4:1' }] },
      { under: false, runs: ['SHOWN'] },
      // "Joh 3:,16" is a misprint: what is left of it is not guessed at.
      { under: true, runs: ['In his Son Joh 3:,16; ', { refs: 'Joh 3:18', text: 'Joh 3:18' }] },
      { under: true, runs: ['See ', { see: 'faith in him', text: 'FAITH in him' }] },
    ])
  })
  it('joins two subjects of one name, the longer first', () => {
    expect(topic(makeFixtureTopics(), 'nave', 'Sin')!.map(p => p.runs[0])).toEqual(['Of the world, and much more of it Joh 3', '1. Desert of '].map(s => expect.stringContaining(s.slice(0, 10))))
  })
  it('lists the references it leaves as plain text', () => {
    const reports = buildTopics(makeFixtureBible(), join(mkdtempSync(join(tmpdir(), 'topics-')), 'topics.db'), { nave: NAVE, torrey: TORREY })
    expect(reports.map(r => [r.work, r.subjects])).toEqual([['nave', 2], ['torrey', 2]])
    expect(reports[0].badReferences).toEqual([expect.stringContaining('Love: "Joh 3:99"')])
    expect(reports[1].badReferences.map(b => b.split(' (')[0])).toEqual(['Love of God, the: "Joh 3:"', 'Love of God, the: "16"'])
  })
  it('changes nothing when a module is damaged', () => {
    const path = makeFixtureTopics()
    const before = readFileSync(path)
    expect(() => buildTopics(makeFixtureBible(), path, { nave: NAVE, torrey: TORREY.slice(0, 200) })).toThrow()
    expect(readFileSync(path).equals(before)).toBe(true)
    expect(readdirSync(dirname(path))).toEqual(['topics.db'])
  })
})

describe('references', () => {
  const nave = (source: string) => navePoints(`<lb/>→ ${source}`, { index, topic: () => null })[0].runs
  it('reads the verse Nave prints after a link to a book of one chapter', () => {
    expect(nave('<ref osisRef="Jude.1.1">Jude 1</ref>:14,20-21; x')).toEqual([{ refs: 'Jud 1:14', text: 'Jude 1:14' }, ',', { refs: 'Jud 1:20-21', text: '20-21' }, '; x'])
  })
  it('knows Jud from Jude in both books', () => {
    expect(nave('<ref osisRef="Judg.12.13-Judg.12.15">Jud 12:13-15</ref>')).toEqual([{ refs: 'Jdg 12:13-15', text: 'Jud 12:13-15' }])
    expect(torreyReferences('Jud 6:22,36; Jude 1:3', { index })).toEqual([{ refs: 'Jdg 6:22', text: 'Jud 6:22' }, ',', { refs: 'Jdg 6:36', text: '36' }, '; ', { refs: 'Jud 1:3', text: 'Jude 1:3' }])
  })
  it('reads chapters, and passages over chapters', () => {
    expect(torreyReferences('Ezr 1; 3; 5:1-6:2,4', { index })).toEqual([{ refs: 'Ezr 1', text: 'Ezr 1' }, '; ', { refs: 'Ezr 3', text: '3' }, '; ', { refs: 'Ezr 5:1-6:2', text: '5:1-6:2' }, ',', { refs: 'Ezr 6:4', text: '4' }])
  })
  it('leaves a passage over two books, and what leans on it, as plain text', () => {
    expect(torreyReferences('2Sa 2:4-1Ki 2:11; 3:1; Joh 3:1', { index }).filter(r => typeof r === 'object')).toEqual([{ refs: 'Joh 3:1', text: 'Joh 3:1' }])
  })
})

describe('TopicsDb', () => {
  it('lists the subjects that cite a verse, the shortest passage first, and not whole chapters', () => {
    const db = TopicsDb.open(makeFixtureTopics())!
    try {
      expect(db.forVerse({ bookId: 43, chapter: 3, verse: 16 })).toEqual([{ work: 'nave', heading: 'Love', point: 0 }, { work: 'torrey', heading: 'Love of God, the', point: 0 }])
      expect(db.forVerse({ bookId: 43, chapter: 3, verse: 18 })).toEqual([{ work: 'torrey', heading: 'Love of God, the', point: 2 }, { work: 'nave', heading: 'Love', point: 1 }])
      expect(db.topic('nave', 'Nobody')).toBeNull()
    } finally {
      db.close()
    }
  })
  it('is null without a file it can read', () => {
    const path = join(mkdtempSync(join(tmpdir(), 'topics-')), 'topics.db')
    expect(TopicsDb.open(path)).toBeNull()
    expect(existsSync(path)).toBe(false)
    writeFileSync(path, 'not a database')
    expect(TopicsDb.open(path)).toBeNull()
    expect(checkTopics(path)).toHaveLength(1)
  })
  it('the check finds what is missing', () => {
    const none = { minSubjects: { nave: 1, torrey: 1 }, samples: [], cited: [] }
    expect(checkTopics(makeFixtureTopics(), none)).toEqual([])
    // Too few of each book, the three samples, and Nave's Salvation; Torrey's Love of God does cite John 3:16 here too.
    expect(checkTopics(makeFixtureTopics())).toHaveLength(2 + 3 + 1)
  })
})
