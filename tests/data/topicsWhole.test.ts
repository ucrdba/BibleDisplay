import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { readLexicon } from '../../data/lib/dictionary/swordLexicon'
import { checkTopics } from '../../data/lib/topics/checkTopics'
import { plainPoint } from '../../data/lib/topics/pointText'
import { BibleDb } from '../../src/main/bibleDb'
import { TopicsDb } from '../../src/main/topicsDb'
import { createIndex } from '../../src/shared/bibleIndex'
import { dictionaryKey } from '../../src/shared/dictionary'
import { parseReferences } from '../../src/shared/parser'
import { refsOf, type TopicPoint } from '../../src/shared/topics'

/* The real file that goes with the app. */
const ROOT = join(__dirname, '../..')
const PATH = join(ROOT, 'resources/topics.db')
let db: TopicsDb
let subjects: { work: 'nave' | 'torrey'; key: string; heading: string; points: TopicPoint[] }[]
beforeAll(() => {
  db = TopicsDb.open(PATH)!
  subjects = db.rows().filter(r => r[3] === 0).map(([key, work, heading]) => ({ key, work, heading, points: db.topic(work, heading)! }))
})
afterAll(() => db.close())

it('is complete', () => {
  expect(checkTopics(PATH)).toEqual([])
  expect(subjects.filter(s => s.work === 'nave')).toHaveLength(5_320)
  expect(subjects.filter(s => s.work === 'torrey')).toHaveLength(628)
})

it('has only references that are in the King James Version, and links to subjects it has', () => {
  const bible = BibleDb.open(join(ROOT, 'resources/bible.db'))
  const index = createIndex(bible.verseCounts())
  bible.close()
  const known = new Set(subjects.map(s => `${s.work}/${s.key}`))
  const wrong: string[] = []
  for (const s of subjects) {
    for (const p of s.points) {
      for (const refs of refsOf(p)) {
        const { groups, errors } = parseReferences(refs, index)
        if (errors.length > 0 || groups.length !== 1) wrong.push(`${s.heading}: ${refs}`)
      }
      for (const r of p.runs) if (typeof r === 'object' && 'see' in r && !known.has(`${s.work}/${r.see}`)) wrong.push(`${s.heading}: see ${r.see}`)
      if (/<|&#?\w+;/.test(plainPoint(p))) wrong.push(`${s.heading}: ${plainPoint(p)}`)
    }
  }
  expect(wrong).toEqual([])
})

const SOURCE = join(ROOT, 'data/source/topics')
it.skipIf(!existsSync(join(SOURCE, 'Nave.zip')))('has every word of both books', () => {
  const letters = (s: string) => s.replace(/&(?:amp;)?#?\w+;/g, '').replace(/[^A-Za-z0-9]/g, '')
  const have = new Map(subjects.map(s => [`${s.work}/${s.key}`, letters(s.points.map(plainPoint).join(''))]))
  const lost = [['nave', 'Nave.zip'], ['torrey', 'Torrey.zip']].flatMap(([work, zip]) =>
    readLexicon(readFileSync(join(SOURCE, zip)))
      .filter(e => !have.get(`${work}/${dictionaryKey(e.key)}`)?.includes(letters(e.text.replace(/<[^>]*>/g, ''))))
      .map(e => `${work}: ${e.key}`),
  )
  expect(lost).toEqual([])
})
