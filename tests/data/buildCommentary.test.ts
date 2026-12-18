import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { buildCommentary, CommentaryBuildError } from '../../data/lib/commentary/buildCommentary'
import { verseChecksum } from '../../data/lib/strongs/buildStrongs'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

const JFB = makeModuleZip({
  name: 'jfb',
  driver: 'zCom4',
  notes: {
    '43.0.0': '<title type="main">JOHN</title>',
    '43.3.0': '<chapter n="3"/><title type="x-s">CHAPTER 3</title>',
    '43.3.14': '<hi type="bold">14-16. As Moses--</hi>lifted up',
    '43.3.15': 'link',
    '43.3.16': 'link',
    '43.3.17': 'Not to condemn.',
  },
})

const mhcNotes: Record<string, string | 'link' | null> = { '43.3.1': '<hi type="bold">Verses 1-8</hi><lb/>Nicodemus.', '43.4.1': 'Chapter four.' }
for (let v = 2; v <= 8; v++) mhcNotes[`43.3.${v}`] = 'link'
const MHC = makeModuleZip({ name: 'mhcc', notes: mhcNotes })

const rows = (path: string) => {
  const db = new Database(path, { readonly: true })
  try {
    return db
      .prepare(
        `SELECT work, book_id || ' ' || start_chapter || ':' || start_verse || '-' || end_chapter || ':' || end_verse AS range, text
         FROM commentary ORDER BY rowid`,
      )
      .all()
  } finally {
    db.close()
  }
}

describe('buildCommentary', () => {
  it('writes each note with the verses it covers, and leaves the verse text alone', () => {
    const path = makeFixtureBible()
    const db = new Database(path)
    const before = verseChecksum(db)
    db.close()

    const reports = buildCommentary(path, [
      { work: 'jfb', zip: JFB, emptyVersesJoinNote: false },
      { work: 'mhc', zip: MHC, emptyVersesJoinNote: true },
    ])

    expect(rows(path)).toEqual([
      { work: 'jfb', range: '43 1:1-1:1', text: '**JOHN**' },
      { work: 'jfb', range: '43 3:1-3:1', text: '**CHAPTER 3**' },
      { work: 'jfb', range: '43 3:14-3:16', text: '**14-16. As Moses--**lifted up' },
      { work: 'jfb', range: '43 3:17-3:17', text: 'Not to condemn.' },
      { work: 'mhc', range: '43 3:1-3:18', text: '**Verses 1-8**\n\nNicodemus.' },
      { work: 'mhc', range: '43 4:1-4:1', text: 'Chapter four.' },
    ])
    expect(reports).toEqual([
      { work: 'jfb', notes: 4, versesCovered: 6 },
      { work: 'mhc', notes: 2, versesCovered: 19 },
    ])
    const after = new Database(path, { readonly: true })
    expect(verseChecksum(after)).toEqual(before)
    after.close()
  })

  it('leaves empty verses without a note when they do not join the note before', () => {
    const path = makeFixtureBible()
    buildCommentary(path, [{ work: 'mhc', zip: MHC, emptyVersesJoinNote: false }])
    expect(rows(path).map(r => (r as { range: string }).range)).toEqual(['43 3:1-3:8', '43 4:1-4:1'])
  })

  it('replaces the table when run again', () => {
    const path = makeFixtureBible()
    buildCommentary(path, [{ work: 'jfb', zip: JFB, emptyVersesJoinNote: false }])
    buildCommentary(path, [{ work: 'jfb', zip: JFB, emptyVersesJoinNote: false }])
    expect(rows(path)).toHaveLength(4)
  })

  it('refuses modules it cannot read', () => {
    const path = makeFixtureBible()
    const build = (zip: Uint8Array) => () => buildCommentary(path, [{ work: 'jfb', zip, emptyVersesJoinNote: false }])
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { ModDrv: 'RawCom' } }))).toThrow(/ModDrv RawCom/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { Versification: 'NRSV' } }))).toThrow(/Versification NRSV/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, conf: { SourceType: 'ThML' } }))).toThrow(/SourceType ThML/)
    expect(build(makeModuleZip({ name: 'x', notes: {}, counts: { 43: [0, 0, 17, 1] } }))).toThrow(/verse slots/)
    expect(build(new Uint8Array([1, 2, 3]))).toThrow(CommentaryBuildError)
  })
})
