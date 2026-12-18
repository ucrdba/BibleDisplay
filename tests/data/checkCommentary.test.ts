import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildCommentary } from '../../data/lib/commentary/buildCommentary'
import { checkCommentary, type CommentaryExpectations } from '../../data/lib/commentary/checkCommentary'
import { makeFixtureBible } from '../helpers/fixtureBible'
import { makeModuleZip } from '../helpers/swordFixture'

const EXPECT: CommentaryExpectations = {
  minNotes: { jfb: 1, mhc: 1 },
  samples: [
    { work: 'jfb', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:14-16', contains: 'Moses' },
    { work: 'mhc', verse: { bookId: 43, chapter: 3, verse: 16 }, range: 'John 3:1-18', contains: 'Nicodemus' },
  ],
}

const bible = (jfbNotes: Record<string, string | 'link' | null> | null) => {
  const path = makeFixtureBible()
  if (jfbNotes) {
    buildCommentary(path, [
      { work: 'jfb', zip: makeModuleZip({ name: 'jfb', notes: jfbNotes }), emptyVersesJoinNote: false },
      { work: 'mhc', zip: makeModuleZip({ name: 'mhcc', notes: { '43.3.1': 'Nicodemus.' } }), emptyVersesJoinNote: true },
    ])
  }
  return path
}

describe('checkCommentary', () => {
  it('finds nothing wrong with good notes', () => {
    expect(checkCommentary(bible({ '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link' }), EXPECT)).toEqual([])
  })

  it('says what is wrong', () => {
    expect(checkCommentary(bible(null), EXPECT)).toEqual(['There is no commentary in the Bible database. Run: npm run import-commentaries'])
    expect(checkCommentary(bible({ '43.3.16': 'Moses.' }), EXPECT)).toEqual([
      'jfb on John 3:16 should have a note on John 3:14-16; it has John 3:16.',
    ])
    expect(checkCommentary(bible({ '43.3.14': 'Aaron.', '43.3.15': 'link', '43.3.16': 'link' }), EXPECT)).toEqual([
      'jfb’s note on John 3:14-16 should mention "Moses".',
    ])
    expect(checkCommentary(bible({ '43.3.14': 'Moses.', '43.3.15': 'link', '43.3.16': 'link' }), { ...EXPECT, minNotes: { jfb: 5, mhc: 1 } })).toEqual([
      'Only 1 jfb notes; expected at least 5.',
    ])
  })
})

const REAL = join(process.cwd(), 'resources', 'bible.db')
describe.skipIf(!existsSync(REAL))('resources/bible.db', () => {
  it('has the commentary', () => {
    expect(checkCommentary(REAL)).toEqual([])
  })
})
